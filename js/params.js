"use strict";

// The form fields and everything that reads, validates, saves or shares them.

const PARAMS_VERSION = 1; // version of the saved / copied / shared params format
const LAST_PARAMS_KEY = "LastParams"; // the params of the last successful draw

// Every form field: params key, element id, type, label (for messages) and numeric limits.
// Type "stops" is a colour gradient (see parseStops); type "choice" is one of `options`.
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
    { key: "stops", id: "txtStops", type: "stops", label: "Colors" },
    { key: "colorMode", id: "selColorMode", type: "choice", options: COLOR_MODES },
    { key: "gradType", id: "selGradType", type: "choice", options: GRADIENT_TYPES },
    { key: "colorAngle", id: "txtColorAngle", type: "num", label: "Angle" },
    { key: "dotSize", id: "txtDotSize", type: "num", label: "Line/Dot Width", gt: 0 },
    { key: "putDots", id: "chkDots", type: "bool" },
    { key: "doAnimate", id: "chkAnimate", type: "bool" },
    { key: "pointsPerFrame", id: "txtPointsPerFrame", type: "num", label: "Speed (points/frame)", gt: 0 },
];

// Colour stops: [[position 0..1, CSS colour], ...], 1 to MAX_STOPS of them, sorted by position.
// Returns null if `a` is not valid.
function normalizeStops(a) {
    if (!Array.isArray(a) || !a.length || a.length > MAX_STOPS)
        return null;
    const out = [];
    for (const s of a) {
        if (!Array.isArray(s) || typeof s[1] !== "string" || !CSS.supports("color", s[1].trim()) ||
            (typeof s[0] !== "number" && typeof s[0] !== "string") || s[0] === "" || !(+s[0] >= 0 && +s[0] <= 1))
            return null;
        out.push([+s[0], s[1].trim()]);
    }
    return out.sort((x, y) => x[0] - y[0]);
}

function parseStops(text) {
    try { return normalizeStops(JSON.parse(text)); } catch (e) { return null; }
}

// Checks the form without changing any state. Highlights bad fields (unless `quiet`) and returns a list of messages.
function validateInputs(quiet = false) {
    const errors = [];
    const el = id => document.getElementById(id);
    if (!quiet) {
        hideToast();
        document.querySelectorAll(".is-invalid").forEach(e => e.classList.remove("is-invalid"));
    }

    const bad = (id, msg) => { if (!quiet) el(id).classList.add("is-invalid"); errors.push({ id, msg }); };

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
        } else if (f.type === "stops" && !parseStops(raw)) {
            bad(f.id, "The colors are not valid");
        }
    }

    if (!errors.length && pointCount(readInputs()) > MAX_POINTS)
        bad("txtTurns", `Turns / Step would draw more than ${MAX_POINTS.toLocaleString()} points; reduce Turns or increase Step`);

    return errors;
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

    // Older format: three colours `color1..3` instead of a list of stops.
    if (src.stops === undefined && [src.color1, src.color2, src.color3].every(c => typeof c === "string"))
        src.stops = [[0, src.color1], [0.5, src.color2], [1, src.color3]];

    const result = readInputs();
    for (const f of FIELDS) {
        const v = src[f.key];
        if (f.type === "num" && (typeof v === "number" || typeof v === "string") && v !== "" && Number.isFinite(+v))
            result[f.key] = +v;
        else if (f.type === "stops" && normalizeStops(v))
            result[f.key] = normalizeStops(v);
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

// Sets Step small enough that the curve is drawn smoothly: the fastest ring then turns
// about 0.1 rad between two points (well under MAX_SMOOTH_ANGLE), rounded down to 2 digits.
function smoothStep() {
    const speeds = ["txtSpeed2", "txtSpeed3"].map(id => Math.abs(+document.getElementById(id).value));
    if (speeds.some(s => !Number.isFinite(s)))
        return showMessage("Speed2 and Speed3 must be numbers to work out a smooth Step.", "warning");
    const fastest = Math.max(1, ...speeds);
    const raw = 0.1 / fastest;
    const exp = Math.floor(Math.log10(raw));
    const step = Math.floor(raw / 10 ** (exp - 1)) * 10 ** (exp - 1);
    const value = +step.toPrecision(2);
    if (pointCount({ ...readInputs(), step: value }) > MAX_POINTS)
        return showMessage(`A smooth Step (${value}) would draw too many points at these Turns. Reduce Turns first.`, "warning");
    document.getElementById("txtStep").value = value;
    showMessage(`Step set to ${value}: smooth curve (fastest ring turns about 0.1 rad per point).`, "success");
}

function toClipboard() {
    navigator.clipboard.writeText(JSON.stringify(getParams()))
        .then(() => showMessage("Parameters copied.", "success"))
        .catch(e => showMessage("Could not copy to clipboard: " + e.message, "danger"));
}

function fromClipboard() {
    return navigator.clipboard.readText()
        .then(text => applyParams(JSON.parse(text)))
        .then(() => showMessage("Parameters pasted.", "success"))
        .catch(e => showMessage("Could not paste parameters: " + e.message, "danger"));
}

function readInputs() {
    const p = {};
    for (const f of FIELDS) {
        const el = document.getElementById(f.id);
        p[f.key] = f.type === "num" ? +el.value : f.type === "bool" ? el.checked
            : f.type === "stops" ? parseStops(el.value) || [] : el.value;
    }
    return p;
}

function writeInputs(p) {
    for (const f of FIELDS) {
        const el = document.getElementById(f.id);
        if (f.type === "bool")
            el.checked = p[f.key];
        else if (f.type === "stops")
            el.value = JSON.stringify(p[f.key]);
        else
            el.value = p[f.key];
    }
    sync(); // refresh sliders, the colour editor and shape buttons (js/controls.js)
}
