"use strict";

// The canvas: its size, the caption strip below the drawing, clearing and saving the image.

// The canvas is a square drawing area plus a strip below it for the parameter captions,
// so the captions are part of saved images and videos and the curve never covers them.
// a draw on a clear canvas starts the strip with one caption; each draw with "Keep previous drawing" makes the canvas taller
// by the height of its own caption.
const CAPTION_FONT = 12, CAPTION_LINE_H = CAPTION_FONT * 1.3, CAPTION_PAD = 6, CAPTION_MARGIN = 8;
const CAPTION_BASE = Math.ceil(2 * CAPTION_PAD + CAPTION_LINE_H); // one-line strip
let captionH = CAPTION_BASE; // current height of the caption strip
let captionMin = CAPTION_BASE; // height of an empty one-caption strip: 0 when captions are off
const wrapEl = document.getElementById("canvasWrap");
wrapEl.style.setProperty("--caption-base", CAPTION_BASE + "px");
wrapEl.style.setProperty("--caption-h", captionH + "px");

const canvas = document.getElementById("myCanvas");
const ctx = canvas.getContext("2d");

// Drawing size in CSS pixels. The canvas buffer is scaled by devicePixelRatio so it is sharp on HiDPI screens.
let cw, ch, plotH; // plotH = height of the square drawing area (= cw); the caption strip is below it
sizeCanvas();

// Setting the buffer size clears the canvas and resets the context state.
function sizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    cw = Math.floor(canvas.clientWidth);
    ch = Math.floor(canvas.clientHeight);
    plotH = cw;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const side = Math.round(plotH * dpr);
    if (recCanvas.width !== side || recCanvas.height !== side) {
        recCanvas.width = side;
        recCanvas.height = side;
    }
    // Curves are clipped to the square drawing area; the caption strip is only
    // touched through onFullCanvas().
    ctx.save();
    clipToPlot();
}

function clipToPlot() {
    ctx.beginPath();
    ctx.rect(0, 0, cw, plotH);
    ctx.clip();
}

// Runs fn with the clip removed, so it can paint the caption strip.
function onFullCanvas(fn) {
    ctx.restore();
    ctx.save();
    try { fn(); } finally {
        ctx.restore();
        ctx.save();
        clipToPlot();
    }
}

// When the layout changes the canvas size, resize the buffer (which clears it) and draw the layers again.
let resizeTimer;
new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (Math.floor(canvas.clientWidth) === cw && Math.floor(canvas.clientHeight) === ch)
            return;
        stopAnimation();
        resetView();
        resetVideo(); // the frame size of the video would change
        setCaptionHeight(captionMin);
        sizeCanvas();
        cleanup();
        redrawAll(); // every layer again, at the new size (nothing happens when there are none)
    }, 250);
}).observe(canvas);

function cleanup() {
    onFullCanvas(() => {
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, cw, ch);
    });
}

// The canvas as a PNG blob, with the axis guide in its top-left corner when the switch is on
// (gizmo.js; it shows the view the picture was drawn with). The canvas itself is not touched.
function toBlobWithGuide(done) {
    if (!gizmoImageSwitch.checked || !lastCurve)
        return canvas.toBlob(done, "image/png");
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const g = copy.getContext("2d");
    g.drawImage(canvas, 0, 0);
    const k = canvas.width / cw; // device pixels per canvas pixel
    g.scale(k, k);
    paintGizmo(g, 8, 8, +lastCurve.viewX || 0, +lastCurve.viewY || 0);
    copy.toBlob(done, "image/png");
}

function saveImage() {
    if (imageBtn.disabled)
        return;
    toBlobWithGuide(blob => {
        if (!blob) {
            showMessage("Could not create the image.", "danger");
            return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "spirograph.png";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
}

// Builds the parameter caption text for a curve.
function captionFor(p) {
    const mode = p.putDots ? `dots ${p.dotSize}px` : `lines ${p.dotSize}px`;
    const shapes = p.rings.map(ring => ring.shape === "circle" ? "" :
        `, shape${ring.n}=${ring.shape}` + (ring.shape === "ellipse" || ring.shape === "rectangle" ? ` ${ring.ratio}` : "")).join("");
    const colors = p.stops.map(s => s[1]).join(", ");
    const colorText = p.colorMode === "solid" ? `Color: ${p.stops[0][1]}`
        : p.colorMode === "curve" ? `Colors along the curve: ${colors}`
        : `Colors (${p.gradType || "linear"} gradient, ${p.colorAngle}\u00b0): ${colors}`;
    const radii = p.rings.map(ring => `R${ring.n}=${ring.r}`).join(", ");
    const speeds = p.rings.filter(ring => ring.n > 1).map(ring => `S${ring.n}=${ring.speed}`).join(", ");
    const tilts = p.rings.map(ring => ring.tiltX || ring.tiltY ? `, tilt${ring.n}=${ring.tiltX || 0}/${ring.tiltY || 0}` : "").join("");
    const view = p.viewX || p.viewY ? `, view=${p.viewX || 0}/${p.viewY || 0}` : "";
    const look = (p.perspective ? `, perspective=${p.perspective}` : "") + (p.depthCue ? ", depth cue" : "");
    return `${radii}${shapes}${speeds ? ", " + speeds : ""}${tilts}${view}${look}, P=${p.step}, T=${p.turns}, ${mode}, ${colorText}`;
}

// Splits text into lines that fit the canvas width, breaking on spaces.
function wrapCaption(text) {
    ctx.font = `${CAPTION_FONT}px sans-serif`;
    const lines = [];
    let line = "";
    for (const word of text.split(" ")) {
        const test = line ? line + " " + word : word;
        if (line && ctx.measureText(test).width > cw - 2 * CAPTION_MARGIN) {
            lines.push(line);
            line = word;
        } else
            line = test;
    }
    lines.push(line);
    return lines;
}

function setCaptionBase(h) {
    captionMin = h;
    wrapEl.style.setProperty("--caption-base", h + "px");
}

function setCaptionHeight(h) {
    captionH = h;
    wrapEl.style.setProperty("--caption-h", h + "px");
}

// Adds a caption to the strip below the drawing. With `replace` (a draw on a clear canvas) the strip
// is cleared and holds only this caption; otherwise (Keep previous drawing) the canvas is made
// taller and the caption is added below the existing ones, keeping the pixels.
// Resizing the buffer clears it, so the old pixels are copied back.
// With text === null (captions off) a clear draw leaves no strip at all and a kept one adds nothing.
function addCaption(text, replace) {
    if (text === null) {
        if (replace) {
            setCaptionBase(0);
            setCaptionHeight(0);
            sizeCanvas();
            cleanup();
        }
        return;
    }
    if (replace)
        setCaptionBase(CAPTION_BASE);
    const lines = wrapCaption(text);
    const h = Math.ceil(2 * CAPTION_PAD + lines.length * CAPTION_LINE_H);

    let old = null, top = plotH;
    if (replace) {
        setCaptionHeight(h);
    } else {
        old = document.createElement("canvas");
        old.width = canvas.width;
        old.height = canvas.height;
        old.getContext("2d").drawImage(canvas, 0, 0);
        top = plotH + captionH;
        setCaptionHeight(captionH + h);
    }

    sizeCanvas();
    if (replace)
        cleanup();

    onFullCanvas(() => {
        if (old) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(old, 0, 0);
            ctx.restore();
        }
        ctx.fillStyle = "black";
        ctx.fillRect(0, top, cw, ch - top);
        ctx.fillStyle = "gray";
        ctx.font = `${CAPTION_FONT}px sans-serif`;
        ctx.textBaseline = "top";
        lines.forEach((l, k) => ctx.fillText(l, CAPTION_MARGIN, top + CAPTION_PAD + k * CAPTION_LINE_H));
    });
}
