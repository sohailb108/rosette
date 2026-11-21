"use strict";

// The params format without the page: the field schema, reading params of any age into a valid object, and checking
// them. Nothing here touches the DOM, so the app (js/params.js) and the API page (api.html) share the same rules.

const PARAMS_VERSION = 1; // version of the saved / copied / shared params format

// Every form field: params key, element id, type, label (for messages) and numeric limits.
// Type "stops" is a colour gradient (see parseStops); type "choice" is one of `options`.
// Numbers need `min` (>=) or `gt` (>).
const SHAPES = ["circle", "square", "rectangle", "ellipse"];
const FIELDS = [
    { key: "fit", id: "chkFit", type: "bool" },
    { key: "step", id: "txtStep", type: "num", label: "Step", gt: 0 },
    { key: "turns", id: "txtTurns", type: "num", label: "Turns", gt: 0 },
    { key: "stops", id: "txtStops", type: "stops", label: "Colors" },
    { key: "colorMode", id: "selColorMode", type: "choice", options: COLOR_MODES },
    { key: "gradType", id: "selGradType", type: "choice", options: GRADIENT_TYPES },
    { key: "colorAngle", id: "txtColorAngle", type: "num", label: "Angle" },
    { key: "dotSize", id: "txtDotSize", type: "num", label: "Width", gt: 0 },
    { key: "putDots", id: "chkDots", type: "bool" },
    { key: "doAnimate", id: "chkAnimate", type: "bool" },
    { key: "pointsPerFrame", id: "txtPointsPerFrame", type: "num", label: "Draw speed (points/frame)", gt: 0 },
    { key: "caption", id: "chkCaption", type: "bool" },
    { key: "viewX", id: "txtViewX", type: "num", label: "View X" },
    { key: "viewY", id: "txtViewY", type: "num", label: "View Y" },
    { key: "perspective", id: "txtPerspective", type: "num", label: "Perspective", min: 0, max: MAX_PERSPECTIVE },
    { key: "depthCue", id: "chkDepthCue", type: "bool" },
];

// The rings are not in FIELDS: there is a variable number of them (1..MAX_RINGS), one row each
// (js/controls.js), with fields txtRadius<k>, selShape<k>, txtRatio<k> (height / width, for ellipses and rectangles), txtTiltX<k>, txtTiltY<k> (degrees, 3D) and, from ring 2 on,
// txtSpeed<k> (k from 1). In params they are `rings: [{ r, shape, speed, ratio, tiltX, tiltY, follow?, followSpeed? }, ...]`; ring 1 has speed 1.
const DEFAULT_RINGS = [
    { r: 200, shape: "circle", speed: 1, ratio: 0.5, tiltX: 0, tiltY: 0 },
    { r: 100, shape: "circle", speed: 500, ratio: 0.5, tiltX: 0, tiltY: 0 },
    { r: 20, shape: "circle", speed: 5, ratio: 0.5, tiltX: 0, tiltY: 0 },
];

// What a missing key is worth when params arrive without a form to take the current value from (the API).
const DEFAULT_PARAMS = {
    version: PARAMS_VERSION, rings: DEFAULT_RINGS, fit: true, step: 0.005, turns: 2, stops: DEFAULT_STOPS,
    colorMode: "gradient", gradType: "radial", colorAngle: 45, dotSize: 2, putDots: true, doAnimate: true,
    pointsPerFrame: 20, caption: true, viewX: 0, viewY: 0, perspective: 0, depthCue: false,
};

const isNum = v => (typeof v === "number" || typeof v === "string") && v !== "" && Number.isFinite(+v);
const ratioOf = v => isNum(v) && +v > 0 ? +v : null;

// The rings of params `src` as a valid list, or null if it has none. Older params have
// r1..r3, s1, s2, shape1..3 (and one `ratio` for all) instead of `rings`; those keys the params lack come
// from `current`. A ring without its own ratio gets the params' `ratio`.
// `warn(text, minor)` hears about what was dropped; `minor` is true for a thing that was only left out or defaulted.
function ringsFromParams(src, current, warn = () => {}) {
    if (Array.isArray(src.rings)) {
        if (src.rings.length > MAX_RINGS)
            warn(`The parameters have ${src.rings.length} rings; only the first ${MAX_RINGS} were used.`);
        const list = [];
        src.rings.slice(0, MAX_RINGS).forEach((g, k) => {
            if (!g || typeof g !== "object" || !isNum(g.r) || +g.r < 0)
                return warn(`Ring ${k + 1} was left out: it needs "r", a number of 0 or more.`, true);
            if (g.shape !== undefined && !SHAPES.includes(g.shape))
                warn(`Ring ${k + 1}: shape ${JSON.stringify(g.shape)} is not one of ${SHAPES.join(", ")}; used "circle".`, true);
            if (k && g.speed !== undefined && !isNum(g.speed))
                warn(`Ring ${k + 1}: speed ${JSON.stringify(g.speed)} is not a number; used 1.`, true);
            list.push({
                r: +g.r, shape: SHAPES.includes(g.shape) ? g.shape : "circle", speed: k && isNum(g.speed) ? +g.speed : 1,
                ratio: ratioOf(g.ratio) ?? ratioOf(src.ratio) ?? 0.5,
                tiltX: isNum(g.tiltX) ? +g.tiltX : 0, tiltY: isNum(g.tiltY) ? +g.tiltY : 0,
                ...(g.off === true ? { off: true } : {}),
                ...(g.follow === true ? { follow: true } : {}),
                ...(g.follow === true && isNum(g.followSpeed) ? { followSpeed: +g.followSpeed } : {}),
            });
        });
        return list.length ? list : null;
    }
    const legacy = ["r1", "r2", "r3", "s1", "s2", "shape1", "shape2", "shape3"];
    if (!legacy.some(k => src[k] !== undefined))
        return null;
    const keys = [["r1", "shape1"], ["r2", "shape2", "s1"], ["r3", "shape3", "s2"]];
    return keys.map(([rk, shk, sk], k) => {
        const cur = current[k] || DEFAULT_RINGS[k];
        return {
            r: isNum(src[rk]) && +src[rk] >= 0 ? +src[rk] : cur.r,
            shape: SHAPES.includes(src[shk]) ? src[shk] : cur.shape,
            speed: k === 0 ? 1 : sk && isNum(src[sk]) ? +src[sk] : cur.speed,
            ratio: ratioOf(src.ratio) ?? cur.ratio,
            tiltX: 0, tiltY: 0,
        };
    });
}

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

// The message for a field whose value `raw` (a form string, or a value of params) breaks its rules, else null.
function fieldError(f, raw) {
    if (f.type === "stops")
        return (typeof raw === "string" ? parseStops(raw) : normalizeStops(raw)) ? null : "The colors are not valid";
    if (f.type !== "num")
        return null;
    const v = +raw;
    if (typeof raw === "string" && raw.trim() === "" || !Number.isFinite(v))
        return `${f.label} must be a number`;
    if (f.min !== undefined && v < f.min)
        return `${f.label} must be ${f.min} or more`;
    if (f.max !== undefined && v > f.max)
        return `${f.label} must be ${f.max} or less`;
    if (f.gt !== undefined && v <= f.gt)
        return `${f.label} must be greater than ${f.gt}`;
    return null;
}

// The message if Turns / Step make too many points, else null.
function pointLimitError(p) {
    return pointCount(p) > MAX_POINTS
        ? `Turns / Step would draw more than ${MAX_POINTS.toLocaleString()} points; reduce Turns or increase Step` : null;
}

// Turns after which a curve closes, from its speeds as text. Speeds are read as decimals (e.g. 7.01 = 701/100); the
// curve repeats after T turns when T * speed is a whole number for every speed, and the smallest such T is
// D / gcd(D, a1, a2, ...) for D = 10^decimals. Null if a speed is not a plain decimal with at most 6 decimals.
function closingTurnsOf(speeds) {
    const decimals = Math.max(0, ...speeds.map(t => (t.split(".")[1] || "").length));
    if (speeds.some(t => !/^[+-]?\d+(\.\d+)?$/.test(t)) || decimals > 6)
        return null;
    const D = 10 ** decimals;
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    return D / speeds.map(t => Math.abs(Math.round(+t * D))).reduce(gcd, D);
}

// `p` merged into `current` (a complete params object): the keys of `p` that are present and usable replace those of
// `current`, the rest keep theirs. Reads every older format. Throws if `p` can't be read at all.
// `warn(text, minor)`: see ringsFromParams; it also hears about keys that were present but not usable (minor).
function mergeParams(p, current, warn = () => {}) {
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

    // Params from before the 3D view show the curve flat, whatever the view was before.
    if (src.viewX === undefined) src.viewX = 0;
    if (src.viewY === undefined) src.viewY = 0;
    if (src.perspective === undefined) src.perspective = 0;
    if (src.depthCue === undefined) src.depthCue = false;

    const result = { ...current };
    result.rings = ringsFromParams(src, current.rings, warn) || current.rings;
    if (Array.isArray(src.rings) && result.rings === current.rings)
        warn("None of the rings was usable; the default rings were kept.", true);
    for (const f of FIELDS) {
        const v = src[f.key];
        if (v === undefined)
            continue;
        if (f.type === "num" && isNum(v))
            result[f.key] = +v;
        else if (f.type === "stops" && normalizeStops(v))
            result[f.key] = normalizeStops(v);
        else if (f.type === "choice" && f.options.includes(v))
            result[f.key] = v;
        else if (f.type === "bool" && typeof v === "boolean")
            result[f.key] = v;
        else
            warn(`"${f.key}": ${JSON.stringify(v)} is not valid` + (f.type === "choice" ? ` (one of ${f.options.join(", ")})` : "") +
                `; kept ${JSON.stringify(current[f.key])}.`, true);
    }
    return result;
}

// What is wrong with complete params, as a list of messages (empty when they can be drawn).
function checkParams(p) {
    const errors = [];
    for (const f of FIELDS) {
        const msg = fieldError(f, p[f.key]);
        if (msg) errors.push(msg);
    }
    if (!p.rings.some(g => !g.off))
        errors.push("At least one ring must be switched on");
    if (!errors.length) {
        const msg = pointLimitError(p);
        if (msg) errors.push(msg);
    }
    return errors;
}

// Every key a params object may carry (the newer ones and those of the older formats).
const KNOWN_KEYS = new Set(["version", "rings", "ratio", "useDots", "animate", "pause", "color1", "color2", "color3",
    "r1", "r2", "r3", "s1", "s2", "shape1", "shape2", "shape3", ...FIELDS.map(f => f.key)]);

// Params as typed or sent by someone else (any age, any state) -> { ok, errors, warnings, params }.
// `params` is complete and valid when `ok`; missing keys take the defaults.
function normalizeParams(raw) {
    const errors = [], warnings = [];
    let params = null;
    try {
        if (!raw || typeof raw !== "object" || Array.isArray(raw))
            throw new Error("not an object");
        for (const k of Object.keys(raw))
            if (!KNOWN_KEYS.has(k))
                warnings.push(`Unknown key "${k}" was ignored.`);
        params = mergeParams(raw, structuredClone(DEFAULT_PARAMS), msg => warnings.push(msg));
    } catch (e) {
        errors.push("The parameters were not accepted: " + e.message + ".");
    }
    if (params)
        errors.push(...checkParams(params));
    return { ok: !errors.length, errors, warnings, params };
}
