"use strict";

// The Color card: a gradient bar with draggable colour stops. The hidden input #txtStops holds
// the stops as JSON (the source of truth, like every other field); this file only edits it.
// Click the bar to add a stop, drag a stop to move it, drag it away from the bar (or press
// Delete) to remove it. Keys on a focused stop: arrows move it, Delete removes it.

(() => {
    const hidden = document.getElementById("txtStops");
    const modeSelect = document.getElementById("selColorMode");
    const wrap = document.getElementById("gradBarWrap");
    const bar = document.getElementById("gradBar");
    const edit = document.getElementById("stopEdit");
    const picker = document.getElementById("stopPicker");
    const text = document.getElementById("stopText");
    const removeBtn = document.getElementById("stopRemove");
    const angleField = document.getElementById("angleField");
    const hint = document.getElementById("colorModeHint");

    const MODE_HINTS = {
        gradient: "One gradient laid over the canvas; the curve shows the part it passes over.",
        curve: "The color follows the curve from its first point to its last.",
        solid: "A single color.",
    };
    const MIN_STOPS = 2;
    const REMOVE_DISTANCE = 48; // px away from the bar that removes a dragged stop

    let stops = parseStops(hidden.value) || DEFAULT_STOPS.map(s => [...s]); // in handle order, not sorted
    let selected = 0;
    let drag = null; // { index, removing }
    const handles = [];

    const sorted = () => stops.slice().sort((a, b) => a[0] - b[0]);
    const serialize = list => JSON.stringify(list.map(([p, c]) => [+p.toFixed(3), c]));
    const isSolid = () => modeSelect.value === "solid";

    // Writes the stops to the field and tells the rest of the page.
    function commit() {
        hidden.value = serialize(sorted());
        notifyInput(hidden);
        paint();
    }

    function select(i) {
        selected = i;
        paint();
    }

    // Updates everything that shows the stops, without recreating the stop buttons being dragged.
    function paint() {
        const solid = isSolid();
        const list = sorted();
        bar.style.background = `linear-gradient(90deg, ${list.map(([p, c]) => `${c} ${p * 100}%`).join(", ")})`;
        while (handles.length < stops.length) handles.push(makeHandle());
        while (handles.length > stops.length) handles.pop().remove();
        handles.forEach((h, i) => {
            h.style.left = stops[i][0] * 100 + "%";
            h.style.setProperty("--c", stops[i][1]);
            h.setAttribute("aria-pressed", i === selected);
            h.setAttribute("aria-label", `Color stop ${i + 1} of ${stops.length}, at ${Math.round(stops[i][0] * 100)} percent`);
            h.classList.toggle("removing", !!drag && drag.removing && drag.index === i);
        });
        wrap.classList.toggle("hidden", solid);
        angleField.classList.toggle("hidden", modeSelect.value !== "gradient");
        hint.textContent = MODE_HINTS[modeSelect.value] || "";
        removeBtn.classList.toggle("hidden", solid);
        removeBtn.disabled = stops.length <= MIN_STOPS;

        const sel = stops[solid ? 0 : selected];
        if (document.activeElement !== text)
            text.value = sel[1];
        const hex = toHex(sel[1]);
        if (hex)
            picker.value = hex;
    }

    function makeHandle() {
        const h = document.createElement("button");
        h.type = "button";
        h.className = "stop";
        wrap.append(h);

        h.addEventListener("pointerdown", e => {
            e.preventDefault();
            h.focus();
            const i = handles.indexOf(h);
            select(i);
            drag = { index: i, removing: false };
            h.setPointerCapture(e.pointerId);
        });
        h.addEventListener("pointermove", e => {
            if (!drag || drag.index !== handles.indexOf(h)) return;
            const r = bar.getBoundingClientRect();
            stops[drag.index][0] = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
            drag.removing = stops.length > MIN_STOPS && Math.abs(e.clientY - (r.top + r.height / 2)) > REMOVE_DISTANCE;
            commit();
        });
        const end = () => {
            if (!drag) return;
            const { index, removing } = drag;
            drag = null;
            if (removing)
                removeStop(index);
            else
                paint();
        };
        h.addEventListener("pointerup", end);
        h.addEventListener("pointercancel", end);
        h.addEventListener("keydown", e => {
            const i = handles.indexOf(h);
            if (e.key === "Delete" || e.key === "Backspace") {
                e.preventDefault();
                removeStop(i);
            } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                const d = (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 0.1 : 0.01);
                stops[i][0] = Math.min(1, Math.max(0, stops[i][0] + d));
                commit();
            }
        });
        return h;
    }

    function removeStop(i) {
        if (stops.length <= MIN_STOPS) return;
        stops.splice(i, 1);
        selected = Math.min(selected, stops.length - 1);
        commit();
    }

    // Click on the bar: add a stop with the colour the gradient has there, and start dragging it.
    bar.addEventListener("pointerdown", e => {
        if (stops.length >= MAX_STOPS) return;
        const r = bar.getBoundingClientRect();
        const pos = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        stops.push([pos, colorAt(sorted(), pos)]);
        selected = stops.length - 1;
        commit();
        const h = handles[selected];
        h.focus();
        drag = { index: selected, removing: false };
        h.setPointerCapture(e.pointerId);
        e.preventDefault();
    });

    function setSelectedColor(css) {
        stops[isSolid() ? 0 : selected][1] = css;
        commit();
    }
    picker.addEventListener("input", () => { text.value = picker.value; setSelectedColor(picker.value); });
    text.addEventListener("input", () => { if (CSS.supports("color", text.value.trim())) setSelectedColor(text.value.trim()); });
    text.addEventListener("blur", paint);
    removeBtn.addEventListener("click", () => removeStop(selected));

    // The field was changed from code (load, paste, restore, ...): follow it.
    syncers.push(() => {
        const parsed = parseStops(hidden.value);
        if (parsed && serialize(parsed) !== serialize(sorted())) {
            stops = parsed;
            selected = Math.min(selected, stops.length - 1);
        }
        paint();
    });
    sync();
})();
