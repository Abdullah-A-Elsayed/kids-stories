# Narration quality incident — repeated sounds (2027-01-02)

## Scope and current release

Owner heard duplicated partial words and stray sounds before otherwise-correct Arabic phrases in the complete mercy-to-animals story. No single scene was specified; audit all 12. The public file `assets/audio/mercy-to-animals-local-d42e7703b94f.m4a` is the original live pilot, not a clean-audio certification. Other nine stories have reviewed vocalized Fusha text and scripts only (98 scenes); hold their narration until this defect is understood and the new profile is approved.

## Evidence and root-cause assessment

- Original 12-scene local SILMA run [53298192669](https://github.com/Abdullah-A-Elsayed/kids-stories/actions/runs/53298192669), pinned SILMA TTS 1.0.5, official demo reference, speed 0.72, fixed per-scene seeds. The 120-codepoint upstream splitter made 25 inference chunks and 13 internal joins; 11 scenes had two chunks and scene 12 had three. The logged input chunks, normalized for diacritics, matched all expected script words in order: no duplicate text was submitted.
- Decoding the final AAC and comparing each cue interval against the corresponding input WAV gave normalized correlations 0.9778–0.9906. No evidence of extra audio being inserted by concatenation; cue durations matched. Automatic slide changes also suppress seeking in the playback code.
- [Upstream inference implementation](https://github.com/SILMA-AI/silma-tts/blob/main/src/silma_tts/infer/utils_infer.py) conditions each chunk on reference text/audio, estimates generated duration using codepoint ratios, and crops generated mel frames at the reference boundary. Highly vocalized Arabic disproportionately increases codepoint length; upstream applies a 1.3 speed multiplier for high diacritic density. These mechanisms plus arbitrary chunk boundaries are plausible sources of repetition or reference-tail leakage, not individually proven.
- Independent local faster-whisper small Arabic transcription [53311344718](https://github.com/Abdullah-A-Elsayed/kids-stories/actions/runs/53311344718) screened all 12 actual pilot clips: 38 normalized word edits / 288 reference words (5 insertions, 9 deletions, 24 substitutions). This is an ASR diagnostic, NOT a ground-truth pronunciation error rate. Scene 10 recognized an extra “السلام” at the start (same last word as the demo prompt); scene 8 recognized “الرجوك الرجل” and “مررة”; scene 12 recognized fragmented “إحسح سان” and “من حي من حيوان”. This corroborates the owner's report, and points upstream of assembly and player. ASR can miss subword stuttering or recognize clean speech incorrectly.
- Root cause at system level: the generation pipeline accepted every structurally valid render without a speech-content check or complete listening review. The specific model-level hypothesis is reference-tail leakage / unstable duration alignment and internal chunking; further testing is needed to isolate the exact failure per clip.

## Controlled experiment

Run [53310380800](https://github.com/Abdullah-A-Elsayed/kids-stories/actions/runs/53310380800) tested two scenes, 8 and 11, with unchanged reference, script, seed and model. Compare normalized ASR edits:

| Profile | Scene 8 (25 words) | Scene 11 (28 words) |
|---|---:|---:|
| Original (upstream splitter, 0.72) | 5 | 2 |
| Upstream splitter, 0.85 | 3 | 3 |
| Single pass, 0.72 | 3 | 3 |
| Single pass, 0.85 | 2 | 0 |

Combined candidate: zero insertions/deletions in these two clips; scene 8 still had two ASR substitutions. This is promising, not a listening-based pass. Speed values are SILMA arguments, not measured WPM. The intended delivery remains calm with natural pauses.

## Candidate and release gate

Full-story draft run [53311729229](https://github.com/Abdullah-A-Elsayed/kids-stories/actions/runs/53311729229) on branch `narration-repetition-pilot` at commit `919d8533b490531f9546e07dff87f863e95cbf77` uses experimental `--chunk-policy coherent-v2 --speed 0.85`, retaining whole sentences in at most 240 Unicode codepoints, avoiding mid-clause splitting. The dog script has one inference chunk in 11 scenes and two in scene 12. This reduces the full story to 13 inference chunks from 25. All scenes render independently and are screened by Arabic ASR with word timestamps. Tests cover exact text preservation and rejecting oversized sentences.

This branch is experimental and must not be merged blindly. Do not pass a draft because ASR has no edits: it may miss stutter, salutation/inflection problems, or stray sounds. Inspect all reported edits/timestamps, re-render flagged clips, compare with baseline, and obtain complete listening approval of the final candidate with attention to beginnings, internal repetitions, complete words, pauses, and صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ. Use an authorized/approved reference only. If any clip fails, keep draft status; vary controlled settings/seed and recheck rather than silently trimming spoken words or changing reviewed text. Once owner accepts, make the profile reproducible, validate manifest/audio hashes and all cues, install only the approved target story, bump cache version, and verify GitHub Pages. Do not enable audio on other stories until they independently pass these checks.

## Full-story pilot outcome (2027-01-02)

All 12 render jobs, assembly and Arabic ASR passed operationally. Full comparison of the same 288 expected words: upstream baseline 38 edits (5 insertions, 9 deletions, 24 substitutions), coherent-v2 candidate 33 edits (0 insertions, 4 deletions, 29 substitutions). Per-scene ASR edit counts, 1–12: baseline 2,2,1,5,6,2,1,5,4,2,2,6; candidate 1,2,4,3,6,7,1,2,2,2,2,1. Some edits are spacing/inflection recognizer mismatches. The stray initial “السلام” in scene 10 and apparent repetitions in scenes 8, 9, 12 were not recognized in the candidate. Scene 6 worsened from 2 to 7 edits, scene 3 from 1 to 4; prioritize those and scene 5 for subsequent pronunciation iteration. ASR cannot certify syllable-level fluency or accurate vowels. 

Owner explicitly requested testing only through the live site, approved focusing on this single story and instructed us to choose direction after automatic screening. The coherent-v2 candidate was published as an explicitly authorized live **pilot**, not production-quality certification, in commit `2de2255d91d3ea588368673ca595619ec64219e1`: `assets/audio/mercy-to-animals-local-2e2343b11d79.m4a`, SHA-256 `2e2343b11d79cb6bedec1fd06128438611fb0f373e27488e8a43d87cfc7582fc`, 577156 bytes, 188.525 seconds, 12 validated cue starts, cache version 11. Verified actual live browser playback with this exact new source, readyState 4 and advancing playhead. The previous audio is retained. All other story objects remain unchanged and their narration is still on hold. Keep this branch as experimental until the owner reports full-story listening results; don't batch-generate other stories based on ASR alone.
