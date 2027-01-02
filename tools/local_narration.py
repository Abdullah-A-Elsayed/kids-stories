#!/usr/bin/env python3
"""Local, reusable SILMA narration builder. Never publishes or calls a hosted TTS API."""
from __future__ import annotations

import argparse
from contextlib import contextmanager
import hashlib
import importlib.metadata
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import wave

ROOT = Path(__file__).resolve().parents[1]
SAMPLE_RATE = 24000
MODEL = "silma-ai/silma-tts"
VOCODER = "charactr/vocos-mel-24khz"
DEFAULT_CACHE = Path.home() / ".cache" / "kids-stories-tts"
DEFAULT_WORK = ROOT / ".narration-work"
DEMO_TRANSCRIPT = (
    "ويدقق النظر في القرآن الكريم وسائر الكتب السماوية ويتبع مسالك الرسل العظام عليهم الصلاة والسلام."
)


def sha(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def digest(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def dump(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def story_from_file(story_id: str, path: Path = ROOT / "stories.js") -> dict:
    source = path.read_text(encoding="utf-8")
    match = re.search(r"window\.STORIES\s*=\s*(\[.*\])\s*;\s*$", source, re.S)
    if not match:
        raise ValueError("stories.js must contain the existing JSON array.")
    stories = json.loads(match.group(1))
    story = next((s for s in stories if s["id"] == story_id), None)
    if story is None:
        raise ValueError(f"Unknown story: {story_id}")
    return story


def script_for(story: dict, scene: int) -> str:
    text = story["scenes"][scene - 1]["text"].strip()
    if not text or not re.search(r"[\u064b-\u0652]", text):
        raise ValueError(f"Scene {scene}: provide reviewed, vocalized Arabic first.")
    if re.search(r"[A-Za-z]", text):
        raise ValueError(f"Scene {scene}: unexpected Latin letters.")
    return text


def coherent_chunks(text: str, max_chars: int = 240) -> list[str]:
    """Pack whole sentences, never split a word or mid-clause merely by codepoint count."""
    text = " ".join(text.split())
    if not text:
        raise ValueError("Empty narration text")
    if len(text) <= max_chars:
        return [text]
    sentences = re.split(r"(?<=[.!؟!?])\s+", text)
    if any(len(sentence) > max_chars for sentence in sentences):
        raise ValueError("A complete sentence exceeds the coherent inference limit; review its punctuation/text rather than clip words.")
    chunks = []
    current = ""
    for sentence in sentences:
        candidate = " ".join(filter(None, (current, sentence)))
        if current and len(candidate) > max_chars:
            chunks.append(current)
            current = sentence
        else:
            current = candidate
    if current:
        chunks.append(current)
    assert " ".join(chunks) == text and all(len(x) <= max_chars for x in chunks)
    return chunks


@contextmanager
def chunk_policy_context(policy: str):
    if policy == "upstream":
        yield
        return
    if policy != "coherent-v2":
        raise ValueError("Unknown chunk policy")
    # Tested against the pinned SILMA 1.0.5 API. Override its internal chunker only
    # inside one inference call in this process; restore it even on error.
    if importlib.metadata.version("silma-tts") != "1.0.5":
        raise ValueError("Revalidate coherent chunk policy before changing model package")
    from silma_tts.infer import utils_infer
    original = utils_infer.chunk_text
    utils_infer.chunk_text = lambda text, max_chars=120: coherent_chunks(text, 240)
    try:
        yield
    finally:
        utils_infer.chunk_text = original


def ffmpeg(*args: str) -> None:
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-y", *map(str, args)],
                   check=True)


def seconds(path: Path) -> float:
    val = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                   "-of", "default=nw=1:nk=1", str(path)], text=True)
    return float(val.strip())


def wav_info(path: Path) -> tuple[int, float, float]:
    """Validate mono 24kHz PCM16 and report frames, RMS and peak."""
    from array import array
    with wave.open(str(path), "rb") as w:
        if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (1, 2, SAMPLE_RATE):
            raise ValueError(f"Not mono 24kHz PCM16: {path}")
        count = w.getnframes()
        samples = array("h", w.readframes(count))
    if sys.byteorder != "little":
        samples.byteswap()
    if count < SAMPLE_RATE or len(samples) != count:
        raise ValueError(f"Too short or truncated: {path}")
    rms = math.sqrt(sum(x*x for x in samples) / count) / 32768
    peak = max(abs(x) for x in samples) / 32768
    if rms < 0.001 or peak >= 1.0:
        raise ValueError(f"Silent or clipped: {path}")
    return count, rms, peak


def prepare_models(cache: Path, allow_download: bool) -> None:
    # Set before importing HF-dependent libraries. A cold cache fails closed unless explicitly warmed.
    os.environ["HF_HUB_OFFLINE"] = "0" if allow_download else "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "0" if allow_download else "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"] = "1"
    os.environ["PYTORCH_ENABLE_MPS_FALLBACK"] = "1"
    from huggingface_hub import hf_hub_download
    cache.mkdir(parents=True, exist_ok=True)
    for repo, names in ((MODEL, ("model.pt", "vocab.txt")),
                        (VOCODER, ("config.yaml", "pytorch_model.bin"))):
        for name in names:
            hf_hub_download(repo_id=repo, filename=name, cache_dir=str(cache),
                            local_files_only=not allow_download)
    # After first install, model inference uses only the cache, even on the hosted runner.
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    # huggingface_hub reads the environment on import; force the in-process flag as well.
    import huggingface_hub.constants as constants
    constants.HF_HUB_OFFLINE = True


def profile(args: argparse.Namespace) -> tuple[Path, str, dict]:
    if args.demo_voice:
        if args.reference_audio or args.reference_text_file:
            raise ValueError("Choose demo voice OR a reference voice, not both.")
        from importlib.resources import files
        ref = Path(str(files("silma_tts").joinpath("infer/ref_audio_samples/ar.ref.24k.wav")))
        ref_text = DEMO_TRANSCRIPT
    else:
        if not args.reference_audio or not args.reference_text_file:
            raise ValueError("Supply --reference-audio and --reference-text-file, or use --demo-voice for a pilot.")
        ref = args.reference_audio.resolve()
        ref_text = args.reference_text_file.read_text(encoding="utf-8").strip()
    if not ref.is_file() or not ref_text:
        raise ValueError("Reference audio and its exact matching transcript are required.")
    duration = seconds(ref)
    if not 0.8 <= duration <= 8.05:
        raise ValueError(f"Reference clip must be 0.8–8.05 s (got {duration:.2f} s); use a complete matching phrase.")
    meta = {"engine": "SILMA TTS", "version": importlib.metadata.version("silma-tts"),
            "reference_sha256": sha(ref), "reference_text_sha256": digest(ref_text),
            "demo_voice": args.demo_voice, "speed": args.speed, "steps": args.steps,
            "device": args.device, "seed": args.seed}
    if getattr(args, "chunk_policy", "upstream") != "upstream":
        meta["chunk_policy"] = args.chunk_policy
    return ref, ref_text, meta


def scene_paths(folder: Path, i: int) -> tuple[Path, Path, Path]:
    base = folder / f"scene-{i:02d}"
    return base.with_suffix(".wav"), base.with_suffix(".mp3"), base.with_suffix(".json")


def render(args: argparse.Namespace) -> None:
    story = story_from_file(args.story)
    count = len(story["scenes"])
    if args.scene is not None and not 1 <= args.scene <= count:
        raise ValueError(f"Scene must be between 1 and {count}.")
    if not 0.5 <= args.speed <= 1.2 or not 16 <= args.steps <= 64:
        raise ValueError("Use speed 0.5–1.2 and 16–64 inference steps.")
    wanted = [args.scene] if args.scene else list(range(1, count + 1))
    scripts = {i: script_for(story, i) for i in wanted}
    policy = getattr(args, "chunk_policy", "upstream")
    if policy == "coherent-v2":
        for script in scripts.values(): coherent_chunks(script)
    folder = args.work_dir.resolve() / args.story
    folder.mkdir(parents=True, exist_ok=True)
    prepare_models(args.cache_dir.resolve(), args.download_models)
    ref, ref_text, settings = profile(args)
    model = None
    for i, script in scripts.items():
        wav, mp3, sidecar = scene_paths(folder, i)
        spec = {"story": args.story, "scene": i, "text": script,
                "text_sha256": digest(script), "settings": settings}
        if not args.force and wav.exists() and mp3.exists() and sidecar.exists():
            old = json.loads(sidecar.read_text(encoding="utf-8"))
            if all(old.get(k) == v for k, v in spec.items()) and old.get("wav_sha256") == sha(wav):
                wav_info(wav)
                print(f"Scene {i}/{count}: cached", flush=True)
                continue
        if model is None:
            from silma_tts.api import SilmaTTS
            # Both switches preserve the already reviewed vowels and avoid needless model downloads.
            model = SilmaTTS(device=None if args.device == "auto" else args.device,
                             hf_cache_dir=str(args.cache_dir.resolve()),
                             enable_normalizer=False, force_tashkeel=False)
        print(f"Scene {i}/{count}: rendering via {model.device}", flush=True)
        with tempfile.TemporaryDirectory(dir=folder) as temp:
            raw = Path(temp) / "raw.wav"
            clean = Path(temp) / "clean.wav"
            compressed = Path(temp) / "preview.mp3"
            with chunk_policy_context(policy):
                model.infer(ref_file=str(ref), ref_text=ref_text, gen_text=script,
                            file_wave=str(raw), seed=(args.seed + i) % (2**32),
                            speed=args.speed, nfe_step=args.steps, normalize_numbers=False,
                            force_tashkeel=False, remove_silence=False)
            ffmpeg("-i", raw, "-ac", "1", "-ar", str(SAMPLE_RATE),
                   "-af", "loudnorm=I=-20:TP=-2:LRA=11", "-ar", str(SAMPLE_RATE),
                   "-c:a", "pcm_s16le", clean)
            frames, rms, peak = wav_info(clean)
            ffmpeg("-i", clean, "-c:a", "libmp3lame", "-b:a", "48k", compressed)
            ffmpeg("-i", compressed, "-f", "null", "-")
            shutil.move(clean, wav)
            shutil.move(compressed, mp3)
        spec.update({"wav_sha256": sha(wav), "frames": frames, "duration": frames/SAMPLE_RATE,
                     "rms": round(rms, 5), "peak": round(peak, 5),
                     "status": "needs-listening-review"})
        dump(sidecar, spec)
        print(f"{mp3} ({frames/SAMPLE_RATE:.2f}s, {mp3.stat().st_size:,} bytes)", flush=True)
    print("Draft only: listen to the exact words, vowels and blessing before approval.", flush=True)


def assemble(args: argparse.Namespace) -> None:
    """Join already rendered scenes by sample count and make the website's cue manifest."""
    story = story_from_file(args.story)
    folder = args.work_dir.resolve() / args.story
    count = len(story["scenes"])
    clips = []
    settings = None
    for i in range(1, count + 1):
        wav, _, sidecar = scene_paths(folder, i)
        if not wav.is_file() or not sidecar.is_file():
            raise ValueError(f"Scene {i} is missing; run render first.")
        data = json.loads(sidecar.read_text(encoding="utf-8"))
        if data.get("text_sha256") != digest(script_for(story, i)) or data.get("wav_sha256") != sha(wav):
            raise ValueError(f"Scene {i} has stale script or audio; re-render before assembly.")
        if settings is None:
            settings = data["settings"]
        if settings != data.get("settings"):
            raise ValueError(f"Scene {i} uses different voice/settings; re-render consistently.")
        frames, _, _ = wav_info(wav)
        clips.append((wav, frames))
    gap_frames = round(args.gap * SAMPLE_RATE)
    starts = []
    offset = 0
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        joined = Path(temp) / "joined.wav"
        encoded = Path(temp) / "story.m4a"
        with wave.open(str(joined), "wb") as dst:
            dst.setnchannels(1); dst.setsampwidth(2); dst.setframerate(SAMPLE_RATE)
            for i, (wav, frames) in enumerate(clips):
                starts.append(round(offset / SAMPLE_RATE, 3))
                with wave.open(str(wav), "rb") as src:
                    dst.writeframes(src.readframes(frames))
                offset += frames
                if i < len(clips) - 1:
                    dst.writeframes(b"\0" * (2 * gap_frames))
                    offset += gap_frames
        ffmpeg("-i", joined, "-c:a", "aac", "-b:a", "24k", "-movflags", "+faststart", encoded)
        ffmpeg("-i", encoded, "-f", "null", "-")
        duration = seconds(encoded)
        if abs(duration - offset/SAMPLE_RATE) > 0.1:
            raise ValueError("Encoded audio duration doesn't match scene cue timings.")
        filename = f"{args.story}-local-{sha(encoded)[:12]}.m4a"
        output = folder / filename
        shutil.move(encoded, output)
    meta = {"src": f"assets/audio/{filename}", "starts": starts, "duration": round(duration, 3)}
    dump(folder / "narration.json", {"story": args.story, "narration": meta, "settings": settings,
                                      "status": "needs-listening-review", "audio_sha256": sha(output)})
    print(f"{output}\n{folder / 'narration.json'}")
    print("No live website files changed. Review all scenes before installing the manifest.")


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--work-dir", type=Path, default=DEFAULT_WORK)
    sub = p.add_subparsers(dest="command", required=True)
    r = sub.add_parser("render", help="Generate one scene (--scene N) or all scenes.")
    r.add_argument("story")
    r.add_argument("--scene", type=int)
    r.add_argument("--demo-voice", action="store_true", help="Upstream reference, for audition only.")
    r.add_argument("--reference-audio", type=Path, help="Authorized voice sample with matching transcript.")
    r.add_argument("--reference-text-file", type=Path)
    r.add_argument("--cache-dir", type=Path, default=DEFAULT_CACHE)
    r.add_argument("--download-models", action="store_true", help="Allow one-time weight download, never hosted TTS.")
    r.add_argument("--device", choices=("auto", "cpu", "cuda", "mps"), default="auto")
    r.add_argument("--speed", type=float, default=0.72, help="SILMA's fully-vocalized input gets a 1.3x speed factor.")
    r.add_argument("--steps", type=int, default=32)
    r.add_argument("--seed", type=int, default=42007)
    r.add_argument("--force", action="store_true")
    r.add_argument("--chunk-policy", choices=("upstream", "coherent-v2"), default="upstream", help="Experimental coherent whole-sentence grouping; review audio before accepting.")
    a = sub.add_parser("assemble", help="Build a compressed draft and actual slide cues from existing clips.")
    a.add_argument("story")
    a.add_argument("--gap", type=float, default=0.65)
    args = p.parse_args()
    if not re.fullmatch(r"[a-z0-9-]+", args.story):
        p.error("Invalid story id.")
    if args.command == "assemble" and not 0 <= args.gap <= 3:
        p.error("Gap must be within 0–3 seconds.")
    try:
        (render if args.command == "render" else assemble)(args)
    except (OSError, ValueError, subprocess.CalledProcessError, ImportError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
