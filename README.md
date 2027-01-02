# حواديت قبل النوم | Kids Stories

A simple Arabic picture-story library for children, designed as a static website for GitHub Pages. Each story has illustrated pages and Egyptian Arabic narration.

The app uses plain HTML, CSS and JavaScript. No backend or account is required.

## GitHub Pages

Settings → Pages → Deploy from a branch → `main` → `/ (root)` → Save.

Live site: https://abdullah-a-elsayed.github.io/kids-stories/

## Story assets and performance

- `assets/thumbs/<story-id>.webp`: lightweight 240×160 cover thumbnails, lazy-loaded by the library.
- `assets/scenes/<story-id>-01.webp`, etc.: one independently compressed WebP per scene.
- `stories.js`: metadata, thumbnail path, and each scene's title, narration, and image path.
- `app.js`: only the active scene is requested; no full-story image preload. Browser caching handles revisits. Direct story links skip loading the library's thumbnails until the visitor returns to the library.

To add a story, create its thumbnail and scene WebPs and append its story object in `stories.js`. Do not embed images in JavaScript or reuse full contact sheets for cover images. Bump the asset-version query in `index.html` when releasing a new app/data/style version.

Legacy sprite files are retained in the repository for cached versions of the old site and as source artwork, but are no longer referenced by the current application.

## Categories and Islamic stories

The Islamic collection is featured first. All stories have a category (`islamic`, `animals`, or `life`). Islamic entries additionally require a virtue and source object with a source label, URL to the verified hadith, and adaptation note. Retell the verified essential events in child-friendly language; do not present invented dialogue or explanatory scenes as hadith. Do not depict prophets, angels, or God. Source details appear on the final scene.

Landscape phone reading uses a full-viewport picture-first layout: the artwork receives most of the width, remains uncropped, and the smaller narration column scrolls independently when necessary. Portrait reading remains stacked.

RTL navigation chevrons use physical CSS shapes instead of bidi-mirrored text characters. The shell respects all four device safe-area insets, including the iPhone Dynamic Island in either orientation. Native fullscreen is offered when available; otherwise the reader offers a clearly labelled distraction-free reading mode (it cannot hide the browser's own controls).

## Optional narrated stories

A story may declare `narration: {src, starts, duration}`: one mono AAC (.m4a) audio file and one increasing start timestamp per scene (first = 0). The source is set only on a user-initiated play action. The audio clock is the source of truth for auto-advance; manual navigation seeks to the matching cue and preserves the paused/playing state. The next scene is prefetched only near its cue while audio is playing. Returning to the library or switching stories stops audio and releases the source. No change to non-narrated stories or ordinary thumbnail-only loading.

The reader requests the Screen Wake Lock API while narration is running (including buffering after a deliberate play action). It releases the lock on pause, finish, error, leaving the story, or hiding the page; it reacquires when playback resumes or the page becomes visible. Unsupported browsers and OS power-saving denials fall back to ordinary playback.

## Narration pronunciation

The spoken script can differ from the displayed orthography only to guide natural Egyptian pronunciation, such as بِير / مَيَّه, including explicit vowels on ambiguous words and the full spoken salutation صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ. Keep a vocalized source script in `narration-scripts/` and use it to render each scene, without adding unsupported events or dialogue to the original hadith. The corrected recording has a versioned filename to bypass stale audio caches; retain the older recording for previously cached story metadata.

## Formal Arabic narration pilot

`mercy-to-animals` now uses fully vocalized, age-appropriate Modern Standard Arabic (`register: "fusha"`) for both the on-screen copy and narration. Preserve the original hadith's core events and identify the final scene as a contemporary application. Render at a gentle child-friendly pace, observe correct connected-speech endings and pauses, and reuse the same standalone spoken salutation in both occurrences. The vocalized script is maintained as `narration-scripts/mercy-to-animals-fusha.txt`. Retain earlier versioned audio files for cached old story metadata; do not load them on the new version.
