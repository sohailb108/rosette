"use strict";

// Randomize: a random closed curve with random colors, drawn at once. The settings from before
// each Randomize are kept (up to HISTORY_MAX), and Undo brings the last one back.

const HISTORY_MAX = 30;
const randomHistory = [];
const undoBtn = document.getElementById("undoBtn");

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
    return rings;
}

function updateUndoButton() {
    undoBtn.disabled = !randomHistory.length;
}

function randomize() {
    randomHistory.push(getParams());
    if (randomHistory.length > HISTORY_MAX)
        randomHistory.shift();
    updateUndoButton();

    const p = getParams();
    p.rings = randomRings();
    const fastest = Math.max(1, ...p.rings.map(g => Math.abs(g.speed)));
    p.turns = 1;
    p.step = +(0.03 / fastest).toPrecision(2); // about 0.03 rad per point for the fastest ring: smooth
    p.fit = true;
    applyParams(p);
    document.getElementById("colorShuffle").click(); // random colors (a random solid color in solid mode)
    draw(true);
}

function undoRandomize() {
    const p = randomHistory.pop();
    updateUndoButton();
    if (!p)
        return;
    applyParams(p);
    draw(true);
}
