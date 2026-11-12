# Spirograph

A browser-based Spirograph. Three circles are chained together, each one's centre at the end of the
previous one's radius, and the tip of the last one traces a curve. Draw it instantly or animate it,
save the result as a PNG image or a WebM video, and share the parameters with others.

No build step and no server: open `index.html` in a recent Chromium-based browser or Firefox.
(Saving video needs `MediaRecorder` and `canvas.captureStream`.)

## Using it

- **Draw New** clears the canvas and draws; **Draw Over** draws on top of what is there and adds
  another caption line (the canvas grows to fit it). Press Enter to draw.
- Every drawing gets a caption with its parameters, so saved images and videos can be reproduced.
- **Animate** draws it progressively; **Pause** / **Resume** / **Stop** control it, and the bar under
  them shows progress. **Save Video** records the animated draws since the last Draw New.
- **Save / Load** keep the parameters in the browser's local storage; **Copy / Paste** use the
  clipboard as JSON; **Copy share link** makes a URL that opens the page with the same parameters.
  The parameters of the last draw are restored automatically on the next visit.

## Gallery

**Gallery** opens a sheet with built-in presets and the curves you saved with **Save current to
gallery** (up to 60, kept in this browser's local storage). Click a thumbnail to load and draw it;
hover a saved curve to rename it (✎) or delete it (×). **Export** saves your curves to a
`spirograph-gallery.json` file and **Import** adds the curves of such a file (thumbnails are made again). Thumbnails are drawn offscreen at 192 px and stored as
small JPEGs: a saved curve keeps its thumbnail with its parameters, and the preset thumbnails are made
the first time the gallery is opened and cached afterwards.

## Parameters

| Field | Meaning |
|---|---|
| Radius1-3 | Radius of each circle (0 or more). |
| Fit to canvas | Scale the radii down so the curve fits; otherwise it is clipped and a warning is shown. |
| Shape1-3 | Path of each ring: circle, square or ellipse. |
| Ellipse ratio | Height / width of ellipse rings. |
| Speed2, Speed3 | Rotation speed of circles 2 and 3 relative to circle 1. |
| Step | Angle increment in radians per point. A warning appears when Step × fastest speed is over 0.5 (the picture becomes a sampling pattern). |
| Turns | Full rotations of circle 1. **Auto** sets it to the number after which the curve closes. |
| Color1-3 | Gradient colours (any CSS colour) across the canvas diagonal. |
| Line/Dot Width | Line thickness or dot diameter. |
| Use Dots | Draw separate dots instead of a connected line. |
| Animate | Animate the drawing. |
| Speed (points/frame) | Points drawn per animation frame when animating. |

## Cool Params

Paste with the **Paste** button:

```
{"version":1,"r1":230,"r2":115,"r3":25,"shape1":"circle","shape2":"circle","shape3":"circle","ratio":0.5,"fit":true,"s1":7.01,"s2":3.03,"step":0.005,"turns":200,"color1":"magenta","color2":"yellow","color3":"red","dotSize":2,"putDots":true,"doAnimate":true,"pointsPerFrame":20}
```

## Files

- `index.html`, `style.css` – page and styling (hand-written CSS, no framework)
- `js/curve.js` – the maths of the curve (points of the rings)
- `js/params.js` – form fields, validation, save / load / copy / paste / share link, Auto turns
- `js/ui.js` – buttons, messages, progress bar, keyboard handling
- `js/gallery.js` – the gallery sheet: presets, saved curves and their cached thumbnails
- `js/controls.js` – sliders, colour pickers, shape buttons and the export menu (mirror the plain inputs)
- `js/video.js` – video recording session
- `js/canvas.js` – canvas size, caption strip, saving the image
- `js/render.js` – `draw()`, chunked drawing, Pause / Stop
- `main.js` – start-up
  (plain scripts sharing one global scope, loaded in this order by `index.html`, so the page still works from `file://`)
- `lib/CanvasRecorder.js` – video recording
- `PROBLEMS.md` – review notes and what was fixed
- `THIRD_PARTY.md` – licences of bundled code
