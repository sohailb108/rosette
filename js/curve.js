"use strict";

// The maths of a curve (points of the rings) and paintCurve(), which draws a whole curve at once
// on any 2D context (gallery thumbnails and the live preview). The main drawing is chunked: render.js.

const MAX_POINTS = 5000000; // cap on points per drawing
const TWO_PI = 2 * Math.PI;
const MAX_SMOOTH_ANGLE = 0.5; // largest angle between samples that still follows the curve

// Colours. A curve is coloured by a list of stops [[position 0..1, CSS colour], ...] (sorted)
// in one of three modes: "gradient" (a linear gradient across the canvas at colorAngle degrees),
// "curve" (the colour follows the progress along the curve) or "solid" (the first stop only).
const COLOR_MODES = ["gradient", "curve", "solid"];
const MAX_STOPS = 8;
const COLOR_STEPS = 256; // "curve" mode uses this many palette colours, one run of points each
const DEFAULT_STOPS = [[0, "#ff3df0"], [0.5, "#ffe14d"], [1, "#ff4d4d"]];
const colorParser = document.createElement("canvas").getContext("2d");

// CSS colour -> [r, g, b, a] (r, g, b: 0..255; a: 0..1)
function parseColor(text) {
    colorParser.fillStyle = "#000";
    colorParser.fillStyle = text.trim();
    const c = colorParser.fillStyle; // "#rrggbb", or "rgba(...)" when translucent
    if (c[0] === "#")
        return [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)).concat(1);
    const m = c.match(/[\d.]+/g).map(Number);
    return [m[0], m[1], m[2], m[3] ?? 1];
}

// [r, g, b, a] -> "#rrggbb" (or "rgba(...)" when translucent)
function colorCss([r, g, b, a]) {
    const [R, G, B] = [r, g, b].map(v => Math.round(v));
    if (a >= 1)
        return "#" + [R, G, B].map(v => v.toString(16).padStart(2, "0")).join("");
    return `rgba(${R},${G},${B},${+a.toFixed(3)})`;
}

// Colour of sorted `stops` (colours already parsed to [r, g, b, a]) at position t, mixed in sRGB.
function mixStops(stops, t) {
    if (t <= stops[0][0]) return stops[0][1];
    for (let k = 1; k < stops.length; k++) {
        if (t <= stops[k][0]) {
            const [p0, c0] = stops[k - 1], [p1, c1] = stops[k];
            const f = p1 > p0 ? (t - p0) / (p1 - p0) : 1;
            return c0.map((v, j) => v + (c1[j] - v) * f);
        }
    }
    return stops[stops.length - 1][1];
}

// The colour of a list of stops at position t, as CSS.
function colorAt(stops, t) {
    return colorCss(mixStops(stops.map(([p, c]) => [p, parseColor(c)]), t));
}

// COLOR_STEPS colours spread over the stops, from the first to the last.
function paletteLut(stops) {
    const parsed = stops.map(([p, c]) => [p, parseColor(c)]);
    return Array.from({ length: COLOR_STEPS }, (_, k) => colorCss(mixStops(parsed, k / (COLOR_STEPS - 1))));
}

// Which palette colour point i of n belongs to ("curve" mode).
function bucketOf(i, n) {
    return n ? Math.round(i / n * (COLOR_STEPS - 1)) : 0;
}

// How to paint a curve of params p on context g (w x h pixels): { style } is a colour or gradient
// for everything; { lut } is a palette to index with bucketOf (the caller switches colours).
function makePaint(g, p, w, h) {
    const stops = p.stops?.length ? p.stops : DEFAULT_STOPS;
    const mode = p.colorMode || "curve";
    if (mode === "solid")
        return { style: stops[0][1] };
    if (mode === "curve")
        return { lut: paletteLut(stops) };
    const a = (p.colorAngle ?? 45) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2; // reaches the corners
    const gradient = g.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half);
    for (const [pos, color] of stops)
        gradient.addColorStop(pos, color);
    return { style: gradient };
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
    // p.cx / p.cy: optional centre (the gallery thumbnails draw on their own small canvas)
    return { x: p.scale * x + (p.cx ?? cw / 2), y: p.scale * y + (p.cy ?? plotH / 2) };
}

// Paints a whole curve on context g, centred in a square of S pixels, as the main canvas
// (`mainSize` pixels wide) would show it, scaled by S / mainSize. Curves with more than
// `maxPoints` points are sampled more coarsely (but still go all the way round).
// `boost` thickens lines and dots (thumbnails are small). Returns true if it had to coarsen.
function paintCurve(g, params, S, mainSize, { maxPoints = 60000, boost = 1 } = {}) {
    const k = S / mainSize; // real pixels -> target pixels
    const p = { ...params, cx: S / 2, cy: S / 2 };
    p.rings = ringsOf(p);
    const total = p.rings.reduce((sum, ring) => sum + ringExtent(ring, p.ratio), 0);
    const maxTotal = mainSize / 2 - p.dotSize;
    p.scale = (p.fit && total > maxTotal ? maxTotal / total : 1) * k;
    const coarse = pointCount(p) > maxPoints;
    if (coarse)
        p.step = p.turns * TWO_PI / maxPoints;
    const n = pointCount(p);

    const paint = makePaint(g, p, S, S);
    const setStyle = style => { g.strokeStyle = g.fillStyle = style; };
    if (paint.style)
        setStyle(paint.style);
    const w = Math.max(boost > 1 ? 1 : 0.5, p.dotSize * k * boost);
    g.lineWidth = w;

    // In "curve" mode the path is painted in runs, one per palette colour.
    const paintPath = () => { if (p.putDots) g.fill(); else g.stroke(); };
    let bucket = -1, prev = null;
    g.beginPath();
    for (let i = 0; i <= n; i++) {
        const pt = pointAt(p, i);
        if (paint.lut) {
            const b = bucketOf(i, n);
            if (b !== bucket) {
                if (i) {
                    paintPath();
                    g.beginPath();
                    if (!p.putDots) g.moveTo(prev.x, prev.y);
                }
                setStyle(paint.lut[b]);
                bucket = b;
            }
        }
        if (p.putDots) { g.moveTo(pt.x + w / 2, pt.y); g.arc(pt.x, pt.y, w / 2, 0, TWO_PI); }
        else if (i) g.lineTo(pt.x, pt.y);
        else g.moveTo(pt.x, pt.y);
        prev = pt;
    }
    paintPath();
    return coarse;
}
