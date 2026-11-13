"use strict";

// The Color card: a gradient bar with draggable colour stops. The hidden input #txtStops holds
// the stops as JSON (the source of truth, like every other field); this file only edits it.
// Click the bar to add a stop, drag a stop to move it, drag it away from the bar (or press
// Delete) to remove it. Keys on a focused stop: arrows move it, Delete removes it.
// Palette chips replace all stops; Reverse and Shuffle rework them; the swatch opens a small
// colour picker (saturation / brightness square and a hue slider).

(() => {
    const hidden = document.getElementById("txtStops");
    const modeSelect = document.getElementById("selColorMode");
    const wrap = document.getElementById("gradBarWrap");
    const bar = document.getElementById("gradBar");
    const edit = document.getElementById("stopEdit");
    const swatch = document.getElementById("stopSwatch");
    const palettesEl = document.getElementById("palettes");
    const reverseBtn = document.getElementById("colorReverse");
    const solidsEl = document.getElementById("solids");
    const text = document.getElementById("stopText");
    const removeBtn = document.getElementById("stopRemove");
    const gradTypeField = document.getElementById("gradTypeField");
    const gradTypeSelect = document.getElementById("selGradType");
    const angleField = document.getElementById("angleField");
    const hint = document.getElementById("colorModeHint");

    const MODE_HINTS = {
        gradient: "One gradient laid over the canvas; the curve shows the part it passes over.",
        curve: "The color follows the curve from its first point to its last.",
        solid: "A single color.",
    };
    // Palettes: colours spread evenly over the gradient.
    const PALETTES = {
        Sunset: ["#ff5e62", "#ff9966", "#ffd166"],
        Ocean: ["#22d3ee", "#3b82f6", "#8b5cf6"],
        Neon: ["#ff00e5", "#00f0ff", "#fff200"],
        Aurora: ["#34d399", "#22d3ee", "#a78bfa", "#f472b6"],
        Fire: ["#fde047", "#f97316", "#dc2626", "#7f1d1d"],
        Ice: ["#ffffff", "#7dd3fc", "#6366f1"],
        Candy: ["#f9a8d4", "#fde68a", "#86efac", "#93c5fd"],
        Forest: ["#bef264", "#22c55e", "#065f46"],
        Rainbow: ["#ef4444", "#facc15", "#22c55e", "#06b6d4", "#6366f1", "#d946ef"],
        Gold: ["#fff7ae", "#fbbf24", "#b45309"],
        Dusk: ["#fb7185", "#a855f7", "#1e3a8a"],
        Mono: ["#ffffff", "#94a3b8", "#475569"],
    };
    const SOLID_COLORS = ["#ffffff", "#9ca3af", "#ef4444", "#f97316", "#facc15", "#a3e635", "#22c55e", "#14b8a6",
        "#22d3ee", "#3b82f6", "#8b5cf6", "#d946ef", "#ec4899", "#fda4af", "#fde68a", "#7dd3fc"];
    const evenStops = colors => colors.map((c, i) => [colors.length > 1 ? i / (colors.length - 1) : 0, c]);
    const MIN_STOPS = 2;
    const REMOVE_DISTANCE = 48; // px away from the bar that removes a dragged stop

    let stops = parseStops(hidden.value) || DEFAULT_STOPS.map(s => [...s]); // in handle order, not sorted
    let selected = 0;
    let drag = null; // { index, removing }
    const handles = [];

    // Solid mode uses the stop with the lowest position, as the drawing does (not the first handle).
    const solidIndex = () => stops.reduce((m, s, i) => s[0] < stops[m][0] ? i : m, 0);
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
        const isGradient = modeSelect.value === "gradient";
        gradTypeField.classList.toggle("hidden", !isGradient);
        angleField.classList.toggle("hidden", !isGradient || gradTypeSelect.value === "radial");
        hint.textContent = MODE_HINTS[modeSelect.value] || "";
        palettesEl.classList.toggle("hidden", solid);
        solidsEl.classList.toggle("hidden", !solid);
        for (const b of solidsEl.children)
            b.setAttribute("aria-pressed", b.dataset.color === stops[solidIndex()][1].toLowerCase());
        reverseBtn.classList.toggle("hidden", solid); // Shuffle also works on a single color
        removeBtn.classList.toggle("hidden", solid);
        removeBtn.disabled = stops.length <= MIN_STOPS;

        const sel = stops[solid ? solidIndex() : selected];
        if (document.activeElement !== text)
            text.value = sel[1];
        swatch.style.setProperty("--c", sel[1]);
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
        stops[isSolid() ? solidIndex() : selected][1] = css;
        commit();
    }
    text.addEventListener("input", () => { if (CSS.supports("color", text.value.trim())) setSelectedColor(text.value.trim()); });
    text.addEventListener("blur", paint);
    removeBtn.addEventListener("click", () => removeStop(selected));

    // ----- palettes, reverse, shuffle -----
    for (const [name, colors] of Object.entries(PALETTES)) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "chip";
        b.title = name;
        b.setAttribute("aria-label", name + " palette");
        b.style.background = `linear-gradient(90deg, ${colors.join(", ")})`;
        b.addEventListener("click", () => { stops = evenStops(colors); selected = 0; commit(); });
        palettesEl.append(b);
    }
    for (const color of SOLID_COLORS) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "dot-chip";
        b.dataset.color = color;
        b.title = color;
        b.setAttribute("aria-label", "Color " + color);
        b.style.background = color;
        b.addEventListener("click", () => setSelectedColor(color));
        solidsEl.append(b);
    }
    document.getElementById("colorReverse").addEventListener("click", () => {
        stops = stops.map(([p, c]) => [1 - p, c]);
        commit();
    });
    document.getElementById("colorShuffle").addEventListener("click", () => {
        if (isSolid())
            return setSelectedColor(colorCss(parseColor(`hsl(${Math.floor(Math.random() * 360)} ${70 + Math.random() * 25}% ${50 + Math.random() * 18}%)`)));
        const n = 3 + Math.floor(Math.random() * 2); // 3 or 4 colours
        const hue = Math.random() * 360;
        const step = (25 + Math.random() * 45) * (Math.random() < 0.5 ? -1 : 1);
        const colors = Array.from({ length: n }, (_, k) => {
            const h = (hue + k * step + 360) % 360;
            return colorCss(parseColor(`hsl(${h.toFixed(0)} ${70 + Math.random() * 20}% ${52 + Math.random() * 14}%)`));
        });
        stops = evenStops(colors);
        selected = 0;
        commit();
    });

    // ----- the picker popover -----
    const pop = document.getElementById("colorPop");
    const sv = document.getElementById("svCanvas");
    const svg = sv.getContext("2d");
    const mark = document.getElementById("svMark");
    const hueRange = document.getElementById("hueRange");
    let hue = 0, sat = 1, val = 1; // the picker's colour (HSV)

    const toHsv = ([r, g, b]) => {
        r /= 255; g /= 255; b /= 255;
        const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
        const h = d === 0 ? null : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return { h: h === null ? null : h * 60, s: mx ? d / mx : 0, v: mx };
    };
    const fromHsv = (h, s, v) => {
        const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
        return [f(5) * 255, f(3) * 255, f(1) * 255, 1];
    };

    function drawSv() {
        svg.fillStyle = `hsl(${hue} 100% 50%)`;
        svg.fillRect(0, 0, sv.width, sv.height);
        let g = svg.createLinearGradient(0, 0, sv.width, 0);
        g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)");
        svg.fillStyle = g; svg.fillRect(0, 0, sv.width, sv.height);
        g = svg.createLinearGradient(0, 0, 0, sv.height);
        g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "#000");
        svg.fillStyle = g; svg.fillRect(0, 0, sv.width, sv.height);
        mark.style.left = sat * 100 + "%";
        mark.style.top = (1 - val) * 100 + "%";
        hueRange.value = hue;
    }

    function pickerChanged() {
        drawSv();
        const css = colorCss(fromHsv(hue, sat, val));
        text.value = css;
        setSelectedColor(css);
    }

    function openPicker() {
        const sel = stops[isSolid() ? solidIndex() : selected];
        const hsv = toHsv(parseColor(sel[1]));
        if (hsv.h !== null) hue = hsv.h;
        sat = hsv.s; val = hsv.v;
        const r = swatch.getBoundingClientRect();
        pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 224)) + "px";
        pop.style.top = Math.min(r.bottom + 6, window.innerHeight - 190) + "px";
        drawSv();
    }
    pop.addEventListener("beforetoggle", e => { if (e.newState === "open") openPicker(); });

    const svPoint = e => {
        const r = sv.getBoundingClientRect();
        sat = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        val = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
        pickerChanged();
    };
    sv.addEventListener("pointerdown", e => { sv.setPointerCapture(e.pointerId); svPoint(e); });
    sv.addEventListener("pointermove", e => { if (sv.hasPointerCapture(e.pointerId)) svPoint(e); });
    hueRange.addEventListener("input", () => { hue = +hueRange.value; pickerChanged(); });

    gradTypeSelect.addEventListener("change", paint);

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
