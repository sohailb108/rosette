"use strict";

// Randomize: a random closed curve with random colors, drawn at once.
// History: the settings of every Draw New (Randomize included) are kept, up to HISTORY_MAX,
// as { params, thumb } (the thumbnail is made when the History list needs it). historyPos is
// the picture on the canvas; Undo and the History list move it, and nothing is deleted by that.
// A Draw New after going back adds a new entry at the end.

const HISTORY_MAX = 1000; // a few hundred bytes each, so memory is no concern
const randomHistory = [];
let historyPos = -1;
let undoing = false; // set while Undo redraws, so that the redraw is not recorded again
const undoBtn = document.getElementById("undoBtn");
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
    return rings;
}

function updateUndoButton() {
    undoBtn.disabled = historyPos < 1;
    historyBtn.disabled = !randomHistory.length;
}

// Remember the settings of a picture drawn with Draw New (unless they equal the current entry).
function recordDrawn(p = getParams()) {
    const cur = randomHistory[historyPos];
    if (cur && JSON.stringify(cur.params) === JSON.stringify(p))
        return;
    randomHistory.push({ params: p });
    if (randomHistory.length > HISTORY_MAX)
        randomHistory.shift();
    historyPos = randomHistory.length - 1;
    updateUndoButton();
}

function randomize() {
    recordDrawn(); // settings edited since the last Draw New are not lost either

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

// Back to history entry i: its settings are applied and drawn.
function goToHistory(i) {
    if (!randomHistory[i])
        return;
    historyPos = i;
    updateUndoButton();
    applyParams(randomHistory[i].params);
    undoing = true;
    try { draw(true); } finally { undoing = false; }
}

function undoRandomize() {
    if (historyPos > 0)
        goToHistory(historyPos - 1);
}
