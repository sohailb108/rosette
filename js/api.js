"use strict";

// The API page (api.html): other pages, scripts and AIs ask for a picture or a check of some params with a URL
//   api.html?verb=render&p=<JSON params>&size=800&bg=transparent
// and read the answer from the page. Verbs:
//   render    a PNG of the curve (an <img>; `size` pixels square, 16..2000, default 800; `bg` is "transparent" or a CSS colour,
//             default black like the app's canvas). With problems it also shows the JSON below.
//   validate  JSON { ok, errors, warnings, params }: the params as the app would read them (defaults filled in), and what is wrong.
//   analyze   the same plus `analysis`: the numbers that say whether the curve is any good (size, clipping, closing, coverage, colours, hints).
// The params are the JSON the app copies, shares and saves (README: Parameters); `#p=` (a share link's hash) works too.
// Shorter URLs: any param can also be a plain query key (api.html?verb=render&turns=5&colorMode=gradient), and the rings
// can be one text, `rings=r,shape,speed,ratio,tiltX,tiltY;...` (leave a field empty for its default), the colours one
// text `stops=0:ff0000;0.5:ffff00;1:0000ff` (CSS colours; a hex colour needs no #). Keys left out take their defaults, and
// query keys win over the same key inside `p`.
// When the page has done, <body> has data-state="done" (and data-ok="true" / "false"); window.rosetteResult holds the answer.
// Also: window.rosetteApi.run(verb, params, { size, bg }) for scripts on the page, and window.postMessage({ verb, p, size, bg })
// for pages that embed it in an iframe; the answer is posted back (with `image`, a data URL, for render).

const API_REF_SIZE = 800; // the drawing area, in pixels, that radii and widths are measured against (as in the app)
const API_DEFAULT_SIZE = 800, API_MIN_SIZE = 16, API_MAX_SIZE = 2000; // render size, pixels per side
const API_MAX_POINTS = 500000; // points a render draws at most; a longer curve is sampled more coarsely
const API_VERBS = ["render", "validate", "analyze"];
const COVERAGE_SIZE = 128; // pixels per side of the small picture the coverage is measured on

// The curve's size and fit in reference pixels: how far the rings reach, the scale that "fit" applies, whether it is clipped.
function geometryOf(params) {
    const rings = ringsOf(params);
    const total = rings.reduce((sum, ring) => sum + ringExtent(ring), 0);
    const maxTotal = Math.max(1, API_REF_SIZE / 2 - params.dotSize);
    const over = total > maxTotal;
    return { rings, total, maxTotal, scale: over && params.fit ? maxTotal / total : 1, clipped: over && !params.fit };
}

// Paints a curve on `canvas` (size x size). `bg`: a CSS colour, or null to leave it transparent.
// Returns true if the curve was too long to draw point by point.
function renderTo(canvas, params, size, bg) {
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d");
    if (bg) {
        g.fillStyle = bg;
        g.fillRect(0, 0, size, size);
    }
    return paintCurve(g, params, size, API_REF_SIZE, { maxPoints: API_MAX_POINTS });
}

const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; // 0 black .. 1 white (not gamma-corrected)
const round = (v, digits = 1) => +v.toFixed(digits);

// The numbers that tell whether a curve is any good, for params that passed the checks.
function analyzeParams(params) {
    const geo = geometryOf(params);
    const n = pointCount(params);
    const speeds = geo.rings.map(r => Math.abs(r.speed));
    const fastest = Math.max(1, ...speeds);
    const radPerPoint = params.step * fastest;

    // When the curve closes: every ring speed (and a tilt speed of its own) must be a whole number after `turns` turns.
    const speedTexts = geo.rings.flatMap(r => [String(r.speed), ...(r.follow && r.followSpeed !== null ? [String(r.followSpeed)] : [])]);
    const closingTurns = closingTurnsOf(speedTexts);
    const ratio = closingTurns ? params.turns / closingTurns : NaN;
    const closes = closingTurns !== null && ratio >= 1 - 1e-9 && Math.abs(ratio - Math.round(ratio)) < 1e-9;

    // Where the curve goes: up to ~20000 points, as drawn in the reference square (after "fit").
    const p = { ...params, rings: geo.rings, scale: geo.scale, cx: API_REF_SIZE / 2, cy: API_REF_SIZE / 2 };
    const stride = Math.max(1, Math.floor(n / 20000));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, outside = 0, count = 0;
    for (let i = 0; i <= n; i += stride, count++) {
        const { x, y } = pointAt(p, i);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        if (x < 0 || x > API_REF_SIZE || y < 0 || y > API_REF_SIZE) outside++;
    }
    const widthPct = round((x1 - x0) / API_REF_SIZE * 100), heightPct = round((y1 - y0) / API_REF_SIZE * 100);
    const offCenterPct = round(Math.hypot((x0 + x1) / 2 - API_REF_SIZE / 2, (y0 + y1) / 2 - API_REF_SIZE / 2) / API_REF_SIZE * 100);

    // How much of the picture has ink: a small render, the share of its pixels that are not transparent.
    const small = document.createElement("canvas");
    small.width = small.height = COVERAGE_SIZE;
    const g = small.getContext("2d", { willReadFrequently: true });
    paintCurve(g, params, COVERAGE_SIZE, API_REF_SIZE, { maxPoints: 60000, boost: 2 });
    const px = g.getImageData(0, 0, COVERAGE_SIZE, COVERAGE_SIZE).data;
    let inked = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] > 40) inked++;
    const coveragePct = round(inked / (COVERAGE_SIZE * COVERAGE_SIZE) * 100);

    // Colours: how bright the brightest stop is (the picture is on black by default).
    const brightest = Math.max(...params.stops.map(([, c]) => luminance(parseColor(c))));

    const hints = [];
    if (geo.clipped)
        hints.push(`The rings reach ${Math.round(geo.total)} px but the canvas allows ${Math.floor(geo.maxTotal)}, so the curve is clipped. Reduce the radii or set "fit": true.`);
    if (radPerPoint > MAX_SMOOTH_ANGLE)
        hints.push(`step x fastest speed is ${round(radPerPoint, 3)} rad per point (over ${MAX_SMOOTH_ANGLE}): the points no longer follow the curve and it turns into a sampling pattern. Use step <= ${+(MAX_SMOOTH_ANGLE / fastest).toPrecision(2)}.`);
    if (closingTurns === null)
        hints.push("Whether the curve closes cannot be told: a speed is not a plain decimal with at most 6 decimals.");
    else if (!closes)
        hints.push(`The curve does not close with turns = ${params.turns}; it closes after ${closingTurns} turns (or a multiple). Open curves leave a visible start and end.`);
    if (Math.max(widthPct, heightPct) < 40)
        hints.push(`The curve is small: ${widthPct}% x ${heightPct}% of the canvas. Larger radii (with "fit": true) fill the canvas.`);
    if (offCenterPct > 15)
        hints.push(`The curve is off centre by ${offCenterPct}% of the canvas.`);
    if (coveragePct < 2)
        hints.push(`Very little ink (${coveragePct}% of the picture): a thin or sparse curve. A larger dotSize, more turns or a smaller step add more.`);
    if (brightest < 0.25)
        hints.push("All colour stops are dark, so the curve will hardly show on a black background.");

    return {
        points: n,
        pointsDrawnInRender: Math.min(n, API_MAX_POINTS),
        ringsOn: geo.rings.length,
        fastestSpeed: fastest,
        radiansPerPoint: round(radPerPoint, 4),
        smooth: radPerPoint <= MAX_SMOOTH_ANGLE,
        closesAfterTurns: closingTurns,
        closes,
        ringReachPx: Math.round(geo.total),
        canvasLimitPx: Math.floor(geo.maxTotal),
        fitScale: round(geo.scale, 3),
        clipped: geo.clipped || outside > 0,
        boundingBoxPx: { x0: round(x0), y0: round(y0), x1: round(x1), y1: round(y1) },
        widthPct, heightPct, offCenterPct,
        coveragePct,
        is3d: geo.rings.some(r => r.turned),
        brightestStopLuminance: round(brightest, 2),
        hints,
    };
}

// size / bg from the request -> { size, bg } or { error }.
function renderOptions({ size, bg }) {
    let n = API_DEFAULT_SIZE, fill = "#000000";
    if (size !== undefined && size !== null && size !== "") {
        n = Math.round(+size);
        if (!Number.isFinite(n) || n < API_MIN_SIZE || n > API_MAX_SIZE)
            return { error: `size must be a number from ${API_MIN_SIZE} to ${API_MAX_SIZE} (pixels per side).` };
    }
    if (bg !== undefined && bg !== null && bg !== "") {
        const text = String(bg).trim();
        if (/^transparent$/i.test(text)) fill = null;
        else if (CSS.supports("color", text)) fill = text;
        else return { error: `bg must be "transparent" or a CSS colour, not ${JSON.stringify(bg)}.` };
    }
    return { size: n, bg: fill };
}

// Does one request. `raw`: the params (an object, or the JSON text of one). Returns { verb, ok, errors, warnings, params, ... }
// and, for a good "render", `image` (a PNG data URL) and `image_info`.
function runApi(verb, raw, options = {}) {
    verb = String(verb || "render").toLowerCase();
    const fail = (...errors) => ({ verb, ok: false, errors, warnings: [], params: null });
    if (!API_VERBS.includes(verb))
        return fail(`Unknown verb ${JSON.stringify(verb)}; use ${API_VERBS.join(", ")}.`);
    if (typeof raw === "string") {
        try { raw = JSON.parse(raw); } catch (e) { return fail("p is not valid JSON: " + e.message + "."); }
    }
    if (options.errors?.length)
        return fail(...options.errors);
    if (raw === undefined || raw === null)
        return fail('Params are missing: pass them as "p" (JSON, as the app copies them) or as plain keys like turns=5&rings=200;100,circle,500.');
    const out = renderOptions(options);
    if (out.error)
        return fail(out.error);

    const result = { verb, ...normalizeParams(raw) };
    if (!result.ok)
        return result;
    if (verb === "validate")
        return result;
    if (verb === "analyze") {
        result.analysis = analyzeParams(result.params);
        return result;
    }
    const canvas = document.createElement("canvas");
    if (renderTo(canvas, result.params, out.size, out.bg))
        result.warnings.push(`The curve has ${pointCount(result.params).toLocaleString()} points; it was drawn from ${API_MAX_POINTS.toLocaleString()} of them, evenly spread.`);
    result.image = canvas.toDataURL("image/png");
    result.image_info = { width: out.size, height: out.size, format: "png", transparent: out.bg === null, background: out.bg };
    return result;
}

window.rosetteApi = { run: runApi, verbs: API_VERBS, maxSize: API_MAX_SIZE };

// Embedding page: { verb, p, size, bg } in, the answer out (to the sender, whatever its origin: the answer is public maths).
window.addEventListener("message", e => {
    const d = e.data;
    if (!d || typeof d !== "object" || !("verb" in d) || !e.source)
        return;
    e.source.postMessage({ id: d.id, ...runApi(d.verb, d.p, d) }, e.origin === "null" ? "*" : e.origin);
});

// ----- short forms of the params, for short URLs -----
const RING_FIELDS = ["r", "shape", "speed", "ratio", "tiltX", "tiltY"];

// `r,shape,speed,ratio,tiltX,tiltY;...` -> [{ r, shape, ... }] (empty fields left out), or { error }.
function parseRingList(text) {
    const rings = [];
    const items = text.split(";").map(t => t.trim());
    while (items.length && items[items.length - 1] === "") items.pop(); // a trailing ";" is fine
    for (const [k, item] of items.entries()) {
        if (item === "")
            return { error: `rings: ring ${k + 1} is empty; give at least its radius, like rings=200;100,circle,500.` };
        const parts = item.split(",").map(t => t.trim());
        if (parts.length > RING_FIELDS.length)
            return { error: `rings: ring ${k + 1} has ${parts.length} fields; at most ${RING_FIELDS.length} (${RING_FIELDS.join(",")}).` };
        const ring = {};
        parts.forEach((v, i) => { if (v !== "") ring[RING_FIELDS[i]] = i === 1 ? v : isNum(v) ? +v : v; });
        rings.push(ring);
    }
    return rings.length ? rings : { error: "rings is empty: give at least one ring, like rings=200;100,circle,500." };
}

// `0:ff0000;0.5:ffff00;1:0000ff` -> [[0, "#ff0000"], ...], or { error }. Also accepts the JSON list.
function parseStopList(text) {
    if (text.trim().startsWith("[")) {
        try { return JSON.parse(text); } catch (e) { return { error: "stops is not valid JSON: " + e.message + "." }; }
    }
    const stops = [];
    for (const item of text.split(";").map(t => t.trim()).filter(Boolean)) {
        const at = item.indexOf(":");
        const color = item.slice(at + 1).trim();
        if (at < 1 || !color)
            return { error: `stops: "${item}" should look like position:color, like 0.5:ffff00.` };
        stops.push([+item.slice(0, at), /^[0-9a-f]{3,4}$|^[0-9a-f]{6}$|^[0-9a-f]{8}$/i.test(color) ? "#" + color : color]);
    }
    return stops;
}

// The params of a request: `p` (JSON text, optional) with the plain query keys laid over it.
// -> { raw, errors } where `raw` is undefined if the request has no params at all.
function paramsFromQuery(q, p) {
    const errors = [];
    let raw = p === null || p === undefined || p === "" ? undefined : p; // an empty p (a blank template field) is no p
    // Not params: the request's own keys, and the tracking keys links pick up on the way.
    const flat = [...q.keys()].filter(k => !["verb", "p", "size", "bg"].includes(k) && !/^(utm_|fbclid$|gclid$)/i.test(k));
    if (!flat.length)
        return { raw, errors };
    if (typeof raw === "string") {
        try { raw = JSON.parse(raw); } catch (e) {
            return { raw, errors: ["p is not valid JSON: " + e.message + ". The plain keys were not used."] };
        }
    }
    if (raw !== undefined && (raw === null || typeof raw !== "object" || Array.isArray(raw)))
        return { raw, errors: ["p must be a JSON object. The plain keys were not used."] };
    raw = { ...raw };
    for (const k of flat) {
        const v = q.get(k);
        const field = FIELDS.find(f => f.key === k);
        let value = v;
        if (k === "rings" || k === "stops" || field?.type === "stops") {
            value = k === "rings" ? parseRingList(v) : parseStopList(v);
            if (value.error) { errors.push(value.error); continue; }
        } else if (field?.type === "bool")
            value = /^(true|1|yes|on)$/i.test(v) ? true : /^(false|0|no|off)$/i.test(v) ? false : v;
        else if (field?.type === "num" && isNum(v))
            value = +v;
        raw[k] = value;
    }
    return { raw, errors };
}

// ----- the page itself -----
function showResult() {
    const q = new URLSearchParams(location.search);
    let p = q.get("p");
    const fromHash = /^#p=(.+)$/.exec(location.hash); // a share link's hash
    if (p === null && fromHash) {
        try { p = decodeURIComponent(fromHash[1]); } catch (e) { p = fromHash[1]; }
    }
    const { raw, errors } = paramsFromQuery(q, p);
    const result = runApi(q.get("verb") || "render", raw, { size: q.get("size"), bg: q.get("bg"), errors });
    window.rosetteResult = result;

    const { image, ...text } = result;
    const pre = document.getElementById("result");
    if (image) {
        const img = document.getElementById("out");
        img.alt = `Rosette curve, ${result.image_info.width} x ${result.image_info.height} px`;
        img.hidden = false;
        img.onload = img.onerror = () => { document.body.dataset.state = "done"; };
        img.src = image;
        document.body.dataset.state = "drawing"; // done when the picture has loaded
    } else
        document.body.dataset.state = "done";
    if (!image || result.warnings.length) { // JSON for everything but a clean picture
        pre.textContent = JSON.stringify(text, null, 2);
        pre.hidden = false;
    }
    document.body.dataset.verb = result.verb;
    document.body.dataset.ok = String(result.ok);
    document.title = `Rosette API: ${result.verb}${result.ok ? "" : " (not ok)"}`;
}
showResult();
