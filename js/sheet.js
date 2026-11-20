"use strict";

// The settings on a narrow screen (style.css, "narrow screens"). The cards sit side by side in a scroller that snaps to one
// card: swipe sideways to change card, or tap a name in the tab strip. In portrait the whole dock is a bottom sheet with
// three heights (peek: only the tabs, half, tall); drag the tab strip up or down, tap the active tab, or tap the picture to change it.
// The sheet covers part of the canvas, so the picture is shrunk to the space left above it with a CSS transform.
// A transform does not change the canvas's size, so the drawing is neither cleared nor redrawn while the sheet moves.

const dockEl = document.getElementById("dock");
const tabsEl = document.getElementById("dockTabs");
const pagerEl = document.getElementById("dockPanel");
const stageEl = document.getElementById("canvasContainer");
const narrowQuery = window.matchMedia("(max-width: 900px)");
const sideQuery = window.matchMedia("(max-width: 900px) and (orientation: landscape)");
const SHEET_STOPS = ["peek", "half", "tall"];
const SHEET_FRACTIONS = { half: 0.4, tall: 0.7 }; // of the room between the top bar and the action bar
let sheetStop = 1; // index in SHEET_STOPS; the sheet starts half open

// ---- tabs: one per card, kept in step with the scroller ----
const sheetCards = [...document.querySelectorAll("section.card")];
const sheetTabs = sheetCards.map((card, i) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "dock-tab";
    tab.setAttribute("role", "tab");
    tab.textContent = card.querySelector("h2").textContent.replace(/^3D view$/, "3D");
    tab.addEventListener("click", () => {
        const active = i === currentCard();
        gotoCard(i);
        if (!isSide())
            setSheetStop(active ? (sheetStop === 0 ? 1 : 0) : Math.max(sheetStop, 1)); // the active tab opens or folds the sheet
    });
    tabsEl.append(tab);
    return tab;
});

const isNarrow = () => narrowQuery.matches;
const isSide = () => sideQuery.matches;

function currentCard() {
    return Math.max(0, Math.min(sheetCards.length - 1, Math.round(pagerEl.scrollLeft / (pagerEl.clientWidth || 1))));
}

function gotoCard(i) {
    pagerEl.scrollTo({ left: i * pagerEl.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function showActiveTab() {
    const now = currentCard();
    sheetTabs.forEach((t, i) => {
        t.setAttribute("aria-selected", i === now);
        t.tabIndex = i === now ? 0 : -1;
    });
    sheetTabs[now].scrollIntoView({ block: "nearest", inline: "nearest" });
}
let tabFrame = 0;
pagerEl.addEventListener("scroll", () => { if (!tabFrame) tabFrame = requestAnimationFrame(() => { tabFrame = 0; showActiveTab(); }); }, { passive: true });
tabsEl.addEventListener("keydown", e => { // arrow keys move between the tabs
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    const here = sheetTabs.indexOf(document.activeElement); // the focused tab, so quick presses do not read a half-scrolled pager
    const i = Math.max(0, Math.min(sheetCards.length - 1, (here < 0 ? currentCard() : here) + d));
    gotoCard(i);
    sheetTabs[i].focus();
    e.preventDefault();
});

// ---- the sheet's heights ----
function sheetRoom() { // the height the sheet may use: all the room between the top bar and the action bar
    const top = document.querySelector(".topbar").offsetHeight;
    return Math.max(120, dockEl.parentElement.clientHeight - top - parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--actions-h") || 64));
}
const peekHeight = () => tabsEl.offsetHeight + 1;
function stopHeight(i) {
    const peek = peekHeight();
    return i === 0 ? peek : Math.max(peek + 80, Math.round(sheetRoom() * SHEET_FRACTIONS[SHEET_STOPS[i]]));
}

function setSheetStop(i) {
    sheetStop = i;
    applySheetHeight(stopHeight(i));
}
function applySheetHeight(h) {
    document.documentElement.style.setProperty("--dock-h", Math.round(h) + "px");
}

// Drag the tab strip up or down: the sheet follows the finger, and settles on the nearest height (thrown in the direction
// of a flick). A sideways drag is left to the strip, which scrolls.
let drag = null;
tabsEl.addEventListener("pointerdown", e => {
    if (isSide() || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, h: dockEl.offsetHeight, v: 0, moved: false, lastY: e.clientY, lastT: e.timeStamp };
});
tabsEl.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.pointerType === "mouse" && !e.buttons) { drag = null; return; } // released outside the strip
    const dy = drag.y - e.clientY; // up makes the sheet taller
    if (!drag.moved) {
        if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(drag.x - e.clientX)) return;
        drag.moved = true;
        dockEl.classList.add("dragging");
        tabsEl.setPointerCapture(e.pointerId);
    }
    const dt = e.timeStamp - drag.lastT;
    if (dt > 0) drag.v = (drag.lastY - e.clientY) / dt; // px per ms, positive: up
    drag.lastY = e.clientY; drag.lastT = e.timeStamp;
    applySheetHeight(Math.max(peekHeight(), Math.min(sheetRoom(), drag.h + dy)));
});
function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    dockEl.classList.remove("dragging");
    if (!d.moved) return; // a tap: the tab's own click handles it
    const v = e.timeStamp - d.lastT > 100 ? 0 : d.v; // resting before letting go is not a flick
    const h = dockEl.offsetHeight + v * 150; // where a flick would carry it
    let best = 0;
    SHEET_STOPS.forEach((_, i) => { if (Math.abs(stopHeight(i) - h) < Math.abs(stopHeight(best) - h)) best = i; });
    setSheetStop(best);
}
tabsEl.addEventListener("pointerup", endDrag);
tabsEl.addEventListener("pointercancel", endDrag);

// A field that gets focus (a Draw with a wrong value focuses it) must not stay hidden behind a folded sheet.
pagerEl.addEventListener("focusin", () => { if (isNarrow() && !isSide() && sheetStop === 0) setSheetStop(1); });
// The action bar's height sets how much room the sheet has: work the stops out again when it is measured or changes.
new ResizeObserver(() => { if (isNarrow() && !isSide() && !drag) setSheetStop(sheetStop); }).observe(document.getElementById("actions"));

// ---- closing the sheet: Draw, Randomize and Reset show the whole picture; so does a tap on it ----
document.getElementById("actions").addEventListener("click", e => {
    const b = e.target.closest("[data-action]");
    if (b && isNarrow() && !isSide() && ["draw", "randomize", "resetAll"].includes(b.dataset.action)
        && (b.dataset.action !== "draw" || !validateInputs().length)) // a Draw that fails keeps the sheet open on the bad field
        setSheetStop(0);
});
let tap = null;
stageEl.addEventListener("pointerdown", e => { tap = e.isPrimary && !e.target.closest("button") ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; });
stageEl.addEventListener("pointermove", e => { if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null; });
stageEl.addEventListener("pointercancel", () => { tap = null; });
stageEl.addEventListener("pointerup", e => {
    const t = tap;
    tap = null;
    if (t && e.isPrimary && e.timeStamp - t.t < 400 && isNarrow() && !isSide() && sheetStop > 0)
        setSheetStop(0);
});

// ---- shrink the picture to the space the sheet leaves ----
function fitPicture() {
    if (!isNarrow()) {
        wrapEl.style.removeProperty("--s");
        wrapEl.style.removeProperty("--ty");
        return;
    }
    // layout size, which the transform does not change
    const w = wrapEl.offsetWidth, h = wrapEl.offsetHeight;
    const cs = getComputedStyle(stageEl);
    const pad = parseFloat(cs.paddingTop) || 0, padBottom = isSide() ? parseFloat(cs.paddingBottom) || 0 : pad;
    const room = stageEl.getBoundingClientRect();
    const bottom = isSide() ? room.bottom : Math.min(room.bottom, dockEl.getBoundingClientRect().top);
    const availH = Math.max(40, bottom - room.top - pad - padBottom), availW = Math.max(40, stageEl.clientWidth - 2 * pad);
    const s = Math.max(0.2, Math.min(1, availH / h, availW / w));
    wrapEl.style.setProperty("--s", +s.toFixed(4));
    wrapEl.style.setProperty("--ty", Math.max(0, Math.round((availH - h * s) / 2)) + "px"); // centred in what is left
}
let fitFrame = 0;
const scheduleFit = () => { if (!fitFrame) fitFrame = requestAnimationFrame(() => { fitFrame = 0; fitPicture(); }); };
const fitObserver = new ResizeObserver(scheduleFit);
[wrapEl, dockEl, stageEl].forEach(el => fitObserver.observe(el));

// ---- portrait, landscape, or a wide screen: set the layout up again when it changes ----
function layoutChanged() {
    if (isNarrow()) {
        sheetCards.forEach(c => setCardCollapsed(c, false)); // pages, not folding sections
        updateCardsToggleAll();
        if (isSide()) document.documentElement.style.removeProperty("--dock-h"); // the panel has no height of its own; the chosen stop is kept for portrait
        else setSheetStop(sheetStop);
        requestAnimationFrame(showActiveTab);
    } else
        document.documentElement.style.removeProperty("--dock-h");
    scheduleFit();
}
narrowQuery.addEventListener("change", layoutChanged);
sideQuery.addEventListener("change", layoutChanged);
addEventListener("resize", () => { if (isNarrow() && !isSide() && !drag) setSheetStop(sheetStop); }); // keep the fractions
showActiveTab();
layoutChanged();

// ---- "Add to gallery" (the star): a top-bar button on a narrow screen, a button on the picture otherwise ----
const starEl = document.getElementById("starBtn");
const gizmoButton = document.getElementById("axisGizmo");
function placeStar() {
    if (isNarrow()) {
        document.querySelector(".topbar").insertBefore(starEl, document.querySelector('[data-action="openAI"]'));
        starEl.classList.add("btn");
    } else {
        wrapEl.insertBefore(starEl, gizmoButton);
        starEl.classList.remove("btn");
    }
}
narrowQuery.addEventListener("change", placeStar);
placeStar();

// ---- the zoom buttons and the axis guide fade out a few seconds after the picture was last touched ----
const IDLE_MS = 3000;
let idleTimer = 0;
function wake() {
    wrapEl.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => wrapEl.classList.add("idle"), IDLE_MS);
}
wrapEl.addEventListener("pointerdown", wake);
wrapEl.addEventListener("focusin", wake);
stageEl.addEventListener("pointerdown", wake);
wake();
