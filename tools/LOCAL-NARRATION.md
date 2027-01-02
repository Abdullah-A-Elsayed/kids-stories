# Reusable local Arabic narration

This is the project's standard narration workflow. Use [SILMA TTS v1](https://huggingface.co/silma-ai/silma-tts) (150M parameters, Arabic/English; upstream code MIT and weights Apache-2.0) through its Python inference API and FFmpeg. Do not call a hosted TTS website/API, pay for a provider, or generate slides one by one by hand. GitHub Actions runs the model itself on standard CPU runners of the public repository; model weights are downloaded/cached, not speech generated remotely by a TTS service. No automatic publication.

## 1. Write and review Modern Standard Arabic

Read the existing story and each illustration; keep the story ID, scene order, scene count, plot, educational virtue and existing image files. New and revised scenes use clear, child-friendly فُصْحَى with short sentences, natural questions and pauses, and fully reviewed diacritics. Verify grammar and pronunciation, including case endings, شَدَّة, vowel marks, hamza, and the full spoken صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ. In an Islamic story, never add unsupported words or events to the hadith; preserve source and distinguish modern application from the historical account.

The single source of truth for rendering is the scene's `text` in `stories.js`. If scripts are maintained in `narration-scripts/`, keep them identical to the spoken scene text, in order. Do not inadvertently use the legacy colloquial transcript. Set `register: "fusha"` on revised stories. Review the text before rendering; SILMA's automatic normalization and re-diacritization are disabled to preserve the reviewed script.

## 2. Fixed voice profile and settings

The owner's first dog-story scene audition was accepted using this baseline:

| Setting | Value |
|---|---|
| Engine | SILMA TTS v1, Python package `silma-tts==1.0.5` |
| Voice | Official packaged Arabic demo reference, `infer/ref_audio_samples/ar.ref.24k.wav` |
| Reference SHA-256 | `b6b88232c3b851a3d9833c66349c71b2527de346b467ccba944809bad776c7ae` |
| Reference text SHA-256 | `884aa400d0bdcae6637369b6170f0be2c3e3992b0345437e4fbce679e6746201` |
| Speed | `0.72` (model internally applies a factor for vocalized Arabic) |
| Diffusion steps | `32` |
| Seed | `42007` + scene index |
| Normalization | No number normalization or forced tashkeel |
| Audio | 24 kHz mono PCM, loudness target −20 LUFS, 0.65 s gap between scenes |
| Final artifact | 24 kb/s mono AAC/M4A, faststart, hashed filename and exact cues |

Retain these settings rather than selecting another model or voice for each story. The demo voice is approved for the dog-story live audition; approval of its sound is not a blanket clearance of the reference-voice rights. Verify upstream reference rights before broader publication or use a consistent authorized/synthetic reference approved by the owner. A reference recording should be 0.8–8.05 seconds with the exact spoken transcript. Keep personal voice references private, not in this public repo. A different reference or inference setting changes the voice profile and requires review. Local cached scene WAVs are keyed by text and settings.

## 3. Generate all scenes (GitHub Actions, free standard CPU runners)

1. Commit the reviewed story text (or use a review branch containing it and these tools).
2. Go to **Actions → Generate Arabic narration (local SILMA) → Run workflow**.
3. Choose the branch and story ID, e.g. `mercy-to-animals`. Use scene `0` to generate all scenes; a number generates only that scene for audition. The workflow automatically parallelizes up to 12 scene jobs, then assembles the complete story. CPU generation can take several minutes per scene.
4. Wait for success and download artifact `local-arabic-narration-draft` for a full story. It has one M4A, narration.json and sidecar JSON for each scene. Per-scene artifacts include WAV, MP3 and JSON for audition/reassembly. Artifacts expire after one day; collect them promptly. The job never writes to main or publishes to Pages.

If authorized GitHub CLI is available, the equivalent command is:

```bash
gh workflow run local-narration.yml --ref main -f story=mercy-to-animals -f scene=0
```

If using a connector without workflow dispatch, use the authorized GitHub Actions UI or run locally. Do not add a permanent auto-trigger just to get around dispatch.

## 4. Local generation (Linux, Python 3.11, FFmpeg)

```bash
python3.11 -m venv .narration-venv
source .narration-venv/bin/activate
python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.6.0 torchaudio==2.6.0 torchvision==0.21.0
python -m pip install -r tools/requirements-narration.txt
python -m unittest discover -s tools -p 'test_local_narration.py' -v
# One scene for an explicitly approved demo audition:
python tools/local_narration.py render mercy-to-animals --scene 1 --demo-voice --device cpu --download-models
# A full story with an authorized reference:
python tools/local_narration.py render mercy-to-animals --reference-audio /private/voice.wav --reference-text-file /private/voice.txt --device cpu --download-models
python tools/local_narration.py assemble mercy-to-animals
```

The first run downloads weights into `~/.cache/kids-stories-tts`; subsequent runs can omit `--download-models` to use the cache offline. Use the same settings and reference across scenes. To audition a different device, use `--device cuda` or `--device mps` if supported and follow [upstream installation instructions](https://github.com/SILMA-AI/silma-tts); do not mix devices/settings in one story. Re-render a single problem scene with `--scene N --force`, then assemble all original WAV files again. Keep the default gap 0.65 seconds for the installer.

## 5. Listening QA and publish

1. Listen to every scene, following its exact script. Verify the vowels, connected-speech endings, pause positions, words, salutation, absence of other languages or hallucinated material, and child-friendly pace. The owner rated the first demonstration of the dog story excellent; that is not proof of perfect pronunciation in all new scenes. Automatic tests verify hashes, duration, signal and cue ordering, not language.
2. Fix linguistically incorrect text, or re-render failed audio without changing good text. Keep all scenes in the same voice. Do not publish an unreviewed recording except for an explicit owner-approved live pilot.
3. On the latest checkout of the intended target branch, extract the artifact without unsafe paths. Run the guarded installer with the exact story ID and explicit listening/owner-pilot approval:

```bash
python tools/install_narration_draft.py /path/to/narration.json --site . --story mercy-to-animals --approved-listening
# Only if the owner explicitly requested a live audition instead:
# python tools/install_narration_draft.py /path/to/narration.json --site . --story mercy-to-animals --accept-live-pilot
```

The installer checks the manifest/audio hash, current scene text hashes, matching settings and number of increasing cues, real audio duration, full decoding and per-scene durations. It adds a hashed audio file, changes only the selected story's `narration` object and bumps the story-data asset version in index.html. It does not commit. Review the diff; commit the audio + stories.js + index.html only. Retain old audio for cached clients; never force-push. Verify the Pages deployment and test the story in browser, including playback, pause, manual next/back, screen wake lock and automatic progression. Report only verified status.

For the production web app, keep the one file + cue-array approach. Do not preload all story audio or images. Do not commit the temporary PCM WAVs, model weights, cache, references or virtual environment.
