# Spirograph – Review Notes

Found by reading the code (`main.js`, `index.html`, `style.css`, `lib/CanvasRecorder.js`, `README.md`). Nothing was run in a browser, so items marked *(verify)* are likely but unconfirmed.
Each item has the problem, where it is, and a suggested fix. Ordered roughly by severity.

---

## A. Bugs – features that don't work

### A1. ✅ DONE – Animated drawing in **line mode** draws nothing
- `main.js:151-161` (`DrawCirclesDelayed`): with "Use Dots" unchecked it calls `beginPath`/`moveTo`/`lineTo` for every segment but never calls `ctx.stroke()`. The `stroke()` on line 165 is commented out.
- **Fix:** call `ctx.stroke()` after each `lineTo`, i.e. once per tick (or per segment). Do the `beginPath`/`moveTo` once per tick instead of per point, and carry the last point across ticks.
- **Report (done):** in `DrawCirclesDelayed` the `beginPath`/`moveTo(old_x, old_y)` now run once per tick (the last point is carried across ticks via `old_x/old_y`), and `ctx.stroke()` runs once after each tick's batch of `lineTo`s. A final `stroke()` was also added on the completion path, which returns from inside the loop, so the last batch isn't lost. The unused commented-out `stroke()` was removed. Dot mode is untouched. Not run in a browser.

### A2. ✅ DONE – Dot size is ignored while animating, and dots look different from the static ones
- `main.js:158` uses `strokeRect(x, y, 1, 1)`. The static path (`main.js:185`) uses `strokeRect(x, y, dotSize, dotSize)`.
- `lineWidth = dotSize` also applies to the stroked outline, so the final dot is about `size + dotSize` wide. That is 1+d when animated and 2d when static, so the same params give different pictures. Dots are also anchored at their top-left corner, so they are shifted by half a dot relative to the line.
- **Fix:** write one `plot(x, y)` helper used by both paths. Use `ctx.fillRect(x - d/2, y - d/2, d, d)` or `arc`, with a gradient `fillStyle`. Don't stroke rectangles.
- **Report (done):** added a `plot(x, y)` helper in `main.js` that draws a filled circle of diameter `dotSize` centred on the point (`beginPath`, `arc(x, y, dotSize/2, 0, 2π)`, `fill`). Both `DrawCirclesDelayed` and `DrawCircles` now call it instead of `strokeRect`, so animated and static dots have the same size (`dotSize`) and are centred on the point (dots are now round, not square). `draw()` now also sets `ctx.fillStyle = gradient` so dots get the gradient colour. `lineWidth` is unchanged and now only affects line mode. Not run in a browser.

### A3. ✅ DONE – "Load" (localStorage) doesn't restore the interval, dot size or dot mode
- `main.js:278` destructures `pause` into a new implicit global, but `writeInputs()` reads `pauseDuration`. The interval field is never restored.
- `saveParams` (`main.js:283`) doesn't store `dotSize` or `putDots`, so those are never restored either.
- `JSON.parse(localStorage.getItem("Params"))` is `null` if nothing was saved, so destructuring throws `TypeError`.
- **Fix:** use one shared `getParams()` / `applyParams()` pair for localStorage and clipboard. Map `pause` to `pauseDuration`, include every field, and guard against `null`.
- **Report (done):** Added shared `getParams()` / `applyParams()` in `main.js`. `getParams()` returns every field (including `dotSize` and `putDots`) with `pause` mapped from `pauseDuration`; `saveParams` now uses it. `loadParams` uses `applyParams`, which maps `pause` to `pauseDuration`, and it handles a missing `Params` entry (shows "No saved parameters found") and bad JSON (try/catch plus inline message) instead of throwing. The stray globals are gone. Not run in a browser.

### A4. ✅ DONE – "Paste" (clipboard) doesn't restore the dots checkbox or the interval
- `main.js:295` destructures `useDots` (a typo for `putDots`) and `pause` (not `pauseDuration`). Both create stray globals, so "Use Dots" and "Interval" are never applied.
- There is no `try/catch` around `JSON.parse` and no `.catch()` on the promise. Invalid or empty clipboard text causes an unhandled rejection with no feedback.
- Missing keys become `undefined`, and `writeInputs` then writes the string `"undefined"` into the inputs.
- **Fix:** same shared `applyParams()` as A3. Validate each key, keep the current value when it is missing, and show a message on failure.
- **Report (done):** `fromClipboard` now goes through the same `applyParams()`, so `putDots` (also accepted as legacy `useDots`) and `pause` are applied with no stray globals. `applyParams` checks each key (numbers must be finite, colours non-empty strings, flags booleans) and keeps the current value for missing or invalid keys, so `"undefined"` is never written into the inputs. `JSON.parse` errors and clipboard errors are caught with `.catch()` and shown in an inline message under the buttons (`showMessage`).

### A5. ✅ DONE – Save / Copy use stale values, not what is currently in the form
- `saveParams` and `toClipboard` serialize the globals `r1, r2, …`, which are only refreshed by `readInputs()` inside `draw()`. If you edit a field and click Copy or Save without drawing, the old values are saved.
- **Fix:** call `readInputs()` at the start of both functions.
- **Report (done):** `getParams()` calls `readInputs()` first, and `saveParams` and `toClipboard` both use it, so they serialize what is currently in the form even if you haven't drawn. `applyParams` also calls `readInputs()` first, so keys missing from pasted data fall back to the current form values. `toClipboard` also gets a `.catch()` with an inline message.

### A6. ✅ DONE – README "Cool Params" can't be pasted correctly
- `README.md:4` uses the key `animate`, but the code expects `doAnimate`. It also has no `dotSize` / `putDots`, so pasting leaves the animate checkbox unchanged and `writeInputs` fills in `undefined` for the missing fields.
- **Fix:** regenerate the README sample with the Copy button, and make `applyParams` accept the legacy `animate` key.
- **Report (done):** `applyParams` has accepted the legacy `animate` / `pause` / `useDots` keys since A7-A10, and the README sample was regenerated in the current format (with `version`), so it pastes correctly. I checked that pasting it sets the form as expected.

### A7. ✅ DONE – Starting a new draw while an animation is running breaks state
- `cleanup()` clears the intervals, so the completion callback never runs:
  - Save Image / Save Video stay disabled until some later animation finishes.
  - `isRecording` stays `true` and `recorder.stop()` is never called. The MediaRecorder keeps running and accumulating blobs (a memory leak).
  - The next animated draw skips `recorder.start()` because `isRecording` is still `true`.
- "Draw Over" while animating (and Enter) starts a second concurrent interval. Both share the same `x/y` globals and the same recorder. When the first finishes it re-enables the buttons and stops the recorder, which cuts off the second.
- **Fix:** keep a single `currentAnimation` object. Starting a new draw cancels it through one `stopAnimation()` that also clears the interval, stops the recorder, resets `isRecording` and re-enables the buttons. Alternatively, ignore draw requests while animating and add a **Stop** button.
- **Report (done):** Replaced the `intervals` array with a single `currentAnimation` (`{interval, stopTimer}`) and a `stopAnimation()` that clears the interval and the pending recorder-stop timer, stops the recorder, resets `isRecording` and re-enables Save Image. `draw()` calls it (after validation) for both Draw New and Draw Over, so there is never more than one animation, and a stale 1-second stop timer can't cut off a new recording. `CanvasRecorder` now ignores events from a recorder that was replaced by a newer one, and `stopRecording` checks the state.

### A8. ✅ DONE – "Save Video" can download an empty or truncated file
- The button is enabled at page load. If you never animated, `recordedBlobs` is empty and `supportedType` is `null`, so you download a 0-byte file.
- On completion the buttons are re-enabled immediately (`main.js:94`), but `recorder.stop()` runs 1 second later (`main.js:140-143`). Clicking Save in that second gets an incomplete file, because the last data blob arrives on `stop`.
- **Fix:** disable Save Video until recording has actually stopped. Enable it from the recorder's `onstop` callback, and do nothing if there is no data.
- **Report (done):** Save Video is `disabled` in `index.html` and is disabled when an animation starts. `CanvasRecorder` got `hasData()` and an `onstop` callback; `main.js` enables the button from `onstop` only if there is data, i.e. after the last blob has arrived. `saveVideo()` and the recorder's `download()` do nothing when there is no data. The completion callback no longer enables the button.

### A9. ✅ DONE – Invalid numbers can hang the page or an animation forever
- `step = 0`, negative, or `NaN` makes the `for` loop in `DrawCircles` (`main.js:182`) never end and freezes the tab. In animated mode the animation never finishes.
- `turns` very large (README suggests 200) with a small step blocks the UI in static mode.
- `pauseDuration = NaN` makes `n` NaN, so the inner loop never runs and the animation never ends.
- Empty inputs become `0` (`+""`), and letters become `NaN`, with no feedback. Invalid colours throw a `SyntaxError` from `addColorStop` *after* the canvas was already cleared, and leave the buttons in whatever state they were in.
- **Fix:** validate in `readInputs()`. Require finite `step > 0`, `turns > 0`, `pause >= 0` and positive radii, and cap the total point count. Highlight the bad field and abort the draw before clearing. Use `<input type="number" min step>`. Validate colours with `CSS.supports('color', value)` or a try/catch around `addColorStop`.
- **Report (done):** Added `validateInputs()`, called at the start of `draw()` before anything is cleared or stopped. It requires every number field to be non-empty and finite, and Step and Turns > 0, Line/Dot Width > 0, Interval >= 0 and radii >= 0 (0 is allowed so a circle can be switched off). It also rejects `Turns*2π/Step` above 5,000,000 points, and checks colours with `CSS.supports('color', …)`. Bad fields get Bootstrap's `is-invalid` highlight (cleared on edit), the first one is focused, and the reasons are shown with `showMessage`. Not done: switching inputs to `type=number`. While testing in a browser I found and fixed a bug in this change: `MAX_POINTS` / `COLOR_IDS` were declared with `const` below the first `draw(true)` call and threw on load; they are now at the top of `main.js`.

### A10. ✅ DONE – The Enter shortcut double-fires and misfires
- The listener is on `keyup` for the whole body (`main.js:27`). Pressing Enter on a focused button fires the button's own click on keydown, then `draw()` again on keyup, so there are two draws.
- Pressing Enter on a focused "Save Image" link or a checkbox also triggers a draw.
- `event.keyCode` is deprecated, and `preventDefault()` runs on every key.
- **Fix:** use `event.key === 'Enter'`. Ignore the event when the target is a button or link, and only call `preventDefault` when handling Enter. Wrap the inputs in a `<form>` with a submit handler, which gives Enter-to-draw for free.
- **Report (done):** Replaced the body `keyup` listener with a `keydown` listener that uses `event.key === 'Enter'`, ignores key repeat, ignores events whose target is a button, link, select, textarea or checkbox, and calls `preventDefault()` only when it draws. So Enter on a focused button no longer draws twice and Enter on a checkbox or the Save Image link no longer draws. I did not wrap the inputs in a `<form>`: without a submit button, browsers don't submit on Enter with several text fields.

### A11. ✅ DONE – "Draw Over" garbles the caption
- `addText()` runs on every draw, but only `Draw New` clears the canvas. Overlapping gray captions pile up with different parameters.
- The caption is drawn before the curve, so the curve overdraws it. It omits `dotSize` / `putDots`, and it is clipped on small canvases because the string is long.
- **Fix:** make the caption optional (a checkbox), draw it only when clearing, or draw it on a separate overlay canvas and composite on save. Wrap or shorten the text, and use a font family that exists on Linux/Mac too (`sans-serif`).
- **Report (done):** `draw()` now calls `addText()` only when the canvas is cleared (Draw New), so captions no longer pile up under Draw Over. `addText()` wraps the text on word boundaries to the canvas width (so it is no longer clipped on small canvases), uses `sans-serif`, and now includes the dot/line mode and size. The caption is still drawn before the curve, so the curve can cover it; the saved image still includes it (see D1). Not run in a browser.

---

## B. Canvas / layout problems

### B1. ✅ DONE – Canvas size is computed once and depends on a fragile layout trick
- `main.js:35-43` sizes the canvas from the container's `getClientRects()` once at load. There is no `resize` / `orientationchange` handling.
- In landscape the container's height comes from the stretched sidebar column, so the canvas size depends on how tall the settings panel is. On a phone in landscape (<768px wide, stacked columns) the container has no height source and may collapse to the canvas default (~150px) *(verify)*.
- The container rect includes the Bootstrap column padding, so the drawing buffer size doesn't match the CSS content box (`style.css:5-9` sets 100% width/height). That causes slight scaling and blur.
- **Fix:** use a fixed-aspect square wrapper (CSS `aspect-ratio: 1/1; width: min(100%, 90vh)`). Set the canvas buffer size from `canvas.clientWidth` and `clientHeight`. Add a debounced `ResizeObserver` that rescales, or at least warns that the drawing will be cleared.
- **Report (done):** The canvas now sits in a CSS-sized square wrapper (`#canvasWrap`: `width: min(100%, 90vh); aspect-ratio: 1/1`) and is absolutely positioned to fill it, so its size no longer depends on the sidebar height or on Bootstrap column padding. A new `sizeCanvas()` sets the buffer from `canvas.clientWidth/clientHeight` (the border-box canvas's content box, so no scaling or blur). A debounced (250 ms) `ResizeObserver` stops any animation, resizes and clears the canvas when its size really changes, and shows a warning to press Draw New. Checked in headless Chromium at 1280px and 420px wide (including 2× pixel density).

### B2. ✅ DONE – No HiDPI support, so the image is blurry on retina screens
- The buffer is `cw × ch` CSS pixels, with no `devicePixelRatio` scaling. Saved PNGs and videos are low-res.
- **Fix:** `canvas.width = cssW * dpr`, `ctx.scale(dpr, dpr)`, and offer an "export size" option for the saved image.
- **Report (done):** `sizeCanvas()` sets `canvas.width/height` to the CSS size × `devicePixelRatio` and calls `ctx.setTransform(dpr, …)`, so all drawing code keeps using CSS pixels (`cw`, `ch`). Saved PNGs and recorded video are now at device resolution. Not done: a separate "export size" option.

### B3. ✅ DONE – Default radii are scaled in a strange way and don't match the HTML
- `main.js:49-51` overwrites the HTML defaults (200 / 100 / 20) with scaled values. The HTML values are therefore misleading, and the dot size default differs too (HTML `2`, JS `3`).
- `roundTo5(x)` = `ceil((x + 1) / 5) * 5` always rounds *up*, and adds 5 when `x` is already a multiple of 5. Use `Math.round(x / 5) * 5`.
- Nothing warns when `r1 + r2 + r3 > min(cw, ch) / 2`, so the drawing is silently clipped at the canvas edge.
- **Fix:** one source of defaults, in JS or HTML. Add a "fit to canvas" option that scales all radii so the sum fits.
- **Report (done):** Removed the JS code that overwrote the radii, and `roundTo5()`. The HTML values are now the only defaults (200 / 100 / 20, dot size 2; the unused JS `dotSize = 3` is now 2). Added a "Fit to canvas" checkbox (on by default, saved and pasted as `fit`): when `r1 + r2 + r3` is larger than `min(cw, ch)/2 - dotSize`, all radii are scaled by `fitScale` while drawing (the inputs are not changed). With it off, the same condition shows a warning that the drawing will be clipped.

### B4. ✅ DONE – Layout / markup issues
- `index.html`: duplicate `<meta charset>` and `<meta viewport>` (lines 5-9). The Bootstrap script is loaded in `<head>` without `defer`.
- Settings are a `<table>` with `<br>` spacer rows. There are no `<label for>` associations, so clicking a label does nothing, and screen readers get no names. Use Bootstrap form groups with real labels.
- `class="btn btn-warning bg-dark"`: `bg-dark` overrides the variant, so the colour variants are pointless.
- Checkboxes have an empty `value=""`. `style.css` sets `input { width: 100px }` for every input, including checkboxes.
- Container padding `px-5` wastes space on mobile. The `<h1>` is a direct child of `.row` without a column.
- Redundant `body { background-color: black }`, since `bg-dark` is already set.
- **Report (done):** `index.html`: removed the duplicate `<meta charset>` / `<meta viewport>`, added `defer` to the Bootstrap script, replaced the `<table>` and `<br>` spacer rows with Bootstrap `row` / `col-6` form rows grouped with `mt-3`, and gave every field a `<label for>` (so clicking a label works and screen readers get names). Buttons use `btn-outline-warning/success/primary` instead of `bg-dark`, so the colour variants show. Removed the empty checkbox `value=""`, and `input { width: 100px }` and the redundant `body` background rule from `style.css`. The container uses `px-3 px-md-5 py-3 py-md-5`, and the `<h1>` and intro are in a `col-12`. Button rows use `g-2` instead of `mx-1` (no horizontal scrollbar on a 420px screen).

---

## C. Animation / recording quality

### C1. ✅ DONE – Animation speed control is non-linear and timer-based
- `main.js:122-124`: for `pause < 10`, `n = 100 - pause*10` points are drawn per tick, otherwise 1 point per tick. At 9 ms it draws 10 points per 9 ms, at 10 ms only 1 point per 10 ms, a 10× speed cliff. Non-integer values still draw `ceil(n)` points, and `pause > 10` slows linearly.
- Browsers clamp `setInterval` to about 4 ms (and 1 s in background tabs), so values 0-4 all behave the same, and the animation (and video) stalls when the tab is hidden.
- The `busy` flag is pointless in single-threaded JS. The help text calls it "the delay between each line drawn", which is no longer true.
- **Fix:** replace it with `requestAnimationFrame` and a single "Speed (points per frame)" control (or a duration in seconds, with points per frame computed from the total number of points). This also gives smooth video capture.
- **Report (done):** The `setInterval` loop is now a `requestAnimationFrame` loop (`drawAnimated`) driven by one control, "Speed (points/frame)" (`pointsPerFrame`, default 20; fractions accumulate, must be > 0). The `busy` flag and the 10× cliff are gone, and the help text is updated. The old `pause` key (and the README sample) is still accepted by `applyParams` and converted to an approximate points-per-frame. Because `requestAnimationFrame` pauses in hidden tabs, an animation (and its video) now pauses with the tab instead of crawling. Tested in Chromium: ~32 frames for a 640-point drawing at 20 points/frame took ~0.56 s.

### C2. ✅ DONE – Point counts differ between static and animated modes
- Static: `a < turns*2π + step`. Animated: stops when `a > turns*2π`. The curves can end one point apart.
- **Fix:** share one generator, e.g. `function* points()`, or precompute the point count `N = Math.ceil(turns*2π/step)`.
- **Report (done):** `pointCount(p) = ceil(turns·2π / step)` and `pointAt(p, i)` (angle `i·step`, so no float drift from `a += step`) are shared by `drawStatic` and `drawAnimated`, and both draw points `0..pointCount` inclusive. Tested: dot mode gives identical pixel counts when animated and static. The point cap in `validateInputs` uses the same function.

### C3. ✅ DONE – Implicit globals and shared mutable state
- `x, y, a, b, c, old_x, old_y` are undeclared and assigned from `calcNext` and the loops. `i = intervals.indexOf(...)` (line 134) also leaks. Code breaks under `"use strict"` and modules, and concurrent animations (A7) share them.
- All params are top-level `var`s, which are read from nested closures.
- **Fix:** add `'use strict'`, declare everything with `let`/`const`, return `{x, y}` from `calcNext`, and put the state in a single `params` object.
- **Report (done):** `main.js` now has `'use strict'` and no implicit globals (it ran without errors in strict mode). The drawing helpers are top-level functions, `calcNext` became `pointAt(p, i)` returning `{x, y}`, and all state is passed explicitly. The 14 loose parameter variables are replaced by one `FIELDS` table plus a params object: `readInputs()`, `writeInputs()`, `validateInputs()` and `applyParams()` are all generated from it. `draw()` takes a `curve` snapshot, so editing the form or calling Save/Copy during an animation can't change it half way. The unused shape helpers (E1) are kept as-is.

### C4. ✅ DONE – Recorder issues (`lib/CanvasRecorder.js`)
- `typeof stream == undefined` (line 16) is always false (it compares to the value, not the string `"undefined"`). If `captureStream` is unsupported the constructor returns early but `start/stop/save` still exist and crash on `mediaRecorder === null`.
- MIME list has invalid entries: `'video/webm,codecs=vp9'` (should be `;`), `'video/vp8'`, `daala` (dead codec), and needless `\;` escapes. If none match, `mimeType: null` is passed anyway. Prefer `video/webm;codecs=vp9`, `vp8`, then plain `video/webm`.
- `stopRecording()` doesn't check `mediaRecorder.state`, so a second stop throws `InvalidStateError`.
- Unused hidden `<video>` element. Blobs grow unbounded for long recordings.
- WebM files from MediaRecorder lack duration/seek info, so players can't scrub. Mention this in the UI or use a fixer lib.
- `captureStream()` with no frame rate only emits frames when the canvas changes. Static pauses are then dropped from the video.
- **Fix:** repair those checks, guard the state, expose `isSupported()`, and hide or disable the Video button when unsupported. Consider `captureStream(30)`.
- **Report (done):** `lib/CanvasRecorder.js` rewritten: it checks `MediaRecorder` and `captureStream` support properly and exposes `isSupported()` (the Save Video button is hidden when unsupported); `start()` returns whether it worked (no more `alert`); the MIME list is `video/webm;codecs=vp9`, `vp8`, then plain `video/webm`, with no invalid entries and no `mimeType: null`; `stop()` is guarded against a missing or inactive recorder; the unused hidden `<video>` is removed; `captureStream(30)` keeps the video running while the canvas is static. The Save Video button has a tooltip about WebM not being seekable in some players. Not done: unbounded blob growth for very long recordings, and fixing the WebM duration. Verified in a real (Xvfb) Chromium: data is recorded and Save Video is enabled when it stops.

---

## D. Saving images

### D1. ✅ DONE – "Save Image" implementation is hacky
- An `<a href="#">` whose `href` is set in its own onclick (`main.js:264-268`) works only because the handler runs before navigation. It uses a huge data URL and has an unused commented line. The "disabled" state is only a CSS class (`pointer-events: none`), so keyboard users can still activate it.
- The saved PNG includes the gray caption text.
- **Fix:** use a `<button>` plus `canvas.toBlob()` and `URL.createObjectURL`, with a real `disabled`. Add an option to exclude the caption.
- **Report (done):** "Save Image" is now a real `<button>` (so `disabled` works, keyboard included) that saves with `canvas.toBlob()` and a temporary object URL, revoked afterwards; the commented-out line is gone. The caption stays on the canvas (so saved images and videos carry their settings) but now lives in a strip below the square drawing area, so the curve always has its full square and is clipped to it. "Draw New" clears the canvas and starts the strip with one caption; each "Draw Over" makes the canvas taller by the height of its own (word-wrapped) caption, copying the existing pixels across, so every parameter set used in the image is listed. There is no cap on the number of captions. The square keeps its size (the page just gets taller). A window resize still clears the canvas and resets the strip. Checked with Chromium screenshots (desktop and phone width, static mode, three captions); the PNG download was not exercised.
- **Video (follow-up to D1):** the video no longer includes the caption strip and is no longer limited to the last draw. It is recorded from a hidden canvas that always holds only the square drawing area, so its frame size stays fixed while the visible canvas grows. One video session starts at the first animated draw after "Draw New", is paused when an animation ends (the 1 s tail is kept), and resumed by the next animated "Draw Over", so idle time is not recorded. "Draw New" and a window resize discard it. "Save Video" is enabled while paused and saves everything so far. Tested in real-time Chromium (Xvfb): two animated draws with a 3 s idle gap gave one 797x797 video of about 3 s while the visible canvas was 797x853.

---

## E. Dead / unfinished code

### E1. ✅ DONE – Square and Ellipse shapes exist but are unreachable (and the square is wrong)
- Latest commits are "Square and Ellipse", but `caclSqrX/Y`, `calcEllipseX/Y` and `calcCircleX/Y` are only referenced from commented-out lines (`main.js:199-203`). There is no UI for them.
- `caclSqrX/Y` (typo in the name) are **discontinuous**: for `a ∈ [0, π/4)` x = r, then at π/4 x = r·cos(π/4) ≈ 0.707r, a jump (and similarly for y). Negative angles skip every branch because `a % 2π` can be negative.
- The ellipse uses the polar form (fine), but it is a fixed 2:1 ratio and its angular speed is not uniform.
- **Fix:** a square can be made as `m = max(|cos a|, |sin a|); x = r*cos(a)/m; y = r*sin(a)/m` (continuous, handles negatives). Add a shape selector per circle (circle / square / ellipse + ratio), and refactor `calcNext` to take a list of `{radius, speed, shape}` rings. That also removes the hard-coded three-circle limit.
- **Report (done):** each of the three circles now has a "Shape" selector (circle / square / ellipse), plus one "Ellipse ratio (height / width)" field used by every ellipse. The shapes are in `shapePoint()`: the square uses the continuous `cos/max(|cos|,|sin|)` form (works for negative angles, no jumps; checked numerically, max step 0.002 per 0.001 rad), and the ellipse is now `(cos a, ratio·sin a)`, so it moves at a uniform rate. `pointAt()` loops over a `rings` list (`ringsOf()` builds `{r, speed, shape}` from the form), so the maths no longer assumes three circles. "Fit to canvas" accounts for ellipses taller than wide. The caption lists non-circle shapes and the ratio. Params (Save/Load/Copy/Paste) include `shape1-3` and `ratio`; older params without them still load. The old `calc*`/`cacl*` helpers are deleted. Not done: the form still has exactly three circles (an add/remove-ring UI would be a bigger change). Checked with a Chromium screenshot (square + ellipse).

### E2. ✅ DONE – Leftover debugging and comments
- `console.log("canvas: ", …)`, `console.log("done")`, the commented `DrawCircles(800, 800, 200, …)` call, the C#-style `// Pen p = new Pen(...)` comment, the commented `ctx.clearRect`, and `dur` comments.
- **Fix:** delete them; the git history keeps them.
- **Report (done):** the `console.log` calls, `DrawCircles`, the C# `Pen` comment, `clearRect` and `dur` comments were already gone in the C rewrite. The last leftovers, the commented-out shape lines in `pointAt()` and the unused helpers, were removed with E1. The one remaining `console.error` (in `lib/CanvasRecorder.js`, for a failed `MediaRecorder`) is intentional.

---

## F. Usability and robustness (improvements)

### F1. ✅ DONE – Labels don't match the code
- Inputs `txtSpeed1` / `txtSpeed2` are labelled "Speed2" / "Speed3", and the colour input has id `color2` while the others are `txtColor1/3`. This invites exactly the kind of mix-ups seen in A3/A4.
- The help text doesn't mention "Line/Dot Width" or "Use Dots".
- **Fix:** rename ids consistently (`speed2`, `speed3`, `color2`), and update the help text.
- **Report (done):** Renamed the ids to `txtSpeed2`, `txtSpeed3` and `txtColor2`, so each id matches its label (the params keys `s1`/`s2` are unchanged, so saved and copied params still load). The help text now also explains "Line/Dot Width", "Use Dots" and the Pause/Stop buttons.

### F2. ✅ DONE – No Stop / Pause / progress for animation
- Once a long animation starts (e.g. 200 turns) the only way to cancel is to start another draw (which triggers A7).
- **Fix:** add Stop and Pause buttons and a progress bar (`a / (turns*2π)`).
- **Report (done):** Added Pause/Resume and Stop buttons and a thin progress bar under them. Pause also pauses the video recording and lets you save the image meanwhile; Resume continues from the same point. Stop ends the animation and keeps what is drawn. Pause is disabled once all points are drawn (only the 1 s video tail remains). The bar shows points drawn / total points.

### F3. ✅ DONE – Sampling aliasing isn't explained or guarded
- With defaults `step=0.005` and `s1=500`, the second circle advances 2.5 rad per sample. The picture is a sampling (moiré) pattern rather than a true curve, and line mode looks like noise. That is probably intentional for the "cool" look, but it surprises users.
- **Fix:** show a hint or warning when `step * max(s1, s2) > ~0.5`. Optionally add a "Smooth" mode that sets `step = 0.02 / max(1, s1, s2)`.
- **Report (done):** `draw()` now shows a warning when `step * max(1, |s1|, |s2|) > 0.5` (constant `MAX_SMOOTH_ANGLE`), naming the actual angle per point and the largest Step that would be smooth. It is a hint only; drawing still proceeds, so the default "cool" look is kept. It is combined with the existing clipping warning. I did not add the optional "Smooth" mode.

### F4. ✅ DONE (partly) – Parameter-handling nice-to-haves
- Colour gradient is fixed to the canvas diagonal, not to the curve. Optionally colour by progress (hue from `a / total`). Use `<input type="color">` for colours, or at least validate them.
- Offer auto "Turns" for closed curves: if `s1` and `s2` are rational, compute the LCM period.
- Drawing a large static curve blocks the UI thread. Draw in chunks with `requestAnimationFrame`, or use `OffscreenCanvas` and a worker.
- Persist the last-used params automatically; support multiple named presets; encode params in the URL hash for sharing.
- `window.scrollTo(0, 0)` on every draw (`main.js:70`) is jarring on mobile when the buttons are below the canvas. Only scroll when the canvas is off-screen.
- `JSON.stringify(params)` from the clipboard is not versioned. Add a `version` field to handle future format changes.
- **Report (done):**
  - *Auto turns:* an "Auto" button next to Turns sets it to the number of turns after which the curve closes. Speeds are read as exact decimals (up to 6 decimals), so 7.01 / 3.03 gives 100 turns and 0.5 / 0.25 gives 4; it refuses if that would exceed the point limit.
  - *Large static curves:* static drawing now runs in ~12 ms chunks per animation frame, like the animated mode, so the page stays responsive. Stop, Pause and the progress bar work for it too, and Save Image is enabled when it finishes. Both modes share one `drawCurve()`.
  - *Persistence:* the params of each draw are stored as "last used" and restored on the next visit. A "Copy share link" button copies a URL with the params in the hash (`#p=...`), which is applied when the page opens (it wins over "last used").
  - *Scrolling:* the page only scrolls to the top on a draw if the canvas is scrolled partly out of view.
  - *Versioning:* saved / copied / shared params now carry `"version": 1`; params from a newer version are rejected with a clear message. Older params without a version still load.
  - *Not done:* colouring by progress, `<input type="color">` (colours are already validated, since A9), multiple named presets, and an OffscreenCanvas worker (chunking solves the blocking; a worker is not needed for that).

### F5. ✅ DONE – Project hygiene
- No `.gitignore`, and `README.md` has only the sample params. Add a description, usage, a screenshot, and an explanation of each parameter.
- `CanvasRecorder.js` (third-party, MIT) lacks a license note in the repo.
- All logic lives in global scope with inline `onclick=` handlers. Consider `type="module"` and `addEventListener`, and split into `render.js`, `params.js`, `ui.js`, `recorder.js` (the "separated files" commit started this).
- **Report (done):**
  - Added `.gitignore` (OS and editor files, `node_modules/`, downloaded `spirograph.webm` / `.png`).
  - Rewrote `README.md`: description, how to use it, a table of every parameter, the corrected sample params, and the file list. No screenshot was added (it needs a real capture; drop one in and link it).
  - Added `THIRD_PARTY.md` with the licence notes for Bootstrap (MIT, 5.3.3) and CanvasRecorder (MIT, upstream link, noting this copy is modified). It points to the upstream repository for the licence text rather than copying one with an unknown copyright line.
  - Replaced all 12 inline `onclick=` handlers with `data-action` attributes and one delegated click handler in `main.js`.
  - Split `main.js` into plain script files under `js/` (`curve`, `params`, `ui`, `video`, `canvas`, `render`) plus a small `main.js` that starts the app. I chose plain scripts over `type="module"` because browsers refuse to load ES modules from `file://`, so modules would force a web server. The files still share one global scope and must load in the order listed in `index.html`; the button table looks functions up lazily so only top-level setup code depends on that order. Every original function is present exactly once, and I re-tested drawing, Pause/Stop, Draw Over, validation and static drawing in Chromium.

---

## Suggested order of work
1. A1, A2, A7, A8, A9 (core drawing / animation correctness and stability).
2. A3, A4, A5, A6 (one shared `getParams` / `applyParams` fixes all of them).
3. A10, A11, B1-B3, C3 (input handling, layout, cleanup).
4. C1, C2, C4, D1 (animation timing, recorder, image saving).
5. E1, F1-F5 (new features, polish).
