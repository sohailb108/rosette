"use strict";

// Randomize: a random closed curve with random colors, drawn at once.
// History: the settings of every clear draw (Randomize included) are kept, up to HISTORY_MAX,
// as { params, thumb } (the thumbnail is made when the History list needs it). historyPos is
// the picture on the canvas; the History list moves it, and nothing is deleted by that.
// A clear draw after going back adds a new entry at the end.

const DENSE_SHARE = 0.75; // how many random curves are the dense kind
const THREED_SHARE = 0.35; // how many random curves are tilted in 3D (the rest stay flat)
const HISTORY_MAX = 1000; // a few hundred bytes each, so memory is no concern
const randomHistory = [];
let historyPos = -1;
let undoing = false; // set while a History pick redraws, so that the redraw is not recorded again
const historyBtn = document.getElementById("historyBtn");

const rnd = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rnd(a, b + 1));
const pick = list => list[randInt(0, list.length - 1)];

// A ring (not the first) chained after one of radius `prevR`: smaller, with a whole-number speed.
function randomRing(prevR) {
    return {
        r: Math.round(Math.max(prevR || 0, 60) * rnd(0.25, 0.6)), // never tiny, even after many rings
        shape: Math.random() < 0.85 ? "circle" : pick(["square", "rectangle", "ellipse"]),
        speed: pick([-1, 1]) * randInt(2, 12),
        ratio: +rnd(0.3, 2).toFixed(2),
    };
}

// 2-4 chained rings with whole-number speeds, so the curve closes after one turn.
function randomRings() {
    const count = pick([2, 3, 3, 4]);
    const rings = [{ r: randInt(120, 220), shape: "circle", speed: 1, ratio: 0.5 }];
    for (let k = 1; k < count; k++)
        rings.push(randomRing(rings[k - 1].r));
    return { rings, turns: 1 };
}

// A dense curve, like the denser gallery presets: 3 rings of decreasing size, one or two of them
// with a speed a little off a whole number (7.05), so every turn lands slightly rotated from the
// last and the lines fan out into a net. It closes after `turns` = the denominator of the fractions.
function randomDenseRings() {
    const turns = pick([5, 10, 20]);
    const speed = (min, max, fractional) => pick([-1, 1]) * (randInt(min, max) + (fractional ? randInt(1, turns - 1) / turns : 0));
    const r1 = randInt(190, 230);
    const rings = [
        { r: r1, shape: Math.random() < 0.15 ? "square" : "circle", speed: 1, ratio: 0.5 },
        { r: Math.round(r1 * rnd(0.5, 0.9)), shape: "circle", speed: Math.abs(speed(2, 13, true)), ratio: 0.5 },
        { r: Math.round(r1 * rnd(0.25, 0.5)), shape: "circle", speed: -Math.abs(speed(7, 25, Math.random() < 0.5)), ratio: 0.5 },
    ];
    return { rings, turns };
}

// Random 3D that reads as a viewing angle, not noise: 1-2 inner rings tilted on one axis each (never
// close to edge-on, even with the view angle added), a modest view angle and some perspective (depth cue stays off: it is slow).
// Ring 1 stays flat. Edits `p` (its rings, view and perspective).
function randomize3D(p, dense) {
    const sign = () => pick([-1, 1]);
    if (!dense) // angular rings turn scraggly when tilted; the dense ones average out
        p.rings.forEach(g => { g.shape = "circle"; });
    const viewX = sign() * rnd(15, 35), viewY = sign() * rnd(10, 40);
    const inner = p.rings.slice(1).sort(() => Math.random() - 0.5).slice(0, pick([1, 1, 2]));
    for (const ring of inner) {
        const axis = pick(["tiltX", "tiltY"]);
        const view = Math.abs(axis === "tiltX" ? viewX : viewY);
        const max = Math.max(25, Math.min(65, 80 - view)); // tilt + view stays under 80 degrees
        ring[axis] = Math.round(sign() * rnd(25, max));
        ring.follow = true;
    }
    p.viewX = Math.round(viewX);
    p.viewY = Math.round(viewY);
    p.perspective = +rnd(0.3, 0.6).toFixed(2);
}

function updateHistoryButton() {
    historyBtn.disabled = !randomHistory.length;
}

// The picture a set of params draws: the animation speed does not change it.
const pictureKey = p => JSON.stringify({ ...p, pointsPerFrame: 0 });

// Remember the settings of a picture drawn on a clear canvas (unless they draw the same picture as
// the current entry; a changed animation speed only updates that entry).
function recordDrawn(p = getParams()) {
    const cur = randomHistory[historyPos];
    if (cur && pictureKey(cur.params) === pictureKey(p)) {
        cur.params = p;
        return;
    }
    randomHistory.push({ params: p });
    if (randomHistory.length > HISTORY_MAX)
        randomHistory.shift();
    historyPos = randomHistory.length - 1;
    updateHistoryButton();
}

function randomize() {
    resetView(); // a new curve starts unzoomed
    recordDrawn(); // settings edited since the last draw are not lost either

    const p = getParams();
    const dense = Math.random() < DENSE_SHARE;
    const { rings, turns } = dense ? randomDenseRings() : randomRings();
    p.rings = rings;
    const fastest = Math.max(1, ...rings.map(g => Math.abs(g.speed)));
    p.turns = turns;
    p.step = +((dense ? 0.02 : 0.03) / fastest).toPrecision(2); // about 0.03 rad per point (0.02 when dense) for the fastest ring: smooth
    p.fit = true;
    p.rings.forEach(g => { g.tiltX = g.tiltY = 0; });
    p.viewX = p.viewY = p.perspective = 0; // not what the last picture had
    p.depthCue = false;
    if (dense) { // thin connected lines (they make the net visible), and enough points per frame to finish in a few seconds
        p.putDots = false;
        p.dotSize = Math.min(p.dotSize, 1);
        p.pointsPerFrame = Math.max(p.pointsPerFrame, Math.ceil(pointCount(p) / 300));
    }
    if (Math.random() < THREED_SHARE)
        randomize3D(p, dense);
    applyParams(p);
    document.getElementById("colorShuffle").click(); // random colors (a random solid color in solid mode)
    draw(true);
}

// Reset: a clean start, two simple rings drawn at once. Stops a running animation and goes back to the
// whole picture and the front view. The Draw settings (width, dots, animation, caption, fit) are kept.
const RESET_RINGS = [
    { r: 150, shape: "circle", speed: 1, ratio: 0.5, tiltX: 0, tiltY: 0 },
    { r: 60, shape: "circle", speed: 7, ratio: 0.5, tiltX: 0, tiltY: 0 },
];

function resetAll() {
    stopSpin(false); // back to the front view
    stopAnimation();
    resetView();
    recordDrawn(); // settings edited since the last draw are not lost
    const p = getParams();
    Object.assign(p, {
        rings: RESET_RINGS.map(g => ({ ...g })),
        turns: 1, step: 0.005,
        stops: DEFAULT_STOPS.map(s => [...s]), colorMode: "gradient", gradType: "radial", colorAngle: 45,
        viewX: 0, viewY: 0, perspective: 0, depthCue: false,
    });
    applyParams(p);
    sync(); // sliders and the axis guide
    draw(true);
}

// Back to history entry i: its settings are applied and drawn.
function goToHistory(i) {
    if (!randomHistory[i])
        return;
    historyPos = i;
    updateHistoryButton();
    resetView();
    applyParams(randomHistory[i].params);
    undoing = true;
    try { draw(true); } finally { undoing = false; }
}
