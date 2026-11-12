"use strict";

// The maths of a curve (points of the rings) and paintCurve(), which draws a whole curve at once
// on any 2D context (gallery thumbnails and the live preview). The main drawing is chunked: render.js.

const MAX_POINTS = 5000000; // cap on points per drawing
const TWO_PI = 2 * Math.PI;
const MAX_SMOOTH_ANGLE = 0.5; // largest angle between samples that still follows the curve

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

    const gradient = g.createLinearGradient(0, 0, S, S);
    gradient.addColorStop(0, p.color1);
    gradient.addColorStop(0.5, p.color2);
    gradient.addColorStop(1, p.color3);
    g.strokeStyle = g.fillStyle = gradient;
    const w = Math.max(boost > 1 ? 1 : 0.5, p.dotSize * k * boost);
    g.lineWidth = w;

    g.beginPath();
    for (let i = 0; i <= n; i++) {
        const pt = pointAt(p, i);
        if (p.putDots) { g.moveTo(pt.x + w / 2, pt.y); g.arc(pt.x, pt.y, w / 2, 0, TWO_PI); }
        else if (i) g.lineTo(pt.x, pt.y);
        else g.moveTo(pt.x, pt.y);
    }
    if (p.putDots) g.fill(); else g.stroke();
    return coarse;
}
