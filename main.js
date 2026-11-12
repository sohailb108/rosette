"use strict";

const MAX_POINTS = 5000000; // cap on points per drawing
const TWO_PI = 2 * Math.PI;

// Every form field: params key, element id, type, label (for messages) and numeric limits.
// Type "color" is a CSS colour string. Numbers need `min` (>=) or `gt` (>).
const FIELDS = [
    { key: "r1", id: "txtRadius1", type: "num", label: "Radius1", min: 0 },
    { key: "r2", id: "txtRadius2", type: "num", label: "Radius2", min: 0 },
    { key: "r3", id: "txtRadius3", type: "num", label: "Radius3", min: 0 },
    { key: "fit", id: "chkFit", type: "bool" },
    { key: "s1", id: "txtSpeed1", type: "num", label: "Speed2" },
    { key: "s2", id: "txtSpeed2", type: "num", label: "Speed3" },
    { key: "step", id: "txtStep", type: "num", label: "Step", gt: 0 },
    { key: "turns", id: "txtTurns", type: "num", label: "Turns", gt: 0 },
    { key: "color1", id: "txtColor1", type: "color", label: "Color1" },
    { key: "color2", id: "color2", type: "color", label: "Color2" },
    { key: "color3", id: "txtColor3", type: "color", label: "Color3" },
    { key: "dotSize", id: "txtDotSize", type: "num", label: "Line/Dot Width", gt: 0 },
    { key: "putDots", id: "chkDots", type: "bool" },
    { key: "doAnimate", id: "chkAnimate", type: "bool" },
    { key: "pointsPerFrame", id: "txtPointsPerFrame", type: "num", label: "Speed (points/frame)", gt: 0 },
];

const videoBtn = document.getElementById("saveVideo");
const imageBtn = document.getElementById("saveImage");

const canvas = document.getElementById("myCanvas");
const ctx = canvas.getContext("2d");

let didClear = true;
let isRecording = false;
let currentAnimation = null; // { raf, stopTimer } while an animation (or its recording tail) is active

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
let cw, ch;
sizeCanvas();

// Setting the buffer size clears the canvas and resets the context state.
function sizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    cw = Math.floor(canvas.clientWidth);
    ch = Math.floor(canvas.clientHeight);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// When the layout changes the canvas size, resize the buffer (which clears it) and say so.
let resizeTimer;
new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (Math.floor(canvas.clientWidth) === cw && Math.floor(canvas.clientHeight) === ch)
            return;
        stopAnimation();
        sizeCanvas();
        cleanup();
        showMessage("The canvas was resized and cleared. Press Draw New to redraw.", "warning");
    }, 250);
}).observe(canvas);

const recorder = new CanvasRecorder(canvas);
if (recorder.isSupported()) {
    // Save Video is only enabled once the recorder has stopped and has data.
    recorder.onstop = () => { videoBtn.disabled = !recorder.hasData(); };
} else {
    videoBtn.hidden = true;
}

draw(true);

//-----------------------------------------------------------------------------

function stopAnimation() {
    if (!currentAnimation)
        return;
    cancelAnimationFrame(currentAnimation.raf);
    clearTimeout(currentAnimation.stopTimer);
    currentAnimation = null;

    if (isRecording) {
        isRecording = false;
        recorder.stop();
    }
    imageBtn.classList.remove("disabled");
}

function cleanup() {
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, cw, ch);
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

    window.scrollTo(0, 0);

    // `curve` is a snapshot of everything the drawing needs, so editing the form
    // (or saving params) while an animation runs can't change it half way.
    const curve = { ...readInputs(), scale: 1 };

    // Scale the radii down if they don't fit, or warn that the drawing will be clipped.
    const total = curve.r1 + curve.r2 + curve.r3;
    const maxTotal = Math.min(cw, ch) / 2 - curve.dotSize;
    if (total > maxTotal) {
        if (curve.fit)
            curve.scale = maxTotal / total;
        else
            showMessage(`Radius1 + Radius2 + Radius3 (${total}) is larger than the canvas allows (${Math.floor(maxTotal)}), so the drawing will be clipped. Enable "Fit to canvas" to scale it down.`, "warning");
    }

    const gradient = ctx.createLinearGradient(0, 0, cw, ch);
    gradient.addColorStop(0, curve.color1);
    gradient.addColorStop(0.5, curve.color2);
    gradient.addColorStop(1, curve.color3);

    // Only after validation: cancel any running animation, then optionally clear.
    stopAnimation();
    didClear = doClear;
    if (doClear) {
        cleanup();
        addText(curve);
    }

    ctx.strokeStyle = gradient;
    ctx.fillStyle = gradient;
    ctx.lineWidth = curve.dotSize;

    if (curve.doAnimate) {
        imageBtn.classList.add("disabled");
        videoBtn.disabled = true;
        drawAnimated(curve);
    }
    else
        drawStatic(curve);
}

// Number of steps in a drawing. Both modes draw points i = 0..pointCount (inclusive).
function pointCount(p) {
    return Math.ceil(p.turns * TWO_PI / p.step);
}

function pointAt(p, i) {
    const a = i * p.step;
    const b = a * p.s1;
    const c = a * p.s2;

    // x = calcEllipseX(a, r1, r1 / 2) + calcCircleX(b, r2) + calcCircleX(c, r3) + cw / 2;
    // y = calcEllipseY(a, r1, r1 / 2) + calcCircleY(b, r2) + calcCircleY(c, r3) + ch / 2;

    // x = caclSqrX(a, r1) + calcCircleX(b, r2) + calcCircleX(c, r3) + cw / 2;
    // y = caclSqrY(a, r1) + calcCircleY(b, r2) + calcCircleY(c, r3) + ch / 2;

    return {
        x: p.scale * (p.r1 * Math.cos(a) + p.r2 * Math.cos(b) + p.r3 * Math.cos(c)) + cw / 2,
        y: p.scale * (p.r1 * Math.sin(a) + p.r2 * Math.sin(b) + p.r3 * Math.sin(c)) + ch / 2,
    };
}

// Draws one dot, centred on (x, y), with diameter `size`.
function plot(x, y, size) {
    ctx.beginPath();
    ctx.arc(x, y, size / 2, 0, TWO_PI);
    ctx.fill();
}

function drawStatic(p) {
    const n = pointCount(p);
    const start = pointAt(p, 0);

    if (!p.putDots) {
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
    }
    for (let i = 0; i <= n; i++) {
        const { x, y } = pointAt(p, i);
        if (p.putDots)
            plot(x, y, p.dotSize);
        else
            ctx.lineTo(x, y);
    }
    if (!p.putDots)
        ctx.stroke();
}

// Draws `pointsPerFrame` points per animation frame (fractions accumulate).
function drawAnimated(p) {
    const n = pointCount(p);
    let i = 0;
    let budget = 0;
    let last = pointAt(p, 0);

    if (!isRecording)
        isRecording = recorder.isSupported() && recorder.start();

    const animation = { raf: 0, stopTimer: null };
    currentAnimation = animation;

    const frame = () => {
        budget += p.pointsPerFrame;
        let count = Math.floor(budget);
        budget -= count;

        if (!p.putDots) {
            ctx.beginPath();
            ctx.moveTo(last.x, last.y);
        }
        for (; count > 0 && i <= n; count--, i++) {
            last = pointAt(p, i);
            if (p.putDots)
                plot(last.x, last.y, p.dotSize);
            else
                ctx.lineTo(last.x, last.y);
        }
        if (!p.putDots)
            ctx.stroke();

        if (i <= n) {
            animation.raf = requestAnimationFrame(frame);
            return;
        }

        imageBtn.classList.remove("disabled");
        // Keep recording briefly so the last frames are captured. stopAnimation()
        // cancels this timer if a new draw starts first.
        animation.stopTimer = setTimeout(() => {
            currentAnimation = null;
            if (isRecording) {
                isRecording = false;
                recorder.stop();
            }
        }, 1000);
    };
    animation.raf = requestAnimationFrame(frame);
}

function calcCircleX(a, r) {
    return r * Math.cos(a);
}
function calcCircleY(a, r) {
    return r * Math.sin(a);
}

function caclSqrX(a, r) {
    let p4 = Math.PI / 4;
    a = a % (2 * Math.PI);
    if (a >= 0 && a < p4)
        return r;
    else if (a >= p4 && a < 3 * p4)
        return r * Math.cos(a);
    else if (a >= 3 * p4 && a < 5 * p4)
        return -r;
    else if (a >= 5 * p4 && a < 7 * p4)
        return r * Math.cos(a);
    else
        return r;
}

function caclSqrY(a, r) {
    let p4 = Math.PI / 4;
    a = a % (2 * Math.PI);
    if (a >= 0 && a < p4)
        return r * Math.sin(a);
    else if (a >= p4 && a < 3 * p4)
        return r;
    else if (a >= 3 * p4 && a < 5 * p4)
        return r * Math.sin(a);
    else if (a >= 5 * p4 && a < 7 * p4)
        return -r;
    else
        return r * Math.sin(a);
}

function calcEllipseX(a, r1, r2) {
    let r = (r1 * r2) / Math.sqrt(r1 * r1 * Math.sin(a) * Math.sin(a) + r2 * r2 * Math.cos(a) * Math.cos(a));
    return r * Math.cos(a);
}
function calcEllipseY(a, r1, r2) {
    let r = (r1 * r2) / Math.sqrt(r1 * r1 * Math.sin(a) * Math.sin(a) + r2 * r2 * Math.cos(a) * Math.cos(a));
    return r * Math.sin(a);
}

function saveVideo() {
    if (!recorder.hasData())
        return;
    recorder.save('spirograph.webm');
}

function saveImage() {
    var link = document.getElementById('saveImage');
    // link.href = canvas.toDataURL("image/png").replace(/^data:image\/[^;]/, 'data:application/octet-stream');
    link.href = canvas.toDataURL();
}


// Draws the parameter caption at the bottom of the canvas. Called only after the
// canvas is cleared, so captions from "Draw Over" don't pile up. Long text is
// wrapped on word boundaries to fit the canvas width.
function addText(p) {
    const size = 12, margin = 10;
    const mode = p.putDots ? `dots ${p.dotSize}px` : `lines ${p.dotSize}px`;
    const text = `R1=${p.r1}, R2=${p.r2}, R3=${p.r3}, S1=${p.s1}, S2=${p.s2}, P=${p.step}, T=${p.turns}, ${mode}, Colors: ${p.color1}, ${p.color2}, ${p.color3}`;

    ctx.font = `${size}px sans-serif`;
    ctx.fillStyle = "gray";

    const lines = [];
    let line = "";
    for (const word of text.split(" ")) {
        const test = line ? line + " " + word : word;
        if (line && ctx.measureText(test).width > cw - 2 * margin) {
            lines.push(line);
            line = word;
        } else
            line = test;
    }
    lines.push(line);

    const lineHeight = size * 1.3;
    lines.forEach((l, k) => ctx.fillText(l, margin, ch - margin - (lines.length - 1 - k) * lineHeight));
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
    return readInputs();
}

// Applies the keys that are present and valid; missing/invalid keys keep their current value.
function applyParams(p) {
    if (!p || typeof p !== "object")
        throw new Error("not an object");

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
        else if (f.type === "bool" && typeof v === "boolean")
            result[f.key] = v;
    }
    writeInputs(result);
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
