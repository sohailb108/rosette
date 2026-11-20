// Turning the 3D view by hand (View X / View Y in the form):
//  - mouse or pen: dragging on the canvas orbits; Shift-drag or right-drag pans (zoom.js);
//  - touch: two fingers pinch to zoom and move together to orbit (one finger pans when zoomed; otherwise it does nothing: the page does not scroll).
// While you drag the curve is shown on the preview layer (fast, up to 60,000 points); when you let go it is
// drawn properly, as a static clear draw that replaces the current History entry instead of adding one.
// Clicking the axis guide (gizmo.js) turns the view back to the front.

const ORBIT_DEGREES_PER_PIXEL = 0.5;
const viewXInput = document.getElementById("txtViewX");
const viewYInput = document.getElementById("txtViewY");
let orbitDrag = null; // { id, x, y, moved } while a mouse drag is going on
let orbitFrame = 0;
let gestureOn = false; // a two-finger gesture is going on

const wrapAngle = a => ((a + 180) % 360 + 360) % 360 - 180;
const fmt = a => +wrapAngle(a).toFixed(1);

// Turns the view as a drag of (dx, dy) pixels would and shows the result on the preview layer.
function turnView(dx, dy) {
    // dragging right brings the near side to the right; dragging down, down
    viewYInput.value = fmt((+viewYInput.value || 0) + dx * ORBIT_DEGREES_PER_PIXEL);
    viewXInput.value = fmt((+viewXInput.value || 0) - dy * ORBIT_DEGREES_PER_PIXEL);
    sync(); // the sliders and the axis guide
    if (!orbitFrame)
        orbitFrame = requestAnimationFrame(() => { orbitFrame = 0; if (orbitDrag || gestureOn) renderPreview(); });
}

wrapEl.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" || e.shiftKey || e.button !== 0 || e.target.closest("button") || orbitDrag)
        return;
    stopSpin();
    stopAnimation(); // its next points would be drawn with the old view
    orbitDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    wrapEl.setPointerCapture(e.pointerId);
});

wrapEl.addEventListener("pointermove", e => {
    if (!orbitDrag || e.pointerId !== orbitDrag.id)
        return;
    const k = screenScale(); // canvas pixels, not screen pixels (the picture may be shrunk)
    const dx = (e.clientX - orbitDrag.x) / k, dy = (e.clientY - orbitDrag.y) / k;
    orbitDrag.x = e.clientX; orbitDrag.y = e.clientY;
    if (!dx && !dy)
        return;
    orbitDrag.moved = true;
    turnView(dx, dy);
});

// Two fingers (zoom.js calls this): zoom by z around (mx, my) and orbit by the movement (dx, dy) of their midpoint.
function viewGesture(dx, dy, z, mx, my) {
    if (!gestureOn) {
        gestureOn = true;
        stopSpin();
        stopAnimation();
    }
    const f = z / view.zoom;
    const limit = z * cw / 2; // the picture's centre stays on the canvas
    view.ox = Math.max(-limit, Math.min(limit, mx - (mx - view.ox) * f));
    view.oy = Math.max(-limit, Math.min(limit, my - (my - view.oy) * f));
    view.zoom = z;
    if (z === 1) view.ox = view.oy = 0;
    updateZoomUI();
    turnView(dx, dy);
}

function endGesture() {
    if (!gestureOn)
        return;
    gestureOn = false;
    cancelAnimationFrame(orbitFrame);
    orbitFrame = 0;
    commitView();
}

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
    commitView();
}

// Draws the curve properly with the View fields as they are now.
function commitView() {
    undoing = true; // do not add a History entry for every turn of the view
    try { draw(true, true); } finally { undoing = false; }
    const entry = randomHistory[historyPos];
    if (entry) {
        entry.params = getParams();
        delete entry.thumb;
    }
}

// Back to the front view (a click on the axis guide).
function resetOrbitView() {
    stopSpin(false);
    if (!+viewXInput.value && !+viewYInput.value)
        return;
    stopAnimation();
    viewXInput.value = viewYInput.value = 0;
    sync(); // the sliders and the axis guide
    commitView();
}
wrapEl.addEventListener("pointerup", e => endOrbit(e));
wrapEl.addEventListener("pointercancel", e => endOrbit(e, false));
