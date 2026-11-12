"use strict";

// The maths of a curve: points of the rings, no drawing.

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
