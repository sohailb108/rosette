"use strict";

const MAX_POINTS = 5000000; // cap on points per drawing
const TWO_PI = 2 * Math.PI;
const PARAMS_VERSION = 1; // version of the saved / copied / shared params format
const LAST_PARAMS_KEY = "LastParams"; // the params of the last successful draw
const MAX_SMOOTH_ANGLE = 0.5; // largest angle between samples that still follows the curve

// Every form field: params key, element id, type, label (for messages) and numeric limits.
// Type "color" is a CSS colour string; type "choice" is one of `options`.
// Numbers need `min` (>=) or `gt` (>).
const SHAPES = ["circle", "square", "ellipse"];
const FIELDS = [
    { key: "r1", id: "txtRadius1", type: "num", label: "Radius1", min: 0 },
    { key: "r2", id: "txtRadius2", type: "num", label: "Radius2", min: 0 },
    { key: "r3", id: "txtRadius3", type: "num", label: "Radius3", min: 0 },
    { key: "shape1", id: "selShape1", type: "choice", options: SHAPES },
    { key: "shape2", id: "selShape2", type: "choice", options: SHAPES },
    { key: "shape3", id: "selShape3", type: "choice", options: SHAPES },
    { key: "ratio", id: "txtRatio", type: "num", label: "Ellipse ratio", gt: 0 },
    { key: "fit", id: "chkFit", type: "bool" },
    { key: "s1", id: "txtSpeed2", type: "num", label: "Speed2" },
    { key: "s2", id: "txtSpeed3", type: "num", label: "Speed3" },
    { key: "step", id: "txtStep", type: "num", label: "Step", gt: 0 },
    { key: "turns", id: "txtTurns", type: "num", label: "Turns", gt: 0 },
    { key: "color1", id: "txtColor1", type: "color", label: "Color1" },
    { key: "color2", id: "txtColor2", type: "color", label: "Color2" },
    { key: "color3", id: "txtColor3", type: "color", label: "Color3" },
    { key: "dotSize", id: "txtDotSize", type: "num", label: "Line/Dot Width", gt: 0 },
    { key: "putDots", id: "chkDots", type: "bool" },
    { key: "doAnimate", id: "chkAnimate", type: "bool" },
    { key: "pointsPerFrame", id: "txtPointsPerFrame", type: "num", label: "Speed (points/frame)", gt: 0 },
];

const videoBtn = document.getElementById("saveVideo");
const imageBtn = document.getElementById("saveImage");
const pauseBtn = document.getElementById("pauseBtn");
const stopBtn = document.getElementById("stopBtn");
const progressEl = document.getElementById("progress");
const progressBar = document.getElementById("progressBar");

// The canvas is a square drawing area plus a strip below it for the parameter captions,
// so the captions are part of saved images and videos and the curve never covers them.
// "Draw New" starts the strip with one caption; each "Draw Over" makes the canvas taller
// by the height of its own caption.
const CAPTION_FONT = 12, CAPTION_LINE_H = CAPTION_FONT * 1.3, CAPTION_PAD = 6, CAPTION_MARGIN = 8;
const CAPTION_BASE = Math.ceil(2 * CAPTION_PAD + CAPTION_LINE_H); // one-line strip
let captionH = CAPTION_BASE; // current height of the caption strip
const wrapEl = document.getElementById("canvasWrap");
wrapEl.style.setProperty("--caption-base", CAPTION_BASE + "px");
wrapEl.style.setProperty("--caption-h", captionH + "px");

const canvas = document.getElementById("myCanvas");
const ctx = canvas.getContext("2d");

// Videos are recorded from a hidden canvas that always holds just the square drawing
// area (no caption strip). Its size never changes during a session, even though the
// visible canvas grows with each "Draw Over", so one video can span several draws.
const recCanvas = document.createElement("canvas");
const recCtx = recCanvas.getContext("2d");

let didClear = true;
let videoRecording = false; // the recorder is running (not paused / not started)
let currentAnimation = null; // { raf } while an animation (or its recording tail) is active

// Buttons are wired by their data-action attribute (no inline handlers in the HTML).
const ACTIONS = {
    drawNew: () => draw(true),
    drawOver: () => draw(false),
    togglePause, stopAnimation, saveImage, saveVideo, autoTurns,
    saveParams, loadParams, toClipboard, fromClipboard, shareLink,
};
document.addEventListener("click", function (event) {
    const btn = event.target.closest("[data-action]");
    if (btn && !btn.disabled)
        ACTIONS[btn.dataset.action]();
});

// Enter draws, except when focus is on something that handles Enter itself.
document.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" || event.repeat)
        return;
    if (event.target.closest("button, a, select, textarea, input[type=checkbox]"))
        return;
    event.preventDefault();
    draw(didClear);
});

// Clear the "invalid" highlight as soon as the user edits a field.
document.addEventListener("input", function (event) {
    event.target.classList.remove("is-invalid");
});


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

// When the layout changes the canvas size, resize the buffer (which clears it) and say so.
let resizeTimer;
new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (Math.floor(canvas.clientWidth) === cw && Math.floor(canvas.clientHeight) === ch)
            return;
        stopAnimation();
        resetVideo(); // the frame size of the video would change
        setCaptionHeight(CAPTION_BASE);
        sizeCanvas();
        cleanup();
        showMessage("The canvas was resized and cleared. Press Draw New to redraw.", "warning");
    }, 250);
}).observe(canvas);

const recorder = new CanvasRecorder(recCanvas);
if (recorder.isSupported()) {
    // Save Video is only enabled while the recorder is paused and has delivered its data.
    recorder.onflush = () => { videoBtn.disabled = videoRecording || !recorder.hasData(); };
} else {
    videoBtn.hidden = true;
}

restoreParams();
draw(true);

//-----------------------------------------------------------------------------

// Cancels a running (or paused) animation; what has been drawn so far stays on the canvas.
function stopAnimation() {
    if (!currentAnimation)
        return;
    cancelAnimationFrame(currentAnimation.raf);
    currentAnimation = null;

    pauseVideo();
    imageBtn.disabled = false;
    updateAnimationControls();
}

// Pause / Resume button. Pausing also pauses the video, and the image can be saved meanwhile.
function togglePause() {
    const a = currentAnimation;
    if (!a || a.finished)
        return;
    if (a.paused) {
        a.paused = false;
        beginVideo();
        imageBtn.disabled = true;
        videoBtn.disabled = true;
        a.raf = requestAnimationFrame(a.frame);
    } else {
        a.paused = true;
        cancelAnimationFrame(a.raf);
        pauseVideo();
        imageBtn.disabled = false;
    }
    updateAnimationControls();
}

function updateAnimationControls() {
    const a = currentAnimation;
    pauseBtn.disabled = !a || a.finished;
    pauseBtn.textContent = a && a.paused ? "Resume" : "Pause";
    stopBtn.disabled = !a;
}

function setProgress(fraction) {
    const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    progressBar.style.width = pct + "%";
    progressEl.setAttribute("aria-valuenow", pct);
}

// Video session: started by the first animated draw after "Draw New", paused when an
// animation ends or is interrupted, and resumed by the next animated "Draw Over".
function beginVideo() {
    if (!recorder.isSupported())
        return;
    if (recorder.isActive())
        recorder.resume();
    else if (!recorder.start())
        return;
    videoRecording = true;
    captureFrame();
}

function pauseVideo() {
    if (!videoRecording)
        return;
    videoRecording = false;
    recorder.pause();
}

// Throws the video away (new canvas, or a canvas of a different size).
function resetVideo() {
    videoRecording = false;
    recorder.reset();
    videoBtn.disabled = true;
}

function captureFrame() {
    if (videoRecording)
        recCtx.drawImage(canvas, 0, 0, recCanvas.width, recCanvas.height, 0, 0, recCanvas.width, recCanvas.height);
}

function cleanup() {
    onFullCanvas(() => {
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, cw, ch);
    });
}

// Checks the form without changing any state. Highlights bad fields and returns a list of messages.
function validateInputs() {
    const errors = [];
    const el = id => document.getElementById(id);
    el("message").classList.add("d-none");
    document.querySelectorAll(".is-invalid").forEach(e => e.classList.remove("is-invalid"));

    const bad = (id, msg) => { el(id).classList.add("is-invalid"); errors.push({ id, msg }); };

    for (const f of FIELDS) {
        const raw = el(f.id).value;
        if (f.type === "num") {
            const v = +raw;
            if (raw.trim() === "" || !Number.isFinite(v))
                bad(f.id, `${f.label} must be a number`);
            else if (f.min !== undefined && v < f.min)
                bad(f.id, `${f.label} must be ${f.min} or more`);
            else if (f.gt !== undefined && v <= f.gt)
                bad(f.id, `${f.label} must be greater than ${f.gt}`);
        } else if (f.type === "color" && !CSS.supports("color", raw.trim())) {
            bad(f.id, `"${raw.trim()}" is not a valid colour`);
        }
    }

    if (!errors.length && pointCount(readInputs()) > MAX_POINTS)
        bad("txtTurns", `Turns / Step would draw more than ${MAX_POINTS.toLocaleString()} points; reduce Turns or increase Step`);

    return errors;
}

function draw(doClear) {
    const errors = validateInputs();
    if (errors.length) {
        document.getElementById(errors[0].id).focus();
        showMessage(errors.map(e => e.msg).join(". ") + ".", "danger");
        return;
    }

    // Bring the canvas into view only if it is (partly) off-screen.
    const r = canvas.getBoundingClientRect();
    if (r.top < 0)
        window.scrollTo(0, 0);

    // `curve` is a snapshot of everything the drawing needs, so editing the form
    // (or saving params) while an animation runs can't change it half way.
    const curve = { ...readInputs(), scale: 1 };
    curve.rings = ringsOf(curve);

    const notes = []; // shown together after the checks below

    // Scale the radii down if they don't fit, or warn that the drawing will be clipped.
    const total = curve.rings.reduce((sum, ring) => sum + ringExtent(ring, curve.ratio), 0);
    const maxTotal = Math.min(cw, plotH) / 2 - curve.dotSize;
    if (total > maxTotal) {
        if (curve.fit)
            curve.scale = maxTotal / total;
        else
            notes.push(`The combined size of the three circles (${Math.round(total)}) is larger than the canvas allows (${Math.floor(maxTotal)}), so the drawing will be clipped. Enable "Fit to canvas" to scale it down.`);
    }

    // Sampling check: if a ring turns far more than ~0.5 rad between two samples, the
    // points no longer follow the curve and the picture is a moiré (aliasing) pattern.
    const fastest = Math.max(1, Math.abs(curve.s1), Math.abs(curve.s2));
    if (curve.step * fastest > MAX_SMOOTH_ANGLE)
        notes.push(`Step \u00d7 fastest speed is ${+(curve.step * fastest).toPrecision(3)} rad per point (over ${MAX_SMOOTH_ANGLE}), so this will look like a sampling pattern rather than a smooth curve. For a smooth curve use Step \u2264 ${+(MAX_SMOOTH_ANGLE / fastest).toPrecision(2)}.`);

    const gradient = ctx.createLinearGradient(0, 0, cw, plotH);
    gradient.addColorStop(0, curve.color1);
    gradient.addColorStop(0.5, curve.color2);
    gradient.addColorStop(1, curve.color3);

    // Only after validation: cancel any running animation, then optionally clear.
    stopAnimation();
    if (doClear)
        resetVideo();
    didClear = doClear;
    addCaption(captionFor(curve), doClear);

    ctx.strokeStyle = gradient;
    ctx.fillStyle = gradient;
    ctx.lineWidth = curve.dotSize;
    if (notes.length)
        showMessage(notes.join(" "), "warning");

    try { localStorage.setItem(LAST_PARAMS_KEY, JSON.stringify(getParams())); } catch (e) { /* storage unavailable */ }

    imageBtn.disabled = true; // the canvas is incomplete until the drawing finishes
    if (curve.doAnimate)
        videoBtn.disabled = true;
    drawCurve(curve);
}

// Number of steps in a drawing. Both modes draw points i = 0..pointCount (inclusive).
function pointCount(p) {
    return Math.ceil(p.turns * TWO_PI / p.step);
}

// The rings of a curve: ring k has radius r, rotates at `speed` times the base angle
// and has the given shape. Ring 1 is the base ring (speed 1).
function ringsOf(p) {
    return [
        { r: p.r1, speed: 1, shape: p.shape1 },
        { r: p.r2, speed: p.s1, shape: p.shape2 },
        { r: p.r3, speed: p.s2, shape: p.shape3 },
    ];
}

// Point on a unit shape at angle a (a is a continuous parameter, so the point moves
// smoothly and at a uniform rate in a).
function shapePoint(shape, a, ratio) {
    const cos = Math.cos(a), sin = Math.sin(a);
    if (shape === "square") {
        const m = Math.max(Math.abs(cos), Math.abs(sin)); // 1 / the square's scale at this angle
        return { x: cos / m, y: sin / m };
    }
    if (shape === "ellipse")
        return { x: cos, y: ratio * sin };
    return { x: cos, y: sin };
}

// How far a ring reaches from its centre along either axis.
function ringExtent(ring, ratio) {
    return ring.r * (ring.shape === "ellipse" ? Math.max(1, ratio) : 1);
}

function pointAt(p, i) {
    const a = i * p.step;
    let x = 0, y = 0;
    for (const ring of p.rings) {
        const s = shapePoint(ring.shape, a * ring.speed, p.ratio);
        x += ring.r * s.x;
        y += ring.r * s.y;
    }
    return { x: p.scale * x + cw / 2, y: p.scale * y + plotH / 2 };
}

// Draws one dot, centred on (x, y), with diameter `size`.
function plot(x, y, size) {
    ctx.beginPath();
    ctx.arc(x, y, size / 2, 0, TWO_PI);
    ctx.fill();
}

// Draws the curve in chunks over several animation frames, so the page stays responsive.
// Animated: `pointsPerFrame` points per frame (fractions accumulate), recorded to the video.
// Static: as many points as fit in ~12 ms per frame, not recorded.
function drawCurve(p) {
    const n = pointCount(p);
    const animate = p.doAnimate;
    let i = 0;
    let budget = 0;
    let last = pointAt(p, 0);

    if (animate)
        beginVideo();

    const animation = { raf: 0, paused: false, finished: false, frame: null };
    currentAnimation = animation;
    let tailStart = null;
    setProgress(0);
    updateAnimationControls();

    const frame = (now) => {
        if (i > n) {
            // Keep capturing for a second so the last frames are in the video.
            captureFrame();
            if (tailStart === null)
                tailStart = now;
            if (animate && now - tailStart < 1000) {
                animation.raf = requestAnimationFrame(frame);
                return;
            }
            currentAnimation = null;
            pauseVideo();
            updateAnimationControls();
            return;
        }

        if (!p.putDots) {
            ctx.beginPath();
            ctx.moveTo(last.x, last.y);
        }
        if (animate) {
            budget += p.pointsPerFrame;
            let count = Math.floor(budget);
            budget -= count;
            for (; count > 0 && i <= n; count--, i++)
                last = addPoint(p, i);
        } else {
            const t0 = performance.now();
            while (i <= n && (i & 255 || performance.now() - t0 < 12)) {
                last = addPoint(p, i);
                i++;
            }
        }
        if (!p.putDots)
            ctx.stroke();

        captureFrame();
        setProgress(i / (n + 1));
        if (i > n) {
            imageBtn.disabled = false;
            animation.finished = true; // only the video tail is left, so Pause no longer applies
            updateAnimationControls();
        }
        animation.raf = requestAnimationFrame(frame);
    };
    animation.frame = frame;
    animation.raf = requestAnimationFrame(frame);
}

// Adds point i to the current path (line mode) or paints it (dot mode); returns its position.
function addPoint(p, i) {
    const pt = pointAt(p, i);
    if (p.putDots)
        plot(pt.x, pt.y, p.dotSize);
    else
        ctx.lineTo(pt.x, pt.y);
    return pt;
}

function saveVideo() {
    if (videoRecording || !recorder.hasData())
        return;
    recorder.save('spirograph.webm');
}

function saveImage() {
    if (imageBtn.disabled)
        return;
    canvas.toBlob(blob => {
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
    const shapes = p.rings.map((ring, k) => ring.shape === "circle" ? "" : `, shape${k + 1}=${ring.shape}`).join("");
    const ratio = p.rings.some(ring => ring.shape === "ellipse") ? `, ratio=${p.ratio}` : "";
    return `R1=${p.r1}, R2=${p.r2}, R3=${p.r3}${shapes}${ratio}, S1=${p.s1}, S2=${p.s2}, P=${p.step}, T=${p.turns}, ${mode}, Colors: ${p.color1}, ${p.color2}, ${p.color3}`;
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

function setCaptionHeight(h) {
    captionH = h;
    wrapEl.style.setProperty("--caption-h", h + "px");
}

// Adds a caption to the strip below the drawing. With `replace` (Draw New) the strip
// is cleared and holds only this caption; otherwise (Draw Over) the canvas is made
// taller and the caption is added below the existing ones, keeping the pixels.
// Resizing the buffer clears it, so the old pixels are copied back.
function addCaption(text, replace) {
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

var messageTimer;

// Shows a short inline message under the Save/Load/Copy/Paste buttons.
// type is a Bootstrap alert colour: success, warning or danger.
function showMessage(text, type) {
    const el = document.getElementById("message");
    el.className = `alert alert-${type} py-1 px-2 mt-2 mb-0`;
    el.textContent = text;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => el.classList.add("d-none"), type === "success" ? 2500 : 6000);
}

// The current form contents as a params object (the same format that is saved and copied).
function getParams() {
    return { version: PARAMS_VERSION, ...readInputs() };
}

// Applies the keys that are present and valid; missing/invalid keys keep their current value.
function applyParams(p) {
    if (!p || typeof p !== "object")
        throw new Error("not an object");

    if (typeof p.version === "number" && p.version > PARAMS_VERSION)
        throw new Error("they were made by a newer version of this app");
    const src = { ...p };
    // Older formats: `useDots`, `animate`, and `pause` (a timer interval in ms).
    if (src.putDots === undefined) src.putDots = src.useDots;
    if (src.doAnimate === undefined) src.doAnimate = src.animate;
    if (src.pointsPerFrame === undefined && Number.isFinite(+src.pause) && src.pause !== null && src.pause !== "") {
        // Old timer: (100 - 10*pause) points per tick if pause < 10, else 1, one tick per max(pause, 4) ms.
        const perTick = src.pause < 10 ? 100 - src.pause * 10 : 1;
        src.pointsPerFrame = Math.max(1, Math.round(perTick * 16 / Math.max(src.pause, 4)));
    }

    const result = readInputs();
    for (const f of FIELDS) {
        const v = src[f.key];
        if (f.type === "num" && (typeof v === "number" || typeof v === "string") && v !== "" && Number.isFinite(+v))
            result[f.key] = +v;
        else if (f.type === "color" && typeof v === "string" && v !== "")
            result[f.key] = v;
        else if (f.type === "choice" && f.options.includes(v))
            result[f.key] = v;
        else if (f.type === "bool" && typeof v === "boolean")
            result[f.key] = v;
    }
    writeInputs(result);
}

// Start with the params from the URL (a shared link), else those of the last draw.
function restoreParams() {
    try {
        const m = /^#p=(.+)$/.exec(location.hash);
        if (m)
            return applyParams(JSON.parse(decodeURIComponent(m[1])));
        const last = localStorage.getItem(LAST_PARAMS_KEY);
        if (last)
            applyParams(JSON.parse(last));
    } catch (e) {
        showMessage("Could not restore parameters: " + e.message, "warning");
    }
}

// Copies a link that opens the app with the current params.
function shareLink() {
    const url = location.origin + location.pathname + location.search + "#p=" + encodeURIComponent(JSON.stringify(getParams()));
    navigator.clipboard.writeText(url)
        .then(() => showMessage("Link copied.", "success"))
        .catch(e => showMessage("Could not copy to clipboard: " + e.message, "danger"));
}

// Sets Turns to the number of turns after which the curve closes. Speeds are read as
// decimals (e.g. 7.01 = 701/100); the curve repeats after T turns when T * speed is a whole
// number for both speeds, and the smallest such T is D / gcd(D, a1, a2) for D = 10^decimals.
function autoTurns() {
    const speeds = ["txtSpeed2", "txtSpeed3"].map(id => document.getElementById(id).value.trim());
    const decimals = Math.max(...speeds.map(t => (t.split(".")[1] || "").length));
    if (speeds.some(t => !/^[+-]?\d+(\.\d+)?$/.test(t)) || decimals > 6)
        return showMessage("Speed2 and Speed3 must be plain decimal numbers with at most 6 decimals to find the closing turns.", "warning");
    const D = 10 ** decimals;
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    const g = speeds.map(t => Math.abs(Math.round(+t * D))).reduce(gcd, D);
    const turns = D / g;
    if (pointCount({ ...readInputs(), turns }) > MAX_POINTS)
        return showMessage(`The curve closes after ${turns.toLocaleString()} turns, which is too many points at this Step.`, "warning");
    document.getElementById("txtTurns").value = turns;
    showMessage(`Turns set to ${turns.toLocaleString()}: the curve closes after that many turns.`, "success");
}

function loadParams() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem("Params"));
        if (saved === null)
            return showMessage("No saved parameters found.", "warning");
        applyParams(saved);
        showMessage("Parameters loaded.", "success");
    } catch (e) {
        showMessage("Could not load saved parameters: " + e.message, "danger");
    }
}

function saveParams() {
    localStorage.setItem("Params", JSON.stringify(getParams()));
    showMessage("Parameters saved.", "success");
}

function toClipboard() {
    navigator.clipboard.writeText(JSON.stringify(getParams()))
        .then(() => showMessage("Parameters copied.", "success"))
        .catch(e => showMessage("Could not copy to clipboard: " + e.message, "danger"));
}

function fromClipboard() {
    navigator.clipboard.readText()
        .then(text => applyParams(JSON.parse(text)))
        .then(() => showMessage("Parameters pasted.", "success"))
        .catch(e => showMessage("Could not paste parameters: " + e.message, "danger"));
}

function readInputs() {
    const p = {};
    for (const f of FIELDS) {
        const el = document.getElementById(f.id);
        p[f.key] = f.type === "num" ? +el.value : f.type === "bool" ? el.checked : el.value;
    }
    return p;
}

function writeInputs(p) {
    for (const f of FIELDS) {
        const el = document.getElementById(f.id);
        if (f.type === "bool")
            el.checked = p[f.key];
        else
            el.value = p[f.key];
    }
}
