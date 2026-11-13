"use strict";

// Spin: the curve turns around (View Y) at a steady speed, also while it is being drawn.
// Pixels already drawn cannot be turned, so each frame the picture so far is painted again from its
// points (lastCurve up to drawnFraction, at most SPIN_MAX_POINTS of them) with the new angle.
// While an animation runs, its own frame does that (render.js), otherwise the loop below does.
// Not saved with the parameters. Dragging the canvas, Reset and the axis guide stop it; a new draw does not.

const SPIN_MAX_POINTS = 60000;
const spinBtn = document.getElementById("spinBtn");
const spinSpeedInput = document.getElementById("txtSpinSpeed");
const spin = { on: false, raf: 0, t: 0, angle: 0 };

function spinActive() {
    return spin.on;
}

// Paints lastCurve, the first `fraction` of it, on the main canvas at the current View X / Y.
function spinPaint(fraction) {
    const c = lastCurve;
    if (!c)
        return;
    c.viewX = +viewXInput.value || 0; // the saved image's axis guide, a zoom redraw and the caption read these
    c.viewY = +viewYInput.value || 0;
    c.rings = ringsOf({ ...c, rings: c.rawRings });
    ctx.save();
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, cw, plotH);
    paintCurve(ctx, { ...c, rings: c.rawRings }, cw, cw, { maxPoints: SPIN_MAX_POINTS, view, fraction });
    ctx.restore();
}

function spinTick(now) {
    if (!spin.on)
        return;
    spin.raf = requestAnimationFrame(spinTick);
    const dt = Math.min(0.1, (now - spin.t) / 1000);
    spin.t = now;
    const speed = +spinSpeedInput.value;
    if (Number.isFinite(speed))
        spin.angle += speed * dt;
    viewYInput.value = fmt(spin.angle); // fmt, wrapAngle: orbit.js
    sync(); // the slider and the axis guide
    const a = currentAnimation; // a running animation paints its own frames
    if (!a || a.paused || a.finished)
        spinPaint(drawnFraction);
}

function showSpinButton() {
    spinBtn.setAttribute("aria-pressed", spin.on);
    spinBtn.textContent = spin.on ? "Stop spin" : "Spin";
}

function startSpin() {
    if (spin.on)
        return;
    hidePreview(); // it would cover the spinning picture
    spin.on = true;
    spin.angle = +viewYInput.value || 0;
    spin.t = performance.now();
    showSpinButton();
    if (!lastCurve)
        draw(true);
    spin.raf = requestAnimationFrame(spinTick);
}

// `commit`: when the picture is whole, draw it properly (all its points, a fresh caption) at the angle it stopped on.
// An animation that is still drawing just carries on from there.
function stopSpin(commit = true) {
    if (!spin.on)
        return;
    spin.on = false;
    cancelAnimationFrame(spin.raf);
    showSpinButton();
    const a = currentAnimation;
    if (commit && lastCurve && drawnFraction >= 1 && (!a || a.finished))
        commitView();
    else if (lastCurve) { // the History entry keeps the angle the curve stopped on
        const entry = randomHistory[historyPos];
        if (entry) {
            entry.params = getParams();
            delete entry.thumb;
        }
    }
}

function toggleSpin() {
    if (spin.on) stopSpin();
    else startSpin();
}

// Typing in View Y while spinning moves the spin to that angle.
viewYInput.addEventListener("input", () => { spin.angle = +viewYInput.value || 0; });
