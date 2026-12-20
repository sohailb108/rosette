# Rosette

A browser-based spirograph app, in 2D and 3D. Up to 50 rings are chained together, each one's centre at the
end of the previous one's radius, and the tip of the last one traces a curve. Each ring can be tilted
in space, and the curve is seen in perspective from a view you can turn by dragging. Draw it instantly
or animate it, save the result as a PNG image or a WebM video, and share the parameters with others.

**Live site: https://sohailb108.github.io/rosette/**

No build step and no server: open `index.html` in a recent Chromium-based browser or Firefox.
(Saving video needs `MediaRecorder` and `canvas.captureStream`.)

## Using it

- **Draw** clears the canvas and draws (or press Enter). Turn on **Keep previous drawing** (Drawing card) to
  draw on top of what is there instead; each such draw adds another caption line (the canvas grows to fit it).
  The switch is not saved: it is off again after a reload. Randomize, Reset, History and the Gallery always clear.
- **Randomize** (in the top bar beside Reset and History, or press R) draws a random closed curve with random colors (most of them dense, like the newer gallery presets: thin connected lines, many turns; about a third are tilted in 3D, with a gentle view angle and perspective); **Reset** (next to it) starts over: it stops a running animation and draws two simple rings with the default colors, unzoomed and in the front view (the Width, Dots, Animate, Caption and Fit settings are kept). Every draw on a clear canvas (Draw, Randomize and Reset) is remembered. **History** (top bar) lists them all (up to 1000, for the current session) as thumbnails: click one to draw it again, or press ☆ to save it to your gallery.
- Every drawing gets a caption with its parameters, so saved images and videos can be reproduced. The **Caption** switch in the Style card turns it off.
- On narrow screens the drawing buttons move to a bar at the bottom; Pause and Stop are there too (disabled until an animation runs). Held sideways, they move to the top bar as icons (Draw keeps its word) to leave the height to the picture.
- **Zoom** (the + / − buttons on the canvas, the mouse wheel, or the + − 0 keys) redraws the curve larger, so it stays sharp; Shift- or right-drag to pan, pinch with two fingers on a touch screen, and the round button (e.g. 4.9×) or 0 returns to the whole picture. Zooming stops a running animation and shows the zoom in the caption; Save image saves what you see. A new curve (Randomize, History, Gallery) starts unzoomed. The zoom is not part of the saved parameters.
- **Turning the 3D view:** drag on the canvas to orbit (the curve shows as a fast preview while you drag; when you let go it is drawn properly, static, replacing the current History entry). On a touch screen move two fingers together to orbit, and pinch to zoom. Shift-drag or right-drag pans with a mouse (also when not zoomed; the 1× button then brings the picture back to the centre); when zoomed, one finger pans on touch. Click the axis guide to go back to the front view. **Spin** (3D view card) turns the curve around by itself at the chosen speed (°/s, negative the other way), also while a curve is being drawn: the picture so far is painted again from its points every frame, so dense curves turn more slowly. Dragging the canvas, Reset or the axis guide stop it; a new Draw or Randomize does not. The caption keeps the view the curve was drawn with, and Keep previous drawing does not survive a spin.
- **On a phone** the canvas fills the screen and the settings are a sheet at the bottom: swipe sideways to change card (Rings, Color, 3D, Style, Drawing, Curve) or tap its name, drag the tab strip up or down (or tap the active tab to open or fold it) to make the sheet taller or shorter, and tap the picture, Draw, Randomize or Reset to fold it down. The picture shrinks to the space the sheet leaves, without being cleared. Held sideways, the settings are a panel at the right.
- The **axis guide** in the canvas's top-left corner shows, as a CAD viewport does, where X (red, right), Y (green, up) and Z (blue, toward you) point in the current 3D view, with the View X / View Y angles under it. Click it to reset View X and View Y to 0 (the curve is redrawn). It is an overlay, not part of the drawing: it is not in videos, and it is in a saved image only when the **Axis guide in saved image** switch (3D view card, off by default) is on; the image then shows it in the top-left corner with the view the picture was drawn with.
- The **?** buttons in the Rings, Color, 3D view, Style, Drawing and Curve cards show short explanations (Drawing's lists the keyboard shortcuts: Enter draws, R randomizes, + − 0 zoom, Esc hides the preview; the Draw speed field has its own **?**). Some switches also have a one-line hint under them.
- **Animate** (a toggle in the button bar, next to Pause and Stop) draws it progressively; **Pause** / **Resume** / **Stop** control it, and the bar under
  them shows progress. **Save Video** records the animated draws since the last clear draw.
- **AI** opens a sheet with a ready-made prompt (with an optional theme such as "a deep-sea jellyfish"). Copy it into any chatbot, paste the JSON it answers with into the box, and **Draw this curve** draws it like Draw. Nothing is sent from the app: you copy and paste by hand.
- **Copy / Paste** use the clipboard as JSON (to keep curves in the browser, use the Gallery); **Copy share link** makes a URL that opens the page with the same parameters.
  The parameters of the last draw are restored automatically on the next visit.

## Live preview

While you change a value (typing, sliders, colours, shapes, switches) the curve is shown at once on a
layer over the canvas, without drawing it: your real drawing and any recording are untouched. The
preview is static, has no caption and uses at most 60,000 points (longer curves are sampled more
coarsely and marked "approximate"). **Draw**, **Esc** or the badge hide it; it is not
shown while an animation runs. The **Live preview** switch in the Drawing card turns it off.

## Gallery

**Gallery** opens a sheet with built-in presets and the curves you saved with the star on the canvas (up to 60, kept in this browser's local storage). Click a thumbnail to load and draw it;
hover a saved curve to rename it (✎) or delete it (×). **Export** saves your curves to a
`rosette-gallery.json` file and **Import** adds the curves of such a file (thumbnails are made again). Thumbnails are drawn offscreen at 192 px and stored as
small JPEGs: a saved curve keeps its thumbnail with its parameters, and the preset thumbnails are made
the first time the gallery is opened and cached afterwards.

## Parameters

| Field | Meaning |
|---|---|
| Rings (Add ring, up to 50) | Each ring has a **Radius** (0 or more), a **Shape** (circle, square, rectangle or ellipse), a **Ratio** (height / width, for ellipses and rectangles) and, from ring 2 on, a **Speed** relative to ring 1 (negative turns the other way). Remove deletes a ring; ring 1 always stays. **Turn off** / **Turn on** (in each ring's header) leaves a ring out of the curve without deleting it, so you can compare with and without it (at least one ring must stay on; the other rings keep their own speeds). |
| Tilt X / Tilt Y (per ring) | Degrees (-180 to 180). A ring turns in a flat plane; its tilt turns that plane in space (X first, then Y). 0 and 0 keep it flat on the screen. |
| Tilt follows path (rings 2 and up) | The ring's tilt turns with the ring before it, so the tilted plane precesses like a rolling coin instead of staying fixed. Needs a tilt; off by default. |
| Tilt speed (when Tilt follows path is on) | How fast the tilt turns, relative to ring 1, like a ring's Speed. Blank (auto) uses the speed of the ring before it; type the ring's own speed to make the tilt follow its spin. Negative turns the other way. |
| View X / View Y | Degrees. Turn the whole curve in space before it is seen from the front. Dragging on the canvas changes them; clicking the axis guide sets both to 0. |
| Perspective | 0 to 0.9. Makes near parts bigger and far parts smaller (0 = none, an orthographic view). |
| Depth cue | Fades and thins the far parts of the curve. It draws one stroke per segment, so it is slower on long curves. |
| Axis guide in saved image | Draws the axis guide in the top-left corner of the PNG that Save image makes (not in videos). A preference of this browser, off by default. |
| Fit to canvas | Scale the rings down so the curve fits; otherwise it is clipped and a warning is shown. |
| Step | Angle increment in radians per point. A warning appears when Step × fastest speed is over 0.5 (the picture becomes a sampling pattern). **Smooth** picks a value. |
| Turns | Full rotations of ring 1. **Auto** sets it to the number after which the curve closes. |
| Color: Mode | **Gradient** (laid over the curve at the chosen angle, in four types), **Along curve** (the color follows the curve from its first point to its last) or **Solid**. |
| Color stops | Click the gradient bar to add a stop (up to 8), drag a stop to move it, drag it away from the bar or press Delete to remove it. The selected stop's color can be any CSS color, typed or picked (square + hue slider). |
| Palettes, Reverse, Shuffle | Twelve ready-made palettes as small chips, a button to flip the color order and one for a random palette; all stay editable. |
| Width | Line thickness or dot diameter. |
| Use Dots | Draw separate dots instead of a connected line. |
| Caption | Write the parameters under the picture (saved with the image). |
| Animate | Animate the drawing (the toggle in the button bar). |
| Draw speed (points/frame) | Points drawn per animation frame when animating. |
| Live preview | Show changes on a layer over the canvas before drawing. |

The 3D settings are part of the saved, copied and shared parameters (`tiltX` and `tiltY` in each ring, `off: true` on a ring that is switched off, `follow: true` (and optionally `followSpeed`) on a ring whose tilt follows the path, plus `viewX`, `viewY`, `perspective` and `depthCue`). Parameters from before the 3D view have none of them and draw flat, as before.

## API (for other pages and software)

`api.html` has no interface: ask with the URL, read the answer from the page. It runs the same engine and the same checks as the app, in the visitor's browser, so a client needs a browser (or a tool that opens pages), not a server.

`api.html?verb=<verb>&p=<params>&size=800&bg=transparent` (or plain keys instead of `p`: `api.html?verb=<verb>&rings=210;110,circle,7&turns=5`)

| Parameter | Meaning |
|---|---|
| `verb` | `render` (default), `validate` or `analyze` |
| `p` | The params as JSON, URL-encoded: the same format the app copies, shares and saves (see Parameters). Older formats work. A share link's `#p=...` hash works too. Missing keys take defaults (in a ring only `r` is needed). |
| rings, turns, step, ... | Short form: any param can be a plain query key instead of JSON, and these win over the same key in `p`. Booleans are `true` / `false`. Keys that look like tracking (`utm_*`, `fbclid`, `gclid`) are ignored. `rings` is one text, `r,shape,speed,ratio,tiltX,tiltY` per ring separated by `;`, an empty or missing field takes its default (`rings=210;110,circle,7;40,,-19`). `stops` is `position:color;...`, a hex colour needs no `#` (`stops=0:ff3df0;1:4dffe1`). |
| `size` | `render` only: pixels per side, 16 to 2000 (default 800). The curve looks the same at every size; this is only the resolution. |
| `bg` | `render` only: `transparent`, or any CSS colour (URL-encode `#`). Default black, like the app's canvas. |

- **render** shows the PNG (right-click it to save; a transparent background stays transparent). Curves over 500,000 points are drawn from an evenly spread sample of that many.
- **validate** shows JSON: `ok`, `errors` (what stops the curve from being drawn), `warnings` (unknown keys, values that were not usable and were replaced) and `params` (the params as the app reads them, defaults filled in).
- **analyze** is `validate` plus `analysis`: point count, whether the curve is smooth and whether it closes (and after how many turns), size and position as % of the canvas, clipping, `coveragePct` (how much of the picture has ink), the brightest colour stop, and `hints` (plain-language problems found).

When the page has finished, `<body>` has `data-state="done"` and `data-ok="true"` or `"false"`, and `window.rosetteResult` holds the answer (`image` is the PNG data URL). Scripts on the page can call `window.rosetteApi.run(verb, params, { size, bg })`; a page that embeds `api.html` in an iframe can post `{ verb, p, size, bg }` to it and gets the answer back as a message. The API is explained in the **API** tab of the info popup (the **i** button beside the title, which also has **About** and **Help** tabs). Chatbots cannot use it (they cannot run the page's JavaScript), so the AI prompt does not mention it.

## Cool Params

Paste with the **Paste** button (this is the older three-ring format, which is still understood; newer parameters have a `rings` list):

```
{"version":1,"r1":230,"r2":115,"r3":25,"shape1":"circle","shape2":"circle","shape3":"circle","ratio":0.5,"fit":true,"s1":7.01,"s2":3.03,"step":0.005,"turns":200,"stops":[[0,"#ff3df0"],[0.5,"#ffe14d"],[1,"#ff4d4d"]],"colorMode":"curve","colorAngle":45,"dotSize":2,"putDots":true,"doAnimate":true,"pointsPerFrame":20}
```

## Files

- `index.html`, `style.css` – page and styling (hand-written CSS, no framework)
- `js/spin.js` – Spin: the curve turning by itself
- `js/curve.js` – the maths of the curve (points of the rings, their 3D tilt, view and perspective)
- `js/normalize.js` – the params schema and rules without the page: reading params of any age, checking them (shared by the app and the API)
- `js/params.js` – the form: reading and writing fields, validation, copy / paste / share link, Auto turns
- `api.html`, `js/api.js` – the API page: render, validate and analyze by URL
- `js/ui.js` – buttons, messages, progress bar, keyboard handling
- `js/preview.js` – the live preview layer
- `js/gallery.js` – the gallery sheet: presets, saved curves and their cached thumbnails
- `js/controls.js` – sliders, shape and mode buttons and the export menu (mirror the plain inputs)
- `js/colors.js` – the Color card: gradient bar with draggable color stops
- `js/video.js` – video recording session
- `js/canvas.js` – canvas size, caption strip, saving the image
- `js/render.js` – `draw()`, chunked drawing, Pause / Stop
- `js/random.js` – Randomize, Reset, and the history of drawn pictures
- `js/zoom.js` – zoom and pan of the picture (a redraw at a larger scale)
- `js/orbit.js` – turning the 3D view by dragging (mouse or two fingers) and resetting it
- `js/gizmo.js` – the axis guide on the canvas (and its drawing in the saved image)
- `js/history.js` – the History sheet (thumbnails made as they scroll into view)
- `js/ai.js` – the AI sheet (the prompt for a chatbot, and drawing its answer)
- `main.js` – start-up
  (plain scripts sharing one global scope, loaded in this order by `index.html`, so the page still works from `file://`)
- `lib/CanvasRecorder.js` – video recording
- `THIRD_PARTY.md` – licences of bundled code

## Installing / offline (PWA)

On a secure origin (the live site, or `localhost`) the page can be installed from the browser and then works offline.
`sw.js` caches the app files; **on every release bump `CACHE_VERSION` in `sw.js`** (next to the version in `index.html`)
and add any new file to its `FILES` list. Open copies then show a "new version available" bar with a Reload button.
