# Local Arabic narration (pilot)

Use [SILMA TTS v1](https://huggingface.co/silma-ai/silma-tts), a 150M bilingual Arabic/English model with explicit diacritization support. Its code is MIT and its weights Apache-2.0. The project uses the documented Python inference API and FFmpeg, not a hosted speech-generation API. No narration is published automatically.

## Local install (Linux, Python 3.11, ffmpeg)

```bash
python3.11 -m venv .narration-venv
source .narration-venv/bin/activate
python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.6.0 torchaudio==2.6.0 torchvision==0.21.0
python -m pip install -r tools/requirements-narration.txt
```

For other devices, follow the [upstream install instructions](https://github.com/SILMA-AI/silma-tts), including its macOS dependency workaround. CPU can be slow; GPU is optional, not required by our CLI.

## Audition one scene

```bash
python tools/local_narration.py render mercy-to-animals --scene 1 --demo-voice --device cpu --download-models
```

The first run downloads open model weights into `~/.cache/kids-stories-tts`. The voice is the upstream example for audition only; do not publish it before verifying reference voice rights and approving pronunciation. Subsequent runs omit `--download-models`; the script uses only local cached weights and forces offline mode.

The preview is `.narration-work/mercy-to-animals/scene-01.mp3`. Review **every word**, including وَبَعْدَ، شَعَرَ، تَتَخَيَّلُ and صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ. The exact source script is read from stories.js. Automatic re-diacritization and text/number normalization are disabled to preserve reviewed text; SILMA still applies its internal handling for pauses and chunks. Timing/volume checks do not verify pronunciation.

## Render a full story with an approved reference

Prepare a 0.8–8.05 second reference recording that you own or have permission to use, with its exact spoken transcript. Keep both local. Use the same reference for a consistent voice.

```bash
python tools/local_narration.py render mercy-to-animals --reference-audio /your/local/voice.wav --reference-text-file /your/local/voice.txt
python tools/local_narration.py assemble mercy-to-animals
```

This renders all scenes automatically, reuses unchanged clips with matching hashes and settings, assembles one 24 kb/s mono AAC file and outputs `narration.json` with actual slide cue offsets. `--scene N --force` replaces a single scene without rerendering the rest. The CLI refuses to assemble stale audio or mismatched voice settings. Use the same seed, speed and device options to keep settings consistent.

After listening to all scenes and approving a reference voice for publication, copy the generated M4A to `assets/audio/` and the `narration` object from the draft manifest into the story metadata. Update the stories.js cache-busting version. Existing public stories and their audio remain unchanged until that explicit review and installation.

## Free automation

The pilot workflow runs local CPU inference inside a standard Ubuntu GitHub Actions runner on this public repository, with no paid speech API or credentials. It uploads a short-lived draft artifact for review, not a site deployment. The workflow uses the upstream reference, not personal audio. A personal approved voice should stay local unless you explicitly choose to share it. Push runs are restricted to the pilot branch; no scheduled work or automatic production deployment.
