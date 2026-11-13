# Spirograph

A browser-based Spirograph. Three circles are chained together, each one's centre at the end of the
previous one's radius, and the tip of the last one traces a curve. Draw it instantly or animate it,
save the result as a PNG image or a WebM video, and share the parameters with others.

No build step and no server: open `index.html` in a recent Chromium-based browser or Firefox.
(Saving video needs `MediaRecorder` and `canvas.captureStream`.)

## Using it

- **Draw New** clears the canvas and draws; **Draw Over** draws on top of what is there and adds
  another caption line (the canvas grows to fit it). Press Enter to draw.
- **Randomize** (in the top bar beside Draw Over, or press R) draws a random closed curve with random colors (most of them dense, like the newer gallery presets: thin connected lines, many turns); every Draw New (and Randomize) is remembered. **History** (top bar) lists them all (up to 1000, for the current session) as thumbnails: click one to draw it again, or press ☆ to save it to your gallery.
- Every drawing gets a caption with its parameters, so saved images and videos can be reproduced. The **Caption** switch in the Style card turns it off.
- On narrow screens the drawing buttons move to a bar at the bottom; Pause and Stop are there too (disabled until an animation runs).
- **Zoom** (the + / − buttons on the canvas, the mouse wheel, or the + − 0 keys) redraws the curve larger, so it stays sharp; Shift- or right-drag to pan, pinch with two fingers on a touch screen, and the round button (e.g. 4.9×) or 0 returns to the whole picture. Zooming stops a running animation and shows the zoom in the caption; Save image saves what you see. A new curve (Randomize, History, Gallery) starts unzoomed. The zoom is not part of the saved parameters.
- **Turning the 3D view:** drag on the canvas to orbit (the curve shows as a fast preview while you drag; when you let go it is drawn properly, static, replacing the current History entry). On a touch screen move two fingers together to orbit, and pinch to zoom. Shift-drag or right-drag pans with a mouse (also when not zoomed; the 1× button then brings the picture back to the centre); when zoomed, one finger pans on touch. Click the axis guide to go back to the front view.
- The **axis guide** in the canvas's top-left corner shows where X (red), Y (green) and Z (blue) point in the current 3D view, with the View X / View Y angles under it. Click it to reset View X and View Y to 0 (the curve is redrawn). It is only an overlay: it is not in saved images or videos.
- The **?** buttons in the Rings and Curve cards show short explanations.
- **Animate** draws it progressively; **Pause** / **Resume** / **Stop** control it, and the bar under
  them shows progress. **Save Video** records the animated draws since the last Draw New.
- **AI** opens a sheet with a ready-made prompt (with an optional theme such as "a deep-sea jellyfish"). Copy it into any chatbot, paste the JSON it answers with into the box, and **Draw this curve** draws it like a Draw New. Nothing is sent from the app: you copy and paste by hand.
- **Copy / Paste** use the clipboard as JSON (to keep curves in the browser, use the Gallery); **Copy share link** makes a URL that opens the page with the same parameters.
  The parameters of the last draw are restored automatically on the next visit.

## Live preview

While you change a value (typing, sliders, colours, shapes, switches) the curve is shown at once on a
layer over the canvas, without drawing it: your real drawing and any recording are untouched. The
preview is static, has no caption and uses at most 60,000 points (longer curves are sampled more
coarsely and marked "approximate"). **Draw New / Draw Over**, **Esc** or the badge hide it; it is not
shown while an animation runs. The **Live preview** switch in the Drawing card turns it off.

## Gallery

**Gallery** opens a sheet with built-in presets and the curves you saved with the star on the canvas (up to 60, kept in this browser's local storage). Click a thumbnail to load and draw it;
hover a saved curve to rename it (✎) or delete it (×). **Export** saves your curves to a
`spirograph-gallery.json` file and **Import** adds the curves of such a file (thumbnails are made again). Thumbnails are drawn offscreen at 192 px and stored as
small JPEGs: a saved curve keeps its thumbnail with its parameters, and the preset thumbnails are made
the first time the gallery is opened and cached afterwards.

## Parameters

| Field | Meaning |
|---|---|
| 3D: Tilt X / Tilt Y (per ring), View X / View Y | Degrees. A ring turns in a plane; its tilt turns that plane in space, and the view turns the whole curve before it is drawn from the front. All 0 = the flat curve. |
| Perspective, Depth cue | Perspective (0 to 0.9) makes near parts bigger and far parts smaller; Depth cue also fades and thins the far parts (one stroke per segment, so slower on long curves). |
| Radius1-3 | Radius of each circle (0 or more). |
| Fit to canvas | Scale the radii down so the curve fits; otherwise it is clipped and a warning is shown. |
| Shape1-3 | Path of each ring: circle, square or ellipse. |
| Ellipse ratio | Height / width of ellipse rings. |
| Speed2, Speed3 | Rotation speed of circles 2 and 3 relative to circle 1. |
| Step | Angle increment in radians per point. A warning appears when Step × fastest speed is over 0.5 (the picture becomes a sampling pattern). |
| Turns | Full rotations of circle 1. **Auto** sets it to the number after which the curve closes. |
| Color: Mode | **Gradient** (laid over the canvas at the chosen angle), **Along curve** (the color follows the curve from its first point to its last) or **Solid**. |
| Color stops | Click the gradient bar to add a stop (up to 8), drag a stop to move it, drag it away from the bar or press Delete to remove it. The selected stop's color can be any CSS color, typed or picked (square + hue slider). |
| Palettes, Reverse, Shuffle | Twelve ready-made palettes as small chips, a button to flip the color order and one for a random palette; all stay editable. |
| Width | Line thickness or dot diameter. |
| Use Dots | Draw separate dots instead of a connected line. |
| Caption | Write the parameters under the picture (saved with the image). |
| Animate | Animate the drawing. |
| Draw speed (points/frame) | Points drawn per animation frame when animating. |

## Cool Params

Paste with the **Paste** button:

```
{"version":1,"r1":230,"r2":115,"r3":25,"shape1":"circle","shape2":"circle","shape3":"circle","ratio":0.5,"fit":true,"s1":7.01,"s2":3.03,"step":0.005,"turns":200,"stops":[[0,"#ff3df0"],[0.5,"#ffe14d"],[1,"#ff4d4d"]],"colorMode":"curve","colorAngle":45,"dotSize":2,"putDots":true,"doAnimate":true,"pointsPerFrame":20}
```

## Files

- `index.html`, `style.css` – page and styling (hand-written CSS, no framework)
- `js/curve.js` – the maths of the curve (points of the rings)
- `js/params.js` – form fields, validation, copy / paste / share link, Auto turns
- `js/ui.js` – buttons, messages, progress bar, keyboard handling
- `js/preview.js` – the live preview layer
- `js/gallery.js` – the gallery sheet: presets, saved curves and their cached thumbnails
- `js/controls.js` – sliders, shape and mode buttons and the export menu (mirror the plain inputs)
- `js/colors.js` – the Color card: gradient bar with draggable color stops
- `js/video.js` – video recording session
- `js/canvas.js` – canvas size, caption strip, saving the image
- `js/render.js` – `draw()`, chunked drawing, Pause / Stop
- `js/random.js` – Randomize, and the history of drawn pictures
- `js/zoom.js` – zoom and pan of the picture (a redraw at a larger scale)
- `js/history.js` – the History sheet (thumbnails made as they scroll into view)
- `js/ai.js` – the AI sheet (the prompt for a chatbot, and drawing its answer)
- `main.js` – start-up
  (plain scripts sharing one global scope, loaded in this order by `index.html`, so the page still works from `file://`)
- `lib/CanvasRecorder.js` – video recording
- `PROBLEMS.md` – review notes and what was fixed
- `THIRD_PARTY.md` – licences of bundled code
