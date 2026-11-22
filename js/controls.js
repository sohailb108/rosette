"use strict";

// Enhances the plain form fields: sliders next to some numbers, icon buttons for the shapes and
// the colour mode, the export menu. The original inputs stay the source of truth (params.js reads them), so everything here only mirrors their values.

const SLIDER_LIMITS = {
    txtColorAngle: [0, 360, 5], txtViewX: [-180, 180, 1], txtViewY: [-180, 180, 1], txtPerspective: [0, MAX_PERSPECTIVE, 0.05], txtSpinSpeed: [-180, 180, 5], txtDotSize: [1, 50, 1], txtPointsPerFrame: [1, 200, 1],
};
const SHAPE_ICONS = {
    circle: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>',
    square: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="1"/></svg>',
    rectangle: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="1"/></svg>',
    ellipse: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="5.5"/></svg>',
};
const RING_RADIUS_LIMITS = [0, 400, 1], RING_RATIO_LIMITS = [0.1, 3, 0.05], RING_SPEED_LIMITS = [-50, 50, 0.05], TILT_LIMITS = [-180, 180, 1]; // the field itself accepts any number
const syncers = [];
const ringSyncers = []; // the same, for the ring rows (rebuilt whenever the rings change)

// Fires the same event a keystroke would, so the "invalid" highlight is cleared.
function notifyInput(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
}

function addSlider(id, [min, max, step], list = syncers) {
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
    list.push(() => { slider.value = input.value; });
    return slider;
}

function addShapeButtons(id, list = syncers) {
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
    list.push(() => {
        for (const b of group.children)
            b.setAttribute("aria-pressed", b.dataset.value === select.value);
    });
}

// ----- the ring rows -----
const ringList = document.getElementById("ringList");
const ringAddBtn = document.getElementById("ringAdd");
const ringToggleAllBtn = document.getElementById("ringToggleAll");
const ringCollapsed = []; // per ring: shown as one row only (a ring that has no entry is open)
// On a narrow (phone) screen the rings start as one row each, so the Rings card is short. This lasts through the start-up
// (the first curve may be the defaults, the last session, a share link...), then the rings behave as usual.
let ringsStartClosed = window.matchMedia("(max-width: 900px)").matches;
setTimeout(() => { ringsStartClosed = false; });

function ringColor(k) {
    return ["#ff3df0", "#ffe14d", "#ff4d4d"][k] || `hsl(${(k * 67 + 20) % 360} 90% 62%)`;
}

// The ring rows' field values as typed (strings), or numbers with `numbers`: [{ r, shape, speed }, ...]
function readRings(numbers = true) {
    return [...ringList.children].map((row, k) => {
        const n = k + 1, get = id => document.getElementById(id);
        return {
            r: numbers ? +get("txtRadius" + n).value : get("txtRadius" + n).value,
            shape: get("selShape" + n).value,
            speed: k === 0 ? 1 : numbers ? +get("txtSpeed" + n).value : get("txtSpeed" + n).value,
            ratio: numbers ? +get("txtRatio" + n).value : get("txtRatio" + n).value,
            tiltX: numbers ? +get("txtTiltX" + n).value : get("txtTiltX" + n).value,
            tiltY: numbers ? +get("txtTiltY" + n).value : get("txtTiltY" + n).value,
            ...(row.classList.contains("off") ? { off: true } : {}),
            ...(k > 0 && get("chkFollow" + n).checked ? { follow: true } : {}),
            ...(k > 0 && get("chkFollow" + n).checked && get("txtFollowSpeed" + n).value.trim() !== "" ? { followSpeed: numbers ? +get("txtFollowSpeed" + n).value : get("txtFollowSpeed" + n).value } : {}),
        };
    });
}

// Speed steppers: "-" and "+" buttons beside a ring's Speed field, with a button between them that cycles the step size
// (1, 0.1, 0.01, 0.001; shared by all rings and remembered). A tiny change of speed changes the shape a lot, so this is
// the fine control that typing is too slow for. Holding a button repeats; Shift makes a click 10x bigger, Alt or Ctrl 10x
// smaller. In the field itself the arrow keys and the wheel (while it has focus) do the same.
const SPEED_STEPS = [1, 0.1, 0.01, 0.001];
const SPEED_STEP_KEY = "rosette.speedStep";
let speedStep = 0.01;
try { const saved = +localStorage.getItem(SPEED_STEP_KEY); if (SPEED_STEPS.includes(saved)) speedStep = saved; } catch (e) { /* storage may be blocked */ }

const decimalsOf = v => (String(+v).split(".")[1] || "").length;

// Keeps `next` inside the limits a field accepts, but never pulls a value that was typed outside them back in: the range
// always includes the value it started from, so stepping a typed 270 moves to 255 or 285 rather than jumping to 180.
function clampStep(next, from, limits) {
    const lo = limits.min === undefined ? -Infinity : Math.min(limits.min, from);
    const hi = limits.max === undefined ? Infinity : Math.max(limits.max, from);
    return Math.min(hi, Math.max(lo, next));
}

// Moves a Speed field by `direction` (1 or -1) steps of `size`, rounded so repeated steps do not drift (7.0499999).
function nudgeField(input, direction, size, limits) {
    let value = input.value.trim();
    if (value === "" && input.stepFrom) // a blank field that means "auto": start from what auto is
        value = String(input.stepFrom());
    if (value === "" || !Number.isFinite(+value))
        return; // nothing sensible to step from: the field shows its own error
    const digits = Math.min(8, Math.max(decimalsOf(size), decimalsOf(value)));
    let next = +value + direction * size;
    if (limits) next = clampStep(next, +value, limits); // scrubbing stays inside what the field accepts
    input.value = String(+next.toFixed(digits));
    notifyInput(input);
}

const TILT_SNAP = 15; // degrees: what the tilt buttons snap to

// Moves an angle field to the next multiple of `grid` (17 -> 30 going up, 15 going down; on 30 it goes to 45 or 15).
function snapField(input, direction, grid, limits) {
    const value = input.value.trim();
    if (value === "" || !Number.isFinite(+value))
        return;
    const q = +value / grid, eps = 1e-9;
    let next = (direction > 0 ? Math.floor(q + eps) + 1 : Math.ceil(q - eps) - 1) * grid;
    if (limits) next = clampStep(next, +value, limits);
    input.value = String(+next.toFixed(8));
    notifyInput(input);
}

// Drag left or right on a field's label to change its value, like in graphics tools: every SCRUB_PX pixels is one step
// (Shift: 10x bigger, Alt or Ctrl: 10x smaller, read while dragging). A click without a drag still focuses the field.
const SCRUB_PX = 8;
// cfg.step: the size of one step (a number, or a function for a step the user can change); cfg.min / cfg.max: limits.
function addScrub(label, input, cfg) {
    if (!label || label.classList.contains("scrub")) return;
    label.classList.add("scrub");
    label.title = (label.title ? label.title + "\n" : "") + "Drag left or right to change the value (Shift: faster, Alt: finer)";
    const size = () => typeof cfg.step === "function" ? cfg.step() : cfg.step;
    let lastX = 0, carry = 0, moved = false, dragging = false;
    label.addEventListener("pointerdown", e => {
        if (e.button !== 0) return;
        dragging = true; moved = false; lastX = e.clientX; carry = 0;
        document.body.classList.add("scrubbing");
        try { label.setPointerCapture(e.pointerId); } catch (err) { /* no such pointer: not a real drag */ }
        e.preventDefault();
    });
    label.addEventListener("pointermove", e => {
        if (!dragging) return;
        carry += e.clientX - lastX;
        lastX = e.clientX;
        const steps = Math.trunc(carry / SCRUB_PX);
        if (!steps) return;
        carry -= steps * SCRUB_PX;
        moved = true;
        nudgeField(input, steps, size() * (e.shiftKey ? 10 : e.altKey || e.ctrlKey ? 0.1 : 1), cfg);
    });
    const end = () => { dragging = false; document.body.classList.remove("scrubbing"); };
    label.addEventListener("pointerup", end);
    label.addEventListener("pointercancel", end);
    label.addEventListener("lostpointercapture", end);
    label.addEventListener("click", e => { if (moved) { e.preventDefault(); moved = false; } }); // a drag is not a click on the label
}

// `noun` is for the button tips ("speed"); `stepFrom` (optional) says where a blank field starts from.
// `snap` (optional, degrees): the buttons, arrow keys and wheel move to the next multiple of it instead, within `limits`; there is no step size button.
function addStepper(input, noun, stepFrom, snap, limits) {
    if (stepFrom) input.stepFrom = stepFrom;
    const bar = document.createElement("div");
    bar.className = "stepper";
    input.before(bar);
    const make = (cls, text, title) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn small step-btn " + cls;
        b.textContent = text;
        b.title = title;
        return b;
    };
    const tipEnd = snap ? ` to the next multiple of ${snap}\u00b0. Hold to repeat.` : " by the step (Shift: 10x bigger, Alt: 10x smaller). Hold to repeat.";
    const minus = make("step-minus", "\u2212", `Lower the ${noun}${tipEnd}`);
    const plus = make("step-plus", "+", `Raise the ${noun}${tipEnd}`);
    bar.append(input, minus, plus);
    const factor = e => e.shiftKey ? 10 : e.altKey || e.ctrlKey ? 0.1 : 1;
    const step = (direction, scale) => snap ? snapField(input, direction, snap, limits) : nudgeField(input, direction, speedStep * scale);
    for (const [button, direction] of [[minus, -1], [plus, 1]]) {
        let delay = 0, timer = 0;
        const stop = () => { clearTimeout(delay); clearInterval(timer); delay = timer = 0; };
        button.addEventListener("pointerdown", e => {
            if (e.button !== 0) return;
            e.preventDefault(); // keep the focus where it is, and no text selection while holding
            stop(); // a second finger must not leave the first hold running
            const scale = factor(e);
            step(direction, scale);
            delay = setTimeout(() => { timer = setInterval(() => step(direction, scale), 70); }, 400);
        });
        for (const type of ["pointerup", "pointerleave", "pointercancel"])
            button.addEventListener(type, stop);
        button.addEventListener("keydown", e => { // Enter / Space: one step (pointer holds are handled above)
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); step(direction, factor(e)); }
        });
        button.addEventListener("contextmenu", e => e.preventDefault()); // a long press on a phone
    }
    if (!snap) { // the speed fields share one step size, kept between visits
        const size = make("step-size", "", "Step size of the \u2212 and + buttons and the arrow keys: click to change it");
        const showSize = () => { size.textContent = String(speedStep); };
        showSize();
        bar.append(size);
        size.addEventListener("click", () => {
            speedStep = SPEED_STEPS[(SPEED_STEPS.indexOf(speedStep) + 1) % SPEED_STEPS.length];
            try { localStorage.setItem(SPEED_STEP_KEY, String(speedStep)); } catch (e) { /* only a preference */ }
            document.querySelectorAll(".step-size").forEach(b => { b.textContent = String(speedStep); });
        });
        addScrub(document.querySelector(`label[for="${input.id}"]`), input, { step: () => speedStep });
    }
    input.addEventListener("keydown", e => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        step(e.key === "ArrowUp" ? 1 : -1, factor(e));
    });
    input.addEventListener("wheel", e => {
        if (document.activeElement !== input) return; // the page keeps scrolling unless the field is being edited
        e.preventDefault();
        step(e.deltaY < 0 ? 1 : -1, factor(e));
    }, { passive: false });
}

// Drag-to-scrub for the other number fields: one step is a tenth of what the field's slider moves by (Shift: the slider's
// own step, Alt: a hundredth), kept inside the limits the field accepts. Speed and Tilt speed use the step size button instead.
const SCRUB = {
    txtRadius: { step: 0.1, min: 0 }, txtRatio: { step: 0.005, min: 0.001 }, txtTiltX: { step: 0.1, min: -180, max: 180 }, txtTiltY: { step: 0.1, min: -180, max: 180 },
    txtColorAngle: { step: 0.5 }, txtViewX: { step: 0.1 }, txtViewY: { step: 0.1 }, txtPerspective: { step: 0.005, min: 0, max: MAX_PERSPECTIVE },
    txtSpinSpeed: { step: 0.5 }, txtDotSize: { step: 0.1, min: 0.1 }, txtPointsPerFrame: { step: 1, min: 1 }, txtStep: { step: 0.0001, min: 0.0001 }, txtTurns: { step: 0.1, min: 0.1 },
};
function addScrubTo(id) {
    const input = document.getElementById(id);
    const cfg = SCRUB[id.replace(/\d+$/, "")]; // a ring's fields end in its number
    if (input && cfg) addScrub(document.querySelector(`label[for="${id}"]`), input, cfg);
}

// Rebuilds the ring rows from a list of { r, shape, speed } (1..MAX_RINGS rings).
function setRings(rings) {
    rings = (rings?.length ? rings : DEFAULT_RINGS).slice(0, MAX_RINGS);
    ringSyncers.length = 0;
    ringList.textContent = "";
    rings.forEach((g, k) => {
        const n = k + 1;
        const row = document.createElement("div");
        row.className = "ring";
        row.style.setProperty("--ring", ringColor(k));
        row.classList.toggle("off", g.off === true);
        const speed = k === 0 ? `<div class="field ring-ref"><span class="field-label">Speed</span><span class="ref-value">1 (reference)</span></div>` : `<div class="field" id="speedField${n}"><label for="txtSpeed${n}">Speed</label><input type="text" id="txtSpeed${n}" autocomplete="off" spellcheck="false"></div>`;
        row.innerHTML = `<div class="ring-head"><button type="button" class="ring-toggle" aria-controls="ringBody${n}"><span class="chev" aria-hidden="true"></span><span class="dot"></span>Ring ${n}<span class="ring-sum"></span></button>` +
            `<button type="button" class="btn small ring-power" title="Switch ring ${n} off (it stays here, but is left out of the curve)">Turn off</button>` +
            (k === 0 ? "" : `<button type="button" class="btn small danger ring-remove" data-ring="${k}" title="Remove ring ${n}">Remove</button>`) + `</div>` +
            `<div class="grid2" id="ringBody${n}"><div class="field"><label for="txtRadius${n}">Radius</label><input type="text" id="txtRadius${n}" autocomplete="off" spellcheck="false"></div>` +
            `<div class="field"><label for="selShape${n}">Shape</label><select id="selShape${n}">` +
            SHAPES.map(s => `<option value="${s}">${s[0].toUpperCase() + s.slice(1)}</option>`).join("") + `</select></div>${speed}` +
            `<div class="field" id="ratioField${n}"><label for="txtRatio${n}">Ratio (height / width)</label><input type="text" id="txtRatio${n}" autocomplete="off" spellcheck="false"></div>` +
            `<div class="field"><div class="label-row"><label for="txtTiltX${n}">Tilt X (\u00b0)</label><button type="button" class="mini" data-reset="txtTiltX${n}" title="Set Tilt X back to 0">Reset</button></div><input type="text" id="txtTiltX${n}" autocomplete="off" spellcheck="false"></div>` +
            `<div class="field"><div class="label-row"><label for="txtTiltY${n}">Tilt Y (\u00b0)</label><button type="button" class="mini" data-reset="txtTiltY${n}" title="Set Tilt Y back to 0">Reset</button></div><input type="text" id="txtTiltY${n}" autocomplete="off" spellcheck="false"></div>` +
            (k === 0 ? "" : `<div class="follow-line"><label class="switch" for="chkFollow${n}" title="The tilt turns with the previous ring, so the tilted plane precesses like a rolling coin"><span>Tilt follows path<small class="hint">Tilt turns with the previous ring</small></span><input type="checkbox" id="chkFollow${n}"></label>` +
                `<div class="field" id="followSpeedField${n}"><div class="label-row"><label for="txtFollowSpeed${n}" title="How fast the tilt turns, relative to ring 1. Blank (auto) = the speed of the previous ring; type this ring's own speed to follow its spin.">Tilt speed</label></div><input type="text" id="txtFollowSpeed${n}" placeholder="auto" title="Tilt speed: blank (auto) = the speed of the previous ring" autocomplete="off" spellcheck="false"></div></div>`) + `</div>`;
        ringList.append(row);
        row.querySelector(`#txtRadius${n}`).value = g.r;
        row.querySelector(`#selShape${n}`).value = g.shape;
        row.querySelector(`#txtRatio${n}`).value = g.ratio ?? 0.5;
        row.querySelector(`#txtTiltX${n}`).value = g.tiltX ?? 0;
        row.querySelector(`#txtTiltY${n}`).value = g.tiltY ?? 0;
        if (k) {
            row.querySelector(`#txtSpeed${n}`).value = g.speed;
            row.querySelector(`#chkFollow${n}`).checked = g.follow === true;
            row.querySelector(`#txtFollowSpeed${n}`).value = g.followSpeed ?? "";
        }
        // the sliders span the whole ring row instead of sitting in a half-width field
        const grid = row.querySelector(".grid2");
        const radiusSlider = addSlider("txtRadius" + n, RING_RADIUS_LIMITS, ringSyncers);
        const ratioSlider = addSlider("txtRatio" + n, RING_RATIO_LIMITS, ringSyncers);
        radiusSlider.classList.add("span-row");
        ratioSlider.classList.add("span-row");
        grid.children[1].after(radiusSlider); // after the Radius and Shape fields
        row.querySelector("#ratioField" + n).after(ratioSlider); // right under the Ratio field
        addSlider("txtTiltX" + n, TILT_LIMITS, ringSyncers); // each under its own field
        addSlider("txtTiltY" + n, TILT_LIMITS, ringSyncers);
        if (k) {
            const speedSlider = addSlider("txtSpeed" + n, RING_SPEED_LIMITS, ringSyncers);
            speedSlider.classList.add("span-row");
            row.querySelector("#speedField" + n).after(speedSlider);
            addStepper(row.querySelector("#txtSpeed" + n), "speed");
        }
        for (const id of ["txtTiltX", "txtTiltY"]) addStepper(row.querySelector("#" + id + n), "tilt", null, TILT_SNAP, SCRUB[id]);
        for (const id of ["txtRadius", "txtRatio", "txtTiltX", "txtTiltY"]) addScrubTo(id + n);
        addShapeButtons("selShape" + n, ringSyncers);
        row.querySelectorAll("[data-reset]").forEach(b => b.addEventListener("click", () => {
            const input = row.querySelector("#" + b.dataset.reset);
            input.value = 0;
            notifyInput(input);
        }));
        // the one-row summary of a collapsed ring follows its fields
        const updateSummary = () => {
            const get = id => row.querySelector("#" + id).value;
            row.querySelector(".ring-sum").textContent = [get("txtRadius" + n), get("selShape" + n), k ? "\u00d7" + get("txtSpeed" + n) : ""].filter(Boolean).join(" \u00b7 ");
            const power = row.querySelector(".ring-power"), off = row.classList.contains("off");
            power.textContent = off ? "Turn on" : "Turn off";
            power.title = off ? `Switch ring ${n} on again` : `Switch ring ${n} off (it stays here, but is left out of the curve)`;
            if (off) row.querySelector(".ring-sum").textContent += " \u00b7 off";
        };
        row.addEventListener("input", updateSummary);
        row.addEventListener("change", updateSummary);
        ringSyncers.push(updateSummary);
        // the tilt speed only matters when the tilt follows the path
        if (k) {
            // Tilt speed: the field with an Auto button beside it (blank = auto) and a slider under it
            const fsInput = row.querySelector("#txtFollowSpeed" + n);
            const fsSlider = addSlider("txtFollowSpeed" + n, RING_SPEED_LIMITS, ringSyncers);
            const autoBtn = document.createElement("button");
            autoBtn.type = "button";
            autoBtn.className = "mini auto-btn"; // like Smooth / Auto beside the Step and Turns labels
            autoBtn.textContent = "Auto";
            autoBtn.title = "Use the speed of the previous ring";
            const fsRow = document.createElement("div");
            fsRow.className = "follow-row";
            fsInput.before(fsRow);
            row.querySelector("#followSpeedField" + n + " .label-row").append(autoBtn);
            fsRow.append(fsInput, fsSlider); // field and slider on one row
            // blank = auto = the speed of the previous ring: the buttons, arrow keys and drag start from there
            addStepper(fsInput, "tilt speed", () => n === 2 ? 1 : document.getElementById("txtSpeed" + (n - 1)).value);
            const showAuto = () => {
                const auto = fsInput.value.trim() === "";
                autoBtn.setAttribute("aria-pressed", auto);
                fsSlider.classList.toggle("is-auto", auto);
            };
            autoBtn.addEventListener("click", () => { fsInput.value = ""; fsSlider.value = 0; showAuto(); notifyInput(fsInput); });
            fsInput.addEventListener("input", showAuto);
            fsSlider.addEventListener("input", showAuto);
            ringSyncers.push(showAuto);
            const showFollowSpeed = () => row.querySelector("#followSpeedField" + n).classList.toggle("hidden", !row.querySelector("#chkFollow" + n).checked);
            ringSyncers.push(showFollowSpeed);
            row.querySelector("#chkFollow" + n).addEventListener("change", showFollowSpeed);
        }
        // the ratio only matters for ellipses and rectangles
        ringSyncers.push(() => {
            const hide = !["ellipse", "rectangle"].includes(row.querySelector("#selShape" + n).value);
            row.querySelector(".field:has(#txtRatio" + n + ")").classList.toggle("hidden", hide);
            ratioSlider.classList.toggle("hidden", hide);
        });
    });
    ringCollapsed.length = Math.min(ringCollapsed.length, rings.length);
    if (ringsStartClosed)
        ringCollapsed.length = rings.length, ringCollapsed.fill(true);
    ringAddBtn.disabled = rings.length >= MAX_RINGS;
    ringAddBtn.title = ringAddBtn.disabled ? `At most ${MAX_RINGS} rings` : "Add a ring with random values";
    sync();
    showCollapsed();
}

// Shows each ring open or as one row (ringCollapsed), and labels the Collapse all / Expand all button.
function showCollapsed() {
    [...ringList.children].forEach((row, k) => {
        const closed = !!ringCollapsed[k];
        row.classList.toggle("collapsed", closed);
        const b = row.querySelector(".ring-toggle");
        b.setAttribute("aria-expanded", !closed);
        b.title = closed ? "Show the ring's settings" : "Hide the ring's settings";
    });
    const all = [...ringList.children].every((row, k) => ringCollapsed[k]);
    ringToggleAllBtn.textContent = all ? "Expand all" : "Collapse all";
    ringToggleAllBtn.title = all ? "Open every ring" : "Show every ring as one row";
}

ringToggleAllBtn.addEventListener("click", () => {
    const count = ringList.children.length;
    const close = !Array.from({ length: count }, (_, k) => ringCollapsed[k]).every(Boolean);
    for (let k = 0; k < count; k++)
        ringCollapsed[k] = close;
    showCollapsed();
});

// Adding or removing a ring changes the curve like any edit: tell the live preview.
ringAddBtn.addEventListener("click", () => {
    const rings = readRings(false);
    if (rings.length >= MAX_RINGS) return;
    setRings([...rings, randomRing(+rings[rings.length - 1].r)]); // js/random.js
    notifyInput(ringList);
});
ringList.addEventListener("click", e => {
    const t = e.target.closest(".ring-toggle");
    if (t) {
        const k = [...ringList.children].indexOf(t.closest(".ring"));
        ringCollapsed[k] = !ringCollapsed[k];
        showCollapsed();
        return;
    }
    const power = e.target.closest(".ring-power");
    if (power) {
        const row = power.closest(".ring");
        row.classList.toggle("off");
        ringSyncers.forEach(f => f());
        notifyInput(ringList);
        return;
    }
    const b = e.target.closest(".ring-remove");
    if (!b) return;
    const rings = readRings(false);
    rings.splice(+b.dataset.ring, 1);
    ringCollapsed.splice(+b.dataset.ring, 1);
    setRings(rings);
    notifyInput(ringList);
});

// Re-reads every input; call after the fields were set from code (load, paste, restore, Auto...).
function sync() {
    updateGizmo(); // the axis guide follows the View fields
    syncers.forEach(f => f());
    ringSyncers.forEach(f => f());
}

for (const id in SLIDER_LIMITS) addSlider(id, SLIDER_LIMITS[id]);
for (const id in SCRUB) addScrubTo(id); // the fields that are not in a ring row (the ring fields have a number after the name)
addShapeButtons("selColorMode");
setRings(DEFAULT_RINGS);

// Export menu: a <details> that closes after a choice or a click elsewhere.
const exportMenu = document.getElementById("exportMenu");
exportMenu.addEventListener("click", e => { if (e.target.closest(".menu-item")) exportMenu.open = false; });
document.addEventListener("click", e => { if (!exportMenu.contains(e.target)) exportMenu.open = false; });
document.addEventListener("keydown", e => { if (e.key === "Escape") exportMenu.open = false; });

// "?" buttons show or hide a card's explanation.
document.addEventListener("click", e => {
    const b = e.target.closest(".help-btn");
    if (!b) return;
    const open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", open);
    document.getElementById(b.getAttribute("aria-controls")).classList.toggle("hidden", !open);
});

// Each card (Rings, Color, ...) folds down to its title: the title becomes a button.
const cards = [...document.querySelectorAll("section.card")];
const cardsToggleAllBtn = document.getElementById("cardsToggleAll");
const CHEVRONS = { // arrows pointing in (fold everything) or out (unfold everything)
    collapse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l5 5 5-5M7 20l5-5 5 5"/></svg>',
    expand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9l5-5 5 5M7 15l5 5 5-5"/></svg>',
};

function updateCardsToggleAll() {
    const all = cards.every(c => c.classList.contains("collapsed"));
    const label = all ? "Expand all sections" : "Collapse all sections";
    cardsToggleAllBtn.innerHTML = all ? CHEVRONS.expand : CHEVRONS.collapse;
    cardsToggleAllBtn.title = label;
    cardsToggleAllBtn.setAttribute("aria-label", label);
}

function setCardCollapsed(card, closed) {
    card.classList.toggle("collapsed", closed);
    const b = card.querySelector(".card-toggle");
    b.setAttribute("aria-expanded", !closed);
    b.title = closed ? "Show this section" : "Hide this section";
}

cardsToggleAllBtn.addEventListener("click", () => {
    const close = !cards.every(c => c.classList.contains("collapsed"));
    cards.forEach(c => setCardCollapsed(c, close));
    updateCardsToggleAll();
});

cards.forEach(card => {
    const h2 = card.querySelector("h2");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "card-toggle";
    b.title = "Hide this section";
    b.setAttribute("aria-expanded", "true");
    b.innerHTML = '<span class="chev" aria-hidden="true"></span>';
    b.append(h2.textContent);
    h2.textContent = "";
    h2.append(b);
    b.addEventListener("click", () => {
        setCardCollapsed(card, !card.classList.contains("collapsed"));
        updateCardsToggleAll();
    });
});
updateCardsToggleAll();
