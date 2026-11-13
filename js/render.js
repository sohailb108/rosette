"use strict";

// Drawing a curve: the draw() entry point, chunked drawing and animation control.

let lastCurve = null; // the last curve that was drawn, before the zoom is applied
let drawnFraction = 1; // how much of lastCurve is on the canvas (a stopped animation leaves part of it)
let currentAnimation = null; // { raf } while an animation (or its recording tail) is active

// Cancels a running (or paused) animation; what has been drawn so far stays on the canvas.
function stopAnimation() {
    if (!currentAnimation)
        return;
    cancelAnimationFrame(currentAnimation.raf);
    currentAnimation = null;

    pauseVideo();
    imageBtn.disabled = false;
    updateAnimationControls();
}

// Pause / Resume button. Pausing also pauses the video, and the image can be saved meanwhile.
function togglePause() {
    const a = currentAnimation;
    if (!a || a.finished)
        return;
    if (a.paused) {
        a.paused = false;
        if (a.record) { // static draws are never recorded
            beginVideo();
            videoBtn.disabled = true;
        }
        imageBtn.disabled = true;
        a.raf = requestAnimationFrame(a.frame);
    } else {
        a.paused = true;
        cancelAnimationFrame(a.raf);
        if (a.record)
            pauseVideo();
        imageBtn.disabled = false;
    }
    updateAnimationControls();
}

// `still`: no animation (used after turning the view by hand, see orbit.js).
function draw(doClear, still = false) {
    const errors = validateInputs();
    if (errors.length) {
        document.getElementById(errors[0].id).focus();
        showMessage(errors.map(e => e.msg).join(". ") + ".", "danger");
        return;
    }

    hidePreview();

    // Bring the canvas into view only if it is (partly) off-screen.
    const r = canvas.getBoundingClientRect();
    if (r.top < 0)
        window.scrollTo(0, 0);

    // `curve` is a snapshot of everything the drawing needs, so editing the form
    // (or saving params) while an animation runs can't change it half way.
    const curve = { ...readInputs(), scale: 1 };
    if (still)
        curve.doAnimate = false;
    curve.rawRings = curve.rings; // as typed: the spin (spin.js) turns the view and works the rings out again
    curve.rings = ringsOf(curve);

    const notes = []; // shown together after the checks below

    // Scale the radii down if they don't fit, or warn that the drawing will be clipped.
    const total = curve.rings.reduce((sum, ring) => sum + ringExtent(ring), 0);
    const maxTotal = Math.max(1, Math.min(cw, plotH) / 2 - curve.dotSize);
    if (total > maxTotal) {
        if (curve.fit)
            curve.scale = maxTotal / total;
        else
            notes.push(`The combined size of the rings (${Math.round(total)}) is larger than the canvas allows (${Math.floor(maxTotal)}), so the drawing will be clipped. Enable "Fit to canvas" to scale it down.`);
    }

    // Sampling check: if a ring turns far more than ~0.5 rad between two samples, the
    // points no longer follow the curve and the picture is a moiré (aliasing) pattern.
    const fastest = Math.max(1, ...curve.rings.map(ring => Math.abs(ring.speed)));
    if (curve.step * fastest > MAX_SMOOTH_ANGLE)
        notes.push(`Step \u00d7 fastest speed is ${+(curve.step * fastest).toPrecision(3)} rad per point (over ${MAX_SMOOTH_ANGLE}), so this will look like a sampling pattern rather than a smooth curve. For a smooth curve use Step \u2264 ${+(MAX_SMOOTH_ANGLE / fastest).toPrecision(2)}.`);

    curve.fitScale = curve.scale; // the zoom (zoom.js) multiplies this
    lastCurve = { ...curve };
    finishDraw(curve, doClear, notes, true);
}

// Draws the last curve again with the current zoom and pan (zoom.js): static, as a clear draw.
function redrawLast() {
    if (lastCurve)
        finishDraw({ ...lastCurve, doAnimate: false }, true, [], false);
}

// The part of drawing shared by Draw (`fresh`) and a redraw for a new zoom.
function finishDraw(curve, doClear, notes, fresh) {
    applyView(curve);

    curve.paint = makePaint(ctx, curve, cw, plotH);
    curve.bucket = -1; // the palette colour in use ("curve" mode)

    // Only after validation: cancel any running animation, then optionally clear.
    stopAnimation();
    if (doClear)
        resetVideo();
    addCaption(curve.caption ? captionFor(curve) + zoomNote() : null, doClear);

    if (curve.paint.style)
        ctx.strokeStyle = ctx.fillStyle = curve.paint.style;
    ctx.lineWidth = curve.dotSize;
    if (notes.length)
        showMessage(notes.join(" "), "warning");

    if (fresh) {
        try { localStorage.setItem(LAST_PARAMS_KEY, JSON.stringify(getParams())); } catch (e) { /* storage unavailable */ }
        if (doClear && !undoing)
            recordDrawn();
        updateStar();
    }

    imageBtn.disabled = true; // the canvas is incomplete until the drawing finishes
    if (curve.doAnimate)
        videoBtn.disabled = true;
    drawCurve(curve);
}

// Draws one dot, centred on (x, y), with diameter `size`.
function plot(x, y, size) {
    ctx.beginPath();
    ctx.arc(x, y, size / 2, 0, TWO_PI);
    ctx.fill();
}

// Draws the curve in chunks over several animation frames, so the page stays responsive.
// Animated: `pointsPerFrame` points per frame (fractions accumulate), recorded to the video.
// Static: as many points as fit in ~12 ms per frame, not recorded.
function drawCurve(p) {
    const n = p.n = pointCount(p);
    const animate = p.doAnimate;
    let i = 0;
    let budget = 0;
    let last = pointAt(p, 0);

    if (animate)
        beginVideo();

    drawnFraction = 0;
    const animation = { raf: 0, paused: false, finished: false, frame: null, record: !!animate, resync: false };
    currentAnimation = animation;
    let tailStart = null;
    setProgress(0);
    updateAnimationControls();

    const frame = (now) => {
        if (i > n) {
            // Keep capturing for a second so the last frames are in the video.
            captureFrame();
            if (tailStart === null)
                tailStart = now;
            if (animate && now - tailStart < 1000) {
                animation.raf = requestAnimationFrame(frame);
                return;
            }
            currentAnimation = null;
            pauseVideo();
            updateAnimationControls();
            return;
        }

        if (spinActive()) { // spinning: the picture so far is drawn again from its points at the new angle
            if (animate) {
                budget += p.pointsPerFrame;
                const count = Math.floor(budget);
                budget -= count;
                i = Math.min(n + 1, i + count);
            } else
                i = n + 1;
            drawnFraction = i / (n + 1);
            spinPaint(drawnFraction);
            animation.resync = true;
        } else {
            if (animation.resync) { // the spin has stopped: carry on from the last point, at the angle it ended on
                animation.resync = false;
                p.rings = lastCurve.rings;
                last = pointAt(p, Math.max(0, i - 1));
            }
            if (!p.putDots) {
                ctx.beginPath();
                ctx.moveTo(last.x, last.y);
            }
            if (animate) {
                budget += p.pointsPerFrame;
                let count = Math.floor(budget);
                budget -= count;
                for (; count > 0 && i <= n; count--, i++)
                    last = addPoint(p, i, last);
            } else {
                const t0 = performance.now();
                while (i <= n && (i & 255 || performance.now() - t0 < 12)) {
                    last = addPoint(p, i, last);
                    i++;
                }
            }
            if (!p.putDots)
                ctx.stroke();
            drawnFraction = Math.min(1, i / (n + 1));
        }

        captureFrame();
        setProgress(i / (n + 1));
        if (i > n) {
            imageBtn.disabled = false;
            animation.finished = true; // only the video tail is left, so Pause no longer applies
            updateAnimationControls();
        }
        animation.raf = requestAnimationFrame(frame);
    };
    animation.frame = frame;
    animation.raf = requestAnimationFrame(frame);
}

// Adds point i to the current path (line mode) or paints it (dot mode); returns its position.
// `last` is the previous point. In "curve" colour mode the colour changes along the way:
// a line path is stroked and restarted from `last` whenever the palette colour changes.
function addPoint(p, i, last) {
    const pt = pointAt(p, i);
    if (p.paint.lut) {
        const b = bucketOf(i, p.n);
        if (b !== p.bucket) {
            if (!p.putDots && p.bucket >= 0) {
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(last.x, last.y);
            }
            ctx.strokeStyle = ctx.fillStyle = p.paint.lut[b];
            p.bucket = b;
        }
    }
    if (p.depthCue) {
        drawCued(ctx, last, pt, p.dotSize, p.putDots);
        ctx.beginPath(); // the frame's own stroke() has nothing left to draw
    } else if (p.putDots)
        plot(pt.x, pt.y, p.dotSize);
    else
        ctx.lineTo(pt.x, pt.y);
    return pt;
}
