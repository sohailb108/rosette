# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A browser-based 2D/3D spirograph app (up to 50 chained rings, tilt/view/perspective, gradient colours, PNG/WebM export, gallery, share links). Plain static site: **no build step, no package manager, no tests, no linter**. Open `index.html` in a browser (works from `file://`) or serve the folder over `localhost` to exercise the service worker. `README.md` documents user-facing behaviour and the parameter format in detail.

## Architecture

- **Plain scripts sharing one global scope**, not ES modules. `index.html` loads them in a fixed order (`lib/CanvasRecorder.js`, then `js/curve.js` → `normalize.js` → `params.js` → `ui.js` → … → `sheet.js`, then `main.js`, then `js/pwa.js`). Files rely on globals defined by earlier scripts (e.g. `params.js` uses constants from `colors.js`/`curve.js` at load time), so a new file must be added to `index.html` in the right position, and functions/consts are cross-file globals. `main.js` is only start-up (restore last params or load the "cosmos" preset, then `draw(true)`).
- **`js/normalize.js` + `js/params.js` are the schema hub.** `normalize.js` is DOM-free (the API page `api.html`/`js/api.js` loads only `curve.js` + `normalize.js` + `api.js`): `FIELDS`, `mergeParams` (reads params of any age), `checkParams`, `normalizeParams`. `params.js` is the form side (`readInputs`/`writeInputs`, `validateInputs`, share link). Keep rules in `normalize.js` so the app and the API never disagree. `FIELDS` maps each param key to a form element id, type and validation; copy/paste, share link, `LastParams` auto-restore, gallery entries and the AI sheet all go through `readParams`/`applyParams`-style functions here. Adding a parameter means touching `FIELDS` (and the ring list handling), the HTML control, and the caption/README. Saved format is versioned (`PARAMS_VERSION`); old three-ring (`r1`,`r2`,`r3`) params must keep loading, and params without 3D fields must draw flat.
- **Drawing pipeline:** `curve.js` (pure maths: ring points, 3D tilt, view, perspective) → `render.js` (`draw()`, chunked/animated drawing, pause/stop) → `canvas.js` (canvas size, caption strip, save image). `preview.js` draws a live preview layer over the canvas without touching the real drawing/recording; `zoom.js`, `orbit.js`, `spin.js` redraw at a different scale/view; `gizmo.js` is the axis-guide overlay; `video.js` + `lib/CanvasRecorder.js` handle recording.
- **UI layers:** `controls.js` (sliders/buttons mirroring plain inputs), `colors.js` (gradient bar), `sheet.js` (mobile bottom sheet and landscape panel), `gallery.js`/`history.js`/`ai.js` (sheets), `random.js` (Randomize, Reset, session history), `ui.js` (buttons, messages, keyboard).
- `lib/CanvasRecorder.js` is a modified third-party file (see `THIRD_PARTY.md`).

## Releasing / PWA

- On every release bump the version in **both** `index.html` (`#appVersion`) and `CACHE_VERSION` in `sw.js`; installed copies only update when `CACHE_VERSION` changes.
- **When the user asks to push, bump the version first** (in both places above, and include it in the commit that gets pushed). Bump only the minor or patch part, judged from the changes since the last release: minor for new features or notable behaviour changes, patch for fixes and small tweaks. Never bump the major part.
- **Also add a "What's new" entry to `js/changes.js`** in that same release commit: `{ version: "x.y.z", changes: ["short, user-facing line", ...] }`, newest first, 2 to 5 plain-language lines on what users will notice (not commit wording); skip it if a release has nothing user-visible. `js/whatsnew.js` shows every entry newer than the last version the user has seen (localStorage `rosette.seenVersion`) in a one-time pop-up on the first launch after an update. The data is a normal precached script, so it needs no network.
- Any new file the app loads must be added to the `FILES` list in `sw.js` (precache is cache-first) and referenced from `index.html`.
- `js/pwa.js` shows a "new version" bar rather than auto-reloading (the worker waits until the user clicks Reload).
- Deployment is GitHub Pages via `.github/workflows/pages.yml` on pushes to `master`. Its `cp` line lists the files to publish explicitly, so a new top-level file or folder must be added there too.
