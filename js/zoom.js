"use strict";

// Zoom and pan of the picture. The curve is maths, so a zoom is a redraw at a larger scale
// (curve.scale * zoom, centred at the canvas centre + pan) and stays sharp. While you zoom, the
// picture on the canvas is stretched at once (blurry) and the real redraw follows when you pause.
// The view is not part of a curve's settings: saved curves, links and presets never contain it.

const ZOOM_MAX = 40;
const ZOOM_BUTTON_STEP = 2;
const ZOOM_REDRAW_DELAY = 120; // ms after the last change
const view = { zoom: 1, ox: 0, oy: 0 }; // ox, oy: pan, in canvas pixels, from the centre
let stretch = null; // { canvas, view }: the picture as it was when the change began
let redrawTimer = 0;

const zoomInBtn = document.getElementById("zoomInBtn");
const zoomOutBtn = document.getElementById("zoomOutBtn");
const zoomResetBtn = document.getElementById("zoomResetBtn");

// Puts the view on a curve about to be drawn.
function applyView(curve) {
    curve.scale = (curve.fitScale ?? curve.scale) * view.zoom;
    curve.cx = cw / 2 + view.ox;
    curve.cy = plotH / 2 + view.oy;
}

function zoomNote() {
    return view.zoom > 1 ? `, zoom ${+view.zoom.toFixed(2)}×` : "";
}

function updateZoomUI() {
    const zoomed = view.zoom > 1;
    wrapEl.classList.toggle("zoomed", zoomed);
    zoomOutBtn.disabled = !zoomed;
    zoomInBtn.disabled = view.zoom >= ZOOM_MAX;
    zoomResetBtn.classList.toggle("hidden", !zoomed && !view.ox && !view.oy); // also when only panned
    zoomResetBtn.textContent = +view.zoom.toFixed(view.zoom < 10 ? 1 : 0) + "×";
}

// A new curve (Randomize, History, gallery) or a new canvas size: back to the whole picture.
function resetView() {
    clearTimeout(redrawTimer);
    redrawTimer = 0;
    stretch = null;
    view.zoom = 1; view.ox = view.oy = 0;
    updateZoomUI();
}

// Changes the view with `change()` and shows the result: a stretched copy of the picture now,
// the real redraw a moment later.
function changeView(change) {
    stopAnimation(); // its next points would be drawn with the old view
    hidePreview();
    if (layers.length && !stretch) {
        const c = document.createElement("canvas");
        c.width = canvas.width;
        c.height = canvas.height;
        c.getContext("2d").drawImage(canvas, 0, 0);
        stretch = { canvas: c, view: { ...view } };
    }
    change();
    const limit = view.zoom * cw / 2; // the picture's centre stays on the canvas
    view.ox = Math.max(-limit, Math.min(limit, view.ox));
    view.oy = Math.max(-limit, Math.min(limit, view.oy));
    updateZoomUI();
    if (!layers.length)
        return;
    showStretched();
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(() => { redrawTimer = 0; stretch = null; redrawAll(); }, ZOOM_REDRAW_DELAY);
}

function showStretched() {
    const from = stretch.view, k = view.zoom / from.zoom;
    ctx.save(); // inside the plot clip (canvas.js)
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, cw, plotH);
    ctx.translate(cw / 2 + view.ox - k * (cw / 2 + from.ox), plotH / 2 + view.oy - k * (plotH / 2 + from.oy));
    ctx.scale(k, k);
    const dpr = canvas.width / cw;
    ctx.drawImage(stretch.canvas, 0, 0, cw * dpr, plotH * dpr, 0, 0, cw, plotH);
    ctx.restore();
}

// Zoom by `factor` keeping the point (mx, my), measured from the canvas centre, where it is.
function zoomAround(factor, mx = 0, my = 0) {
    const z = Math.max(1, Math.min(ZOOM_MAX, view.zoom * factor));
    if (z === view.zoom)
        return;
    changeView(() => {
        const f = z / view.zoom;
        view.ox = mx - (mx - view.ox) * f;
        view.oy = my - (my - view.oy) * f;
        view.zoom = z;
    });
}
const zoomBy = factor => zoomAround(factor);
function zoomTo(z) {
    if (z === 1 && (view.zoom > 1 || view.ox || view.oy))
        changeView(() => { view.zoom = 1; view.ox = view.oy = 0; });
}

// Mouse wheel / trackpad pinch: zoom at the pointer. Shift- or right-drag: pan. Two fingers: pinch zooms and moving them orbits.
// On a phone the picture is shrunk with a CSS transform while the settings sheet covers part of it (sheet.js):
// screen distances are divided by this scale to get canvas pixels.
const screenScale = () => canvas.getBoundingClientRect().width / canvas.offsetWidth || 1; // the border scales too, so this is the CSS shrink only
function canvasPoint(e) {
    const r = canvas.getBoundingClientRect(), k = screenScale();
    return { x: (e.clientX - r.left) / k - canvas.clientLeft - cw / 2, y: (e.clientY - r.top) / k - canvas.clientTop - plotH / 2 };
}
wrapEl.addEventListener("wheel", e => {
    e.preventDefault();
    const { x, y } = canvasPoint(e);
    const unit = e.deltaMode === 1 ? 16 : 1; // lines or pixels
    zoomAround(Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0015)), x, y);
}, { passive: false });

// Panning: Shift-drag or right-drag with a mouse (zoomed or not), one finger on a touch screen only when
// zoomed (otherwise it scrolls the page). A plain mouse drag orbits (orbit.js).
const canPan = e => e.pointerType === "touch" ? view.zoom > 1 : e.shiftKey || e.button === 2 || (e.buttons & 2) !== 0;
wrapEl.addEventListener("contextmenu", e => e.preventDefault()); // a right-drag pans
const pointers = new Map(); // pointerId -> { x, y }
wrapEl.addEventListener("pointerdown", e => {
    if (e.target.closest("button"))
        return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (canPan(e))
        wrapEl.classList.add("panning");
});
wrapEl.addEventListener("pointermove", e => {
    const prev = pointers.get(e.pointerId);
    if (!prev)
        return;
    const now = { x: e.clientX, y: e.clientY };
    if (pointers.size === 1 && canPan(e)) {
        wrapEl.setPointerCapture(e.pointerId);
        const k = screenScale();
        changeView(() => { view.ox += (now.x - prev.x) / k; view.oy += (now.y - prev.y) / k; });
    } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const other = a === prev ? b : a;
        const centre = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
        const c0 = centre(prev, other), c1 = centre(now, other);
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
        const r = canvas.getBoundingClientRect(), k = screenScale();
        const mx = (c1.x - r.left) / k - cw / 2, my = (c1.y - r.top) / k - plotH / 2;
        const z = Math.max(1, Math.min(ZOOM_MAX, view.zoom * (d0 > 0 ? d1 / d0 : 1)));
        viewGesture((c1.x - c0.x) / k, (c1.y - c0.y) / k, z, mx, my); // pinch zooms, moving both fingers orbits (orbit.js)
    }
    pointers.set(e.pointerId, now);
});
const endPointer = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) endGesture();
    if (!pointers.size) wrapEl.classList.remove("panning");
};
wrapEl.addEventListener("pointerup", endPointer);
wrapEl.addEventListener("pointercancel", endPointer);
