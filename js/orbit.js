"use strict";

// Orbit mode: dragging on the canvas turns the 3D view (View X / View Y in the form). While you drag
// the curve is shown on the preview layer (fast, up to 60,000 points); when you let go it is drawn
// properly, as a static Draw New that replaces the current History entry instead of adding one.
// Shift-drag still pans a zoomed picture, two fingers still pinch.

const ORBIT_DEGREES_PER_PIXEL = 0.5;
const orbitBtn = document.getElementById("orbitBtn");
const viewXInput = document.getElementById("txtViewX");
const viewYInput = document.getElementById("txtViewY");
let orbitOn = false;
let orbitDrag = null; // { id, x, y } while a drag is going on
let orbitFrame = 0;

function setOrbit(on) {
    orbitOn = on;
    orbitBtn.setAttribute("aria-pressed", on);
    wrapEl.classList.toggle("orbiting", on);
}

orbitBtn.addEventListener("click", () => setOrbit(!orbitOn));
document.addEventListener("keydown", e => {
    if ((e.key === "o" || e.key === "O") && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !e.target.closest("input, select, textarea, button, a, dialog[open]"))
        setOrbit(!orbitOn);
});

const wrapAngle = a => ((a + 180) % 360 + 360) % 360 - 180;
const fmt = a => +wrapAngle(a).toFixed(1);

wrapEl.addEventListener("pointerdown", e => {
    if (!orbitOn || e.shiftKey || e.button !== 0 || e.target.closest("button") || orbitDrag)
        return;
    stopAnimation(); // its next points would be drawn with the old view
    orbitDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    wrapEl.setPointerCapture(e.pointerId);
});

wrapEl.addEventListener("pointermove", e => {
    if (!orbitDrag || e.pointerId !== orbitDrag.id)
        return;
    if (pointers.size > 1) // a second finger: that is a pinch
        return endOrbit(e, false);
    const dx = e.clientX - orbitDrag.x, dy = e.clientY - orbitDrag.y;
    orbitDrag.x = e.clientX; orbitDrag.y = e.clientY;
    if (!dx && !dy)
        return;
    // dragging right brings the near side to the right; dragging down, down
    viewYInput.value = fmt((+viewYInput.value || 0) + dx * ORBIT_DEGREES_PER_PIXEL);
    viewXInput.value = fmt((+viewXInput.value || 0) - dy * ORBIT_DEGREES_PER_PIXEL);
    orbitDrag.moved = true;
    sync(); // the sliders
    if (!orbitFrame)
        orbitFrame = requestAnimationFrame(() => { orbitFrame = 0; if (orbitDrag) renderPreview(); });
});

// Lets go: draw the result properly (unless the drag was cancelled or nothing moved).
function endOrbit(e, redraw = true) {
    if (!orbitDrag || e.pointerId !== orbitDrag.id)
        return;
    const moved = orbitDrag.moved;
    orbitDrag = null;
    cancelAnimationFrame(orbitFrame);
    orbitFrame = 0;
    if (!moved)
        return;
    if (!redraw) // cancelled: show the last real picture again
        return hidePreview();
    undoing = true; // do not add a History entry for every turn of the view
    try { draw(true, true); } finally { undoing = false; }
    const entry = randomHistory[historyPos];
    if (entry) {
        entry.params = getParams();
        delete entry.thumb;
    }
}
wrapEl.addEventListener("pointerup", e => endOrbit(e));
wrapEl.addEventListener("pointercancel", e => endOrbit(e, false));
