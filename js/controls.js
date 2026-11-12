"use strict";

// Enhances the plain form fields: sliders next to some numbers, colour pickers next to the
// colour fields, icon buttons for the shapes, the export menu. The original inputs stay the
// source of truth (params.js reads them), so everything here only mirrors their values.

const SLIDER_LIMITS = {
    txtRadius1: [0, 400, 1], txtRadius2: [0, 400, 1], txtRadius3: [0, 400, 1],
    txtRatio: [0.1, 3, 0.05], txtDotSize: [1, 10, 1], txtPointsPerFrame: [1, 200, 1],
};
const SHAPE_ICONS = {
    circle: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>',
    square: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="1"/></svg>',
    ellipse: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="5.5"/></svg>',
};
const syncers = [];
const colorProbe = document.createElement("canvas").getContext("2d");

// Fires the same event a keystroke would, so the "invalid" highlight is cleared.
function notifyInput(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
}

// CSS colour string -> "#rrggbb" for <input type=color>, or null if it isn't a valid colour.
function toHex(text) {
    if (!CSS.supports("color", text.trim()))
        return null;
    colorProbe.fillStyle = "#000";
    colorProbe.fillStyle = text.trim();
    const c = colorProbe.fillStyle; // "#rrggbb", or "rgba(...)" when translucent
    if (c[0] === "#")
        return c;
    const m = c.match(/\d+/g);
    return "#" + m.slice(0, 3).map(n => (+n).toString(16).padStart(2, "0")).join("");
}

function addSlider(id, [min, max, step]) {
    const input = document.getElementById(id);
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = min; slider.max = max; slider.step = step;
    slider.setAttribute("aria-label", input.labels[0].textContent + " slider");
    slider.addEventListener("input", () => {
        input.value = slider.value;
        notifyInput(input);
    });
    input.addEventListener("input", () => { slider.value = input.value; });
    input.after(slider);
    syncers.push(() => { slider.value = input.value; });
}

function addColorPicker(id) {
    const input = document.getElementById(id);
    const wrap = document.createElement("div");
    wrap.className = "color-wrap";
    const picker = document.createElement("input");
    picker.type = "color";
    picker.setAttribute("aria-label", input.labels[0].textContent + " picker");
    input.before(wrap);
    wrap.append(picker, input);
    const update = () => { const hex = toHex(input.value); if (hex) picker.value = hex; };
    picker.addEventListener("input", () => { input.value = picker.value; notifyInput(input); });
    input.addEventListener("input", update);
    syncers.push(update);
}

function addShapeButtons(id) {
    const select = document.getElementById(id);
    const group = document.createElement("div");
    group.className = "segmented";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", select.labels[0].textContent);
    for (const opt of select.options) {
        const b = document.createElement("button");
        b.type = "button";
        b.title = opt.textContent;
        b.setAttribute("aria-label", opt.textContent);
        b.dataset.value = opt.value;
        b.innerHTML = SHAPE_ICONS[opt.value] || opt.textContent;
        b.addEventListener("click", () => { select.value = opt.value; notifyInput(select); sync(); });
        group.append(b);
    }
    select.after(group);
    select.classList.add("visually-hidden");
    syncers.push(() => {
        for (const b of group.children)
            b.setAttribute("aria-pressed", b.dataset.value === select.value);
    });
}

// The ellipse ratio only matters when some ring is an ellipse.
function syncRatioVisibility() {
    const any = [1, 2, 3].some(n => document.getElementById("selShape" + n).value === "ellipse");
    document.getElementById("ratioField").classList.toggle("hidden", !any);
}

// Re-reads every input; call after the fields were set from code (load, paste, restore, Auto...).
function sync() {
    syncers.forEach(f => f());
    syncRatioVisibility();
}

for (const id in SLIDER_LIMITS) addSlider(id, SLIDER_LIMITS[id]);
for (const n of [1, 2, 3]) { addColorPicker("txtColor" + n); addShapeButtons("selShape" + n); }
sync();

// Export menu: a <details> that closes after a choice or a click elsewhere.
const exportMenu = document.getElementById("exportMenu");
exportMenu.addEventListener("click", e => { if (e.target.closest(".menu-item")) exportMenu.open = false; });
document.addEventListener("click", e => { if (!exportMenu.contains(e.target)) exportMenu.open = false; });
document.addEventListener("keydown", e => { if (e.key === "Escape") exportMenu.open = false; });
