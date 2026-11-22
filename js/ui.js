"use strict";

// Page controls: buttons, messages, progress bar and keyboard handling.

const videoBtn = document.getElementById("saveVideo");
const imageBtn = document.getElementById("saveImage");
const pauseBtn = document.getElementById("pauseBtn");
const stopBtn = document.getElementById("stopBtn");
const actionsEl = document.getElementById("actions");
// "Keep previous drawing": draw on top instead of clearing. Not saved, and off after a reload.
const keepInput = document.getElementById("chkKeep");
const progressEl = document.getElementById("progress");
const progressBar = document.getElementById("progressBar");

let messageTimer;

// Buttons are wired by their data-action attribute (no inline handlers in the HTML).
// The functions are looked up when clicked, so the order the scripts load in doesn't matter.
const ACTIONS = {
    draw: () => draw(!keepInput.checked),
    togglePause: () => togglePause(),
    stopAnimation: () => stopAnimation(),
    randomize: () => randomize(),
    resetAll: () => resetAll(),
    toggleSpin: () => toggleSpin(),
    starCurrent: () => starCurrent(),
    zoomIn: () => zoomBy(ZOOM_BUTTON_STEP),
    zoomOut: () => zoomBy(1 / ZOOM_BUTTON_STEP),
    zoomReset: () => zoomTo(1),
    openHistory: () => openHistory(),
    closeHistory: () => historyDialog.close(),
    openAbout: () => openAbout(),
    closeAbout: () => aboutDialog.close(),
    openAI: () => openAI(),
    closeAI: () => aiDialog.close(),
    copyAIPrompt: () => copyAIPrompt(),
    pasteAIAnswer: () => pasteAIAnswer(),
    drawAIAnswer: () => drawAIAnswer(),
    saveImage: () => saveImage(),
    saveVideo: () => saveVideo(),
    autoTurns: () => { autoTurns(); schedulePreview(); },
    smoothStep: () => { smoothStep(); schedulePreview(); },
    toClipboard: () => toClipboard(),
    fromClipboard: () => fromClipboard().then(schedulePreview),
    shareLink: () => shareLink(),
    openGallery: () => openGallery(),
    closeGallery: () => galleryDialog.close(),
    exportGallery: () => exportGallery(),
    importGallery: () => document.getElementById("galleryImportFile").click(),
};
document.addEventListener("click", function (event) {
    const btn = event.target.closest("[data-action]");
    if (btn && !btn.disabled)
        ACTIONS[btn.dataset.action]();
});

// Enter draws, except when focus is on something that handles Enter itself.
document.addEventListener("keydown", function (event) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey)
        return;
    if (event.key === "r" || event.key === "R") { // R: a random curve, unless the user is typing
        if (!event.target.closest("input, select, textarea, button, a, dialog[open]"))
            randomize();
        return;
    }
    if ("+=-0".includes(event.key) && event.key.length === 1) { // zoom, unless the user is typing
        if (!event.target.closest("input, select, textarea, button, a, dialog[open]")) {
            event.key === "0" ? zoomTo(1) : zoomBy(event.key === "-" ? 1 / ZOOM_BUTTON_STEP : ZOOM_BUTTON_STEP);
            event.preventDefault();
        }
        return;
    }
    if (event.key !== "Enter")
        return;
    if (event.target.closest("button, a, select, textarea, input[type=checkbox], dialog[open]"))
        return;
    event.preventDefault();
    draw(!keepInput.checked);
});

// Clear the "invalid" highlight as soon as the user edits a field.
document.addEventListener("input", function (event) {
    event.target.classList.remove("is-invalid");
});

// Shows a toast message in the corner. type is a toast colour: success, warning or danger.
// It is a popover, so it also shows above the open gallery sheet. It stays while the pointer
// is over it, a click dismisses it, and longer texts stay longer.
function showMessage(text, type) {
    const el = document.getElementById("message");
    el.className = `toast toast-${type}`;
    el.textContent = text;
    try { if (!el.matches(":popover-open")) el.showPopover(); } catch (e) { /* no popover support: still fixed-position */ }
    startToastTimer(el, type === "success" ? 2500 : Math.min(15000, 4000 + text.length * 40));
}

function hideToast() {
    const el = document.getElementById("message");
    clearTimeout(messageTimer);
    el.classList.add("hidden");
    try { el.hidePopover(); } catch (e) { /* not open */ }
}

function startToastTimer(el, ms) {
    clearTimeout(messageTimer);
    el.dataset.ms = ms;
    messageTimer = setTimeout(hideToast, ms);
}

(() => {
    const el = document.getElementById("message");
    el.addEventListener("click", hideToast);
    el.addEventListener("mouseenter", () => clearTimeout(messageTimer));
    el.addEventListener("mouseleave", () => startToastTimer(el, 2000));
})();

function updateAnimationControls() {
    const a = currentAnimation;
    pauseBtn.disabled = !a || a.finished || a.redraw;
    const resume = !!(a && a.paused);
    pauseBtn.querySelector(".albl").textContent = pauseBtn.title = resume ? "Resume" : "Pause";
    pauseBtn.setAttribute("aria-label", pauseBtn.title);
    pauseBtn.dataset.resume = resume ? "1" : ""; // landscape shows an icon: play when paused, pause otherwise
    stopBtn.disabled = !a || a.redraw; // a redraw (zoom, new canvas size) is quick and must finish
}

function setProgress(fraction) {
    const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    progressBar.style.width = pct + "%";
    progressEl.setAttribute("aria-valuenow", pct);
}

// On narrow screens the actions are a fixed bar at the bottom: keep the page and toasts clear of it.
// (a phone held sideways has the actions in the top bar, so nothing is reserved at the bottom)
const sidewaysQuery = matchMedia("(max-width: 900px) and (orientation: landscape)");
const measureActions = () => document.documentElement.style.setProperty("--actions-h", (sidewaysQuery.matches ? 0 : actionsEl.offsetHeight) + "px");
new ResizeObserver(measureActions).observe(actionsEl);
sidewaysQuery.addEventListener("change", measureActions);
