"use strict";

// The maths of a curve (points of the rings) and paintCurve(), which draws a whole curve at once
// on any 2D context (gallery thumbnails and the live preview). The main drawing is chunked: render.js.

const MAX_POINTS = 5000000; // cap on points per drawing
const TWO_PI = 2 * Math.PI;
const MAX_RINGS = 50; // most rings a curve can have
const MAX_SMOOTH_ANGLE = 0.5;
const MAX_PERSPECTIVE = 0.9; // the camera stays outside the curve // largest angle between samples that still follows the curve

// Colours. A curve is coloured by a list of stops [[position 0..1, CSS colour], ...] (sorted)
// in one of three modes: "gradient" (a linear gradient across the canvas at colorAngle degrees),
// "curve" (the colour follows the progress along the curve) or "solid" (the first stop only).
const COLOR_MODES = ["gradient", "curve", "solid"];
const GRADIENT_TYPES = ["linear", "reflected", "radial", "angular"];
const MAX_STOPS = 8;
const COLOR_STEPS = 256; // "curve" mode uses this many palette colours, one run of points each
const DEFAULT_STOPS = [[0, "#ff3df0"], [0.5, "#ffe14d"], [1, "#ff4d4d"]];
const colorParser = document.createElement("canvas").getContext("2d");
const pixelProbe = (() => { const c = document.createElement("canvas"); c.width = c.height = 1; return c.getContext("2d", { willReadFrequently: true }); })();

// CSS colour -> [r, g, b, a] (r, g, b: 0..255; a: 0..1)
function parseColor(text) {
    colorParser.fillStyle = "#000";
    colorParser.fillStyle = text.trim();
    const c = colorParser.fillStyle; // "#rrggbb", or "rgba(...)" when translucent
    if (c[0] === "#")
        return [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)).concat(1);
    if (/^rgba?\(/.test(c)) {
        const m = c.match(/[\d.]+/g).map(Number);
        return [m[0], m[1], m[2], m[3] ?? 1];
    }
    // oklch(), lab(), color() ... come back as written: let the canvas convert them to pixels
    pixelProbe.clearRect(0, 0, 1, 1);
    pixelProbe.fillStyle = c;
    pixelProbe.fillRect(0, 0, 1, 1);
    const d = pixelProbe.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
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

// COLOR_STEPS colours that run over the stops from the first to the last and back again, so the
// end of the curve has the colour of its start and the two merge without a visible seam.
function paletteLut(stops) {
    const parsed = stops.map(([p, c]) => [p, parseColor(c)]);
    return Array.from({ length: COLOR_STEPS }, (_, k) => {
        const u = k / (COLOR_STEPS - 1);
        return colorCss(mixStops(parsed, 1 - Math.abs(1 - 2 * u)));
    });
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
    // The gradient spans the curve itself (not the whole canvas), so all of its colours get used.
    // "linear": along colorAngle; "reflected": the same, mirrored about the centre line;
    // "radial": from the centre out to the farthest point; "angular": around the centre, starting
    // at colorAngle (mirrored, so it has no seam).
    const type = p.gradType || "linear";
    const a = (p.colorAngle ?? 45) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    const pts = samplePoints(p);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, lo = Infinity, hi = -Infinity;
    for (const { x, y } of pts) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        const t = x * dx + y * dy;
        lo = Math.min(lo, t); hi = Math.max(hi, t);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (!(hi > lo)) { lo -= 1; hi += 1; } // a single point
    let gradient, list = stops;
    if (type === "radial") {
        const r = Math.max(1, ...pts.map(({ x, y }) => Math.hypot(x - cx, y - cy)));
        gradient = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    } else if (type === "angular" && g.createConicGradient)
        gradient = g.createConicGradient(a, cx, cy);
    else
        gradient = g.createLinearGradient(lo * dx, lo * dy, hi * dx, hi * dy);
    if (type === "reflected" || type === "angular")
        list = [...stops.map(([pos, c]) => [pos / 2, c]), ...stops.slice().reverse().map(([pos, c]) => [1 - pos / 2, c])];
    for (const [pos, color] of list)
        gradient.addColorStop(pos, color);
    return { style: gradient };
}

// Up to ~4000 evenly spread points of the curve, to measure where it goes.
function samplePoints(p) {
    const n = pointCount(p), stride = Math.max(1, Math.floor(n / 4000)), pts = [];
    for (let i = 0; i <= n; i += stride)
        pts.push(pointAt(p, i));
    pts.push(pointAt(p, n));
    return pts;
}

// Number of steps in a drawing. Both modes draw points i = 0..pointCount (inclusive).
function pointCount(p) {
    return Math.ceil(p.turns * TWO_PI / p.step);
}

// 3x3 rotation matrices (row-major arrays of rows), angles in degrees.
const rotX = d => { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
const rotY = d => { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const matMul = (A, B) => A.map(row => [0, 1, 2].map(j => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));

// The rings of a curve: ring k has radius r, rotates at `speed` times the base angle
// and has the given shape. Ring 1 is the base ring (speed 1). Params from before the rings
// list (r1..r3, s1, s2, shape1..3, e.g. saved gallery items) are read as three rings.
// 3D: a ring turns in a plane tilted by tiltX then tiltY degrees (0, 0 = the screen plane), and the
// whole curve is then turned by the view angles p.viewX, p.viewY and seen from the front (orthographic).
// Each ring gets `m` = [mxx, mxy, myx, myy, mzx, mzy], how its in-plane point (x, y) lands on the screen
// (and how far toward the viewer: z), and `turned` when any rotation applies (the ring can then reach
// farther than along its axes). Perspective p.perspective (0 = none, at most MAX_PERSPECTIVE): the camera
// sits T / perspective in front of the centre, T = the sum of the ring reaches, so a point at depth z
// is magnified by 1 / (1 - perspective * z / T); `persp` and `invT` carry that to pointAt.
function ringsOf(p) {
    // `ratio` (height / width) only matters for ellipses and rectangles; older params had one for all rings
    const ratio = g => +(g.ratio ?? p.ratio ?? 0.5);
    let list = Array.isArray(p.rings)
        ? p.rings.map((g, k) => ({ r: +g.r, speed: k ? +g.speed : 1, shape: g.shape, ratio: ratio(g), tiltX: +g.tiltX || 0, tiltY: +g.tiltY || 0, n: k + 1, off: g.off === true, follow: g.follow === true, followSpeed: g.followSpeed !== "" && g.followSpeed != null && Number.isFinite(+g.followSpeed) ? +g.followSpeed : null }))
        : [
            { r: p.r1, speed: 1, shape: p.shape1, ratio: ratio({}) },
            { r: p.r2, speed: p.s1, shape: p.shape2, ratio: ratio({}) },
            { r: p.r3, speed: p.s2, shape: p.shape3, ratio: ratio({}) },
        ].map((g, k) => ({ ...g, tiltX: 0, tiltY: 0, n: k + 1 }));
    list = list.filter(g => !g.off); // a ring that is switched off is left out; the others keep their own speed and number `n`
    const viewX = +p.viewX || 0, viewY = +p.viewY || 0;
    const view = matMul(rotX(viewX), rotY(viewY));
    const persp = Math.min(MAX_PERSPECTIVE, Math.max(0, +p.perspective || 0));
    const invT = 1 / Math.max(1e-9, list.reduce((sum, ring) => sum + ringReach(ring), 0));
    list.forEach((ring, k) => {
        const T = matMul(rotY(ring.tiltY), rotX(ring.tiltX));
        const M = matMul(view, T);
        ring.m = [M[0][0], M[0][1], M[1][0], M[1][1], M[2][0], M[2][1]];
        // "Tilt follows path": the tilt turns about the screen axis with the ring it sits on (the one before it),
        // so the tilted plane precesses instead of staying fixed. Needs a ring before it and a tilt.
        ring.follow = ring.follow && k > 0 && !!(ring.tiltX || ring.tiltY);
        if (ring.follow) {
            ring.parentSpeed = ring.followSpeed ?? list[k - 1].speed; // auto (no followSpeed): the speed of the ring before it
            ring.view = view;
            ring.tilt = T;
        }
        ring.turned = !!(viewX || viewY || ring.tiltX || ring.tiltY);
        ring.persp = persp;
        ring.invT = invT;
        ring.depthCue = !!p.depthCue;
    });
    return list;
}

// Point on a unit shape at angle a (a is a continuous parameter, so the point moves
// smoothly and at a uniform rate in a).
function shapePoint(shape, a, ratio) {
    const cos = Math.cos(a), sin = Math.sin(a);
    if (shape === "square" || shape === "rectangle") {
        const m = Math.max(Math.abs(cos), Math.abs(sin)); // 1 / the square's scale at this angle
        return { x: cos / m, y: (shape === "rectangle" ? ratio : 1) * sin / m };
    }
    if (shape === "ellipse")
        return { x: cos, y: ratio * sin };
    return { x: cos, y: sin };
}

// The farthest a ring's tip gets from its centre, in any direction.
function ringReach(ring) {
    return ring.r * (ring.shape === "square" ? Math.SQRT2 : ring.shape === "rectangle" ? Math.hypot(1, ring.ratio)
        : ring.shape === "ellipse" ? Math.max(1, ring.ratio) : 1);
}

// How far a ring reaches from its centre along either axis.
function ringExtent(ring) {
    if (ring.turned) // anywhere on the shape can end up along an axis; perspective magnifies what is near (about, not at worst)
        return ringReach(ring) / (1 - ring.persp / 2);
    return ring.r * (ring.shape === "ellipse" || ring.shape === "rectangle" ? Math.max(1, ring.ratio) : 1);
}

function pointAt(p, i) {
    const a = i * p.step;
    let x = 0, y = 0, z = 0;
    for (const ring of p.rings) {
        const s = shapePoint(ring.shape, a * ring.speed, ring.ratio);
        let m = ring.m;
        if (ring.follow) {
            // view * Rz(theta) * tilt, first two columns: turn the view's x and y columns by theta, then mix by the tilt
            const th = a * ring.parentSpeed, c = Math.cos(th), sn = Math.sin(th), V = ring.view, T = ring.tilt;
            m = [0, 0, 0, 0, 0, 0];
            for (let row = 0; row < 3; row++) {
                const a0 = c * V[row][0] + sn * V[row][1], a1 = -sn * V[row][0] + c * V[row][1], a2 = V[row][2];
                m[row * 2] = T[0][0] * a0 + T[1][0] * a1 + T[2][0] * a2;
                m[row * 2 + 1] = T[0][1] * a0 + T[1][1] * a1 + T[2][1] * a2;
            }
        }
        x +=ring.r * (m[0] * s.x + m[1] * s.y);
        y += ring.r * (m[2] * s.x + m[3] * s.y);
        z += ring.r * (m[4] * s.x + m[5] * s.y);
    }
    const r0 = p.rings[0];
    const f = r0.persp ? 1 / (1 - r0.persp * z * r0.invT) : 1; // perspective magnification
    // p.cx / p.cy: optional centre (the gallery thumbnails draw on their own small canvas)
    // d: depth, -1 (far) .. 1 (near), for the depth cue
    return { x: p.scale * x * f + (p.cx ?? cw / 2), y: p.scale * y * f + (p.cy ?? plotH / 2), d: z * r0.invT };
}

// Depth cue: draws one segment (last -> pt) or one dot at pt, fainter and thinner the farther away it is.
// `w` is the normal width; the fill / stroke style is set by the caller.
function drawCued(g, last, pt, w, dots) {
    const near = (pt.d + 1) / 2; // 0 far .. 1 near
    const lw = w * (0.5 + near);
    g.globalAlpha = 0.2 + 0.8 * near;
    g.beginPath();
    if (dots) {
        g.arc(pt.x, pt.y, lw / 2, 0, TWO_PI);
        g.fill();
    } else if (last) {
        g.moveTo(last.x, last.y);
        g.lineTo(pt.x, pt.y);
        g.lineWidth = lw;
        g.stroke();
    }
    g.globalAlpha = 1;
}

// Paints a whole curve on context g, centred in a square of S pixels, as the main canvas
// (`mainSize` pixels wide) would show it, scaled by S / mainSize. Curves with more than
// `maxPoints` points are sampled more coarsely (but still go all the way round).
// `boost` thickens lines and dots (thumbnails are small). `fraction`: paint only that first part of the curve.
// Returns true if it had to coarsen.
function paintCurve(g, params, S, mainSize, { maxPoints = 60000, boost = 1, view = null, fraction = 1 } = {}) {
    const k = S / mainSize; // real pixels -> target pixels
    const p = { ...params, cx: S / 2 + (view ? view.ox * k : 0), cy: S / 2 + (view ? view.oy * k : 0) }; // `view`: the zoom and pan of the main canvas
    p.rings = ringsOf(p);
    const total = p.rings.reduce((sum, ring) => sum + ringExtent(ring), 0);
    const maxTotal = Math.max(1, mainSize / 2 - p.dotSize);
    p.scale = (p.fit && total > maxTotal ? maxTotal / total : 1) * k * (view ? view.zoom : 1);
    const coarse = pointCount(p) > maxPoints;
    if (coarse)
        p.step = p.turns * TWO_PI / maxPoints;
    const n = pointCount(p);
    const shown = Math.round(fraction * (n + 1)); // points 0..shown-1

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
    for (let i = 0; i < shown; i++) {
        const pt = pointAt(p, i);
        if (p.depthCue) { // one stroke per segment
            if (paint.lut) {
                const b = bucketOf(i, n);
                if (b !== bucket) { setStyle(paint.lut[b]); bucket = b; }
            }
            drawCued(g, prev, pt, w, p.putDots);
            prev = pt;
            continue;
        }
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
