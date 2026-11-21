"use strict";

// The form: reading and writing its fields, validating it, and saving, copying and sharing its params.
// The schema and the rules for params of any age are in js/normalize.js.

const LAST_PARAMS_KEY = "LastParams"; // the params of the last successful draw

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
        const msg = fieldError(f, el(f.id).value);
        if (msg)
            bad(f.id, msg);
    }

    if (document.querySelector("#ringList .ring:not(.off)") === null)
        errors.push({ id: "ringList", msg: "At least one ring must be switched on" });
    document.querySelectorAll("#ringList .ring").forEach((row, k) => {
        const check = (id, label, { min, gt } = {}) => {
            const raw = el(id)?.value;
            if (raw === undefined) return;
            const v = +raw;
            if (raw.trim() === "" || !Number.isFinite(v)) bad(id, `${label} ${k + 1} must be a number`);
            else if (min !== undefined && v < min) bad(id, `${label} ${k + 1} must be ${min} or more`);
            else if (gt !== undefined && v <= gt) bad(id, `${label} ${k + 1} must be greater than ${gt}`);
        };
        check("txtRadius" + (k + 1), "Radius", { min: 0 });
        check("txtSpeed" + (k + 1), "Speed");
        check("txtTiltX" + (k + 1), "Tilt X");
        check("txtTiltY" + (k + 1), "Tilt Y");
        if (el("txtFollowSpeed" + (k + 1))?.value.trim()) // blank = auto
            check("txtFollowSpeed" + (k + 1), "Tilt speed");
        if (!el("txtRatio" + (k + 1)).closest(".field").classList.contains("hidden"))
            check("txtRatio" + (k + 1), "Ratio", { gt: 0 });
    });

    const tooMany = !errors.length && pointLimitError(readInputs());
    if (tooMany)
        bad("txtTurns", tooMany);

    return errors;
}

// The current form contents as a params object (the same format that is saved and copied).
function getParams() {
    return { version: PARAMS_VERSION, ...readInputs() };
}

// Applies the keys that are present and valid; missing/invalid keys keep their current value.
function applyParams(p) {
    // A warning that is only about a key left out or defaulted stays quiet here (the form keeps its value).
    writeInputs(mergeParams(p, readInputs(), (msg, minor) => minor || showMessage(msg, "warning")));
}

// Start with the params from the URL (a shared link), else those of the last draw.
// Returns true if params were restored from the link or from the last draw.
function restoreParams() {
    try {
        const m = /^#p=(.+)$/.exec(location.hash);
        if (m) {
            applyParams(JSON.parse(decodeURIComponent(m[1])));
            return true;
        }
        const last = localStorage.getItem(LAST_PARAMS_KEY);
        if (last) {
            applyParams(JSON.parse(last));
            return true;
        }
    } catch (e) {
        showMessage("Could not restore parameters: " + e.message, "warning");
    }
    return false; // nothing to restore: a first visit (or storage unavailable)
}

// Copies a link that opens the app with the current params.
function shareLink() {
    const url = location.origin + location.pathname + location.search + "#p=" + encodeURIComponent(JSON.stringify(getParams()));
    navigator.clipboard.writeText(url)
        .then(() => showMessage("Link copied.", "success"))
        .catch(e => showMessage("Could not copy to clipboard: " + e.message, "danger"));
}

// Shows the result of Smooth / Auto right under the Step and Turns fields (a toast would cover them).
let curveNoteTimer;
function showCurveNote(text, type) {
    const el = document.getElementById("curveNote");
    el.className = `inline-note inline-note-${type}`;
    el.textContent = text;
    clearTimeout(curveNoteTimer);
    curveNoteTimer = setTimeout(() => el.classList.add("hidden"), type === "success" ? 4000 : Math.min(15000, 5000 + text.length * 40));
}

function hideCurveNote() {
    clearTimeout(curveNoteTimer);
    document.getElementById("curveNote").classList.add("hidden");
}

// Sets Turns to the number of turns after which the curve closes (see closingTurnsOf).
function autoTurns() {
    const turns = closingTurnsOf(ringSpeedInputs().map(el => el.value.trim()));
    if (turns === null)
        return showCurveNote("The speeds must be plain decimal numbers with at most 6 decimals to find the closing turns.", "warning");
    if (pointCount({ ...readInputs(), turns }) > MAX_POINTS)
        return showCurveNote(`The curve closes after ${turns.toLocaleString()} turns, which is too many points at this Step.`, "warning");
    document.getElementById("txtTurns").value = turns;
    showCurveNote(`Turns set to ${turns.toLocaleString()}: the curve closes after that many turns.`, "success");
}

// Sets Step small enough that the curve is drawn smoothly: the fastest ring then turns
// about 0.1 rad between two points (well under MAX_SMOOTH_ANGLE), rounded down to 2 digits.
function smoothStep() {
    const speeds = ringSpeedInputs().map(el => Math.abs(+el.value));
    if (speeds.some(s => !Number.isFinite(s)))
        return showCurveNote("The speeds must be numbers to work out a smooth Step.", "warning");
    const fastest = Math.max(1, ...speeds);
    const raw = 0.1 / fastest;
    const exp = Math.floor(Math.log10(raw));
    const step = Math.floor(raw / 10 ** (exp - 1)) * 10 ** (exp - 1);
    const value = +step.toPrecision(2);
    if (pointCount({ ...readInputs(), step: value }) > MAX_POINTS)
        return showCurveNote(`A smooth Step (${value}) would draw too many points at these Turns. Reduce Turns first.`, "warning");
    document.getElementById("txtStep").value = value;
    showCurveNote(`Step set to ${value}: smooth curve (fastest ring turns about 0.1 rad per point).`, "success");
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

// The speed fields of rings 2.. that are switched on (ring 1 has none: its speed is 1).
function ringSpeedInputs() {
    return [...document.querySelectorAll("#ringList .ring:not(.off) [id^=txtSpeed]")];
}

function readInputs() {
    const p = { rings: readRings() };
    for (const f of FIELDS) {
        const el = document.getElementById(f.id);
        p[f.key] = f.type === "num" ? +el.value : f.type === "bool" ? el.checked
            : f.type === "stops" ? parseStops(el.value) || [] : el.value;
    }
    return p;
}

function writeInputs(p) {
    setRings(p.rings);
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
