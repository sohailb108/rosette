"use strict";

// Live preview: while you edit a value, the curve is shown on a separate canvas laid over the
// main one, so the real drawing (and any recording) is untouched. It is static, has no caption
// and is capped at PREVIEW_MAX_POINTS points; the Draw button, Esc or the badge hide it.

const PREVIEW_KEY = "LivePreview";
const PREVIEW_MAX_POINTS = 60000;
const previewCanvas = document.getElementById("previewCanvas");
const previewCtx = previewCanvas.getContext("2d");
const previewBadge = document.getElementById("previewBadge");
const previewSwitch = document.getElementById("chkPreview");
let previewFrame = 0;

function previewShown() {
    return !previewCanvas.classList.contains("hidden");
}

function hidePreview() {
    cancelAnimationFrame(previewFrame);
    previewFrame = 0;
    previewCanvas.classList.add("hidden");
    previewBadge.classList.add("hidden");
}

// Asks for a preview of the current form; edits that arrive close together share one redraw.
function schedulePreview() {
    if (!previewSwitch.checked || currentAnimation || previewFrame || spinActive())
        return;
    previewFrame = requestAnimationFrame(() => { previewFrame = 0; renderPreview(); });
}

function renderPreview() {
    if (currentAnimation || spinActive() || validateInputs(true).length)
        return; // keep what is shown; no error messages while typing
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    previewCanvas.width = Math.round(w * dpr);
    previewCanvas.height = Math.round(h * dpr);
    previewCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    previewCtx.fillStyle = "#000";
    previewCtx.fillRect(0, 0, w, h);
    previewCtx.save();
    previewCtx.beginPath();
    previewCtx.rect(0, 0, w, w);
    previewCtx.clip();
    const approx = paintCurve(previewCtx, readInputs(), w, w, { maxPoints: PREVIEW_MAX_POINTS, view });
    previewCtx.restore();
    document.getElementById("previewNote").textContent = approx ? "Preview (approximate)" : "Preview";
    previewCanvas.classList.remove("hidden");
    previewBadge.classList.remove("hidden");
}

// Every edit in the panel: typing, sliders, colour pickers, shape buttons, switches.
const panelEl = document.querySelector(".panel");
panelEl.addEventListener("input", e => { if (e.target !== previewSwitch) schedulePreview(); });
panelEl.addEventListener("change", e => { if (e.target !== previewSwitch) schedulePreview(); });

try { previewSwitch.checked = localStorage.getItem(PREVIEW_KEY) !== "off"; } catch (e) { previewSwitch.checked = true; } // storage may be blocked
previewSwitch.addEventListener("change", () => {
    try { localStorage.setItem(PREVIEW_KEY, previewSwitch.checked ? "on" : "off"); } catch (e) { /* only a preference */ }
    if (!previewSwitch.checked)
        hidePreview();
});

previewBadge.addEventListener("click", hidePreview);
document.addEventListener("keydown", e => {
    if (e.key === "Escape" && previewShown() && !galleryDialog.open)
        hidePreview();
});

// A new canvas size clears the main canvas anyway; keep the preview in step with it.
new ResizeObserver(() => { if (previewShown()) schedulePreview(); }).observe(canvas);
