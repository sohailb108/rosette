"use strict";

// Page controls: buttons, messages, progress bar and keyboard handling.

const videoBtn = document.getElementById("saveVideo");
const imageBtn = document.getElementById("saveImage");
const pauseBtn = document.getElementById("pauseBtn");
const stopBtn = document.getElementById("stopBtn");
const progressEl = document.getElementById("progress");
const progressBar = document.getElementById("progressBar");

let messageTimer;

// Buttons are wired by their data-action attribute (no inline handlers in the HTML).
// The functions are looked up when clicked, so the order the scripts load in doesn't matter.
const ACTIONS = {
    drawNew: () => draw(true),
    drawOver: () => draw(false),
    togglePause: () => togglePause(),
    stopAnimation: () => stopAnimation(),
    saveImage: () => saveImage(),
    saveVideo: () => saveVideo(),
    autoTurns: () => autoTurns(),
    smoothStep: () => smoothStep(),
    saveParams: () => saveParams(),
    loadParams: () => loadParams(),
    toClipboard: () => toClipboard(),
    fromClipboard: () => fromClipboard(),
    shareLink: () => shareLink(),
    openGallery: () => openGallery(),
    closeGallery: () => galleryDialog.close(),
    saveToGallery: () => saveToGallery(),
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
    if (event.key !== "Enter" || event.repeat)
        return;
    if (event.target.closest("button, a, select, textarea, input[type=checkbox]"))
        return;
    event.preventDefault();
    draw(didClear);
});

// Clear the "invalid" highlight as soon as the user edits a field.
document.addEventListener("input", function (event) {
    event.target.classList.remove("is-invalid");
});

// Shows a short toast message in the corner.
// type is a toast colour: success, warning or danger.
function showMessage(text, type) {
    const el = document.getElementById("message");
    el.className = `toast toast-${type}`;
    el.textContent = text;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => el.classList.add("hidden"), type === "success" ? 2500 : 6000);
}

function updateAnimationControls() {
    const a = currentAnimation;
    pauseBtn.disabled = !a || a.finished;
    pauseBtn.textContent = a && a.paused ? "Resume" : "Pause";
    stopBtn.disabled = !a;
}

function setProgress(fraction) {
    const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    progressBar.style.width = pct + "%";
    progressEl.setAttribute("aria-valuenow", pct);
}
