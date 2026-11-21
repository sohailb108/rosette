"use strict";

// The gallery: built-in presets plus curves the user saved, each shown as a small thumbnail.
// Thumbnails are drawn on an offscreen canvas and cached as small JPEGs in localStorage:
//  - saved curves keep their thumbnail inside their entry (made once, when saved);
//  - presets get theirs the first time the gallery is opened (one per animation frame, so
//    the page never stalls) and are cached until THUMB_VERSION changes.

const GALLERY_KEY = "Gallery";              // [{ id, name, time, params, thumb }]
const PRESET_THUMBS_KEY = "GalleryPresetThumbs"; // { version, thumbs: { presetId: dataURL } }
const GALLERY_TAB_KEY = "GalleryTab";       // "presets" or "mine": the tab shown when the gallery was last open
const THUMB_VERSION = 4;  // bump when thumbnail drawing changes, to drop cached preset thumbnails
const THUMB_SIZE = 192;   // pixels (shown at about half that, so it is sharp on HiDPI screens)
const THUMB_MAX_POINTS = 60000;
const GALLERY_MAX_ITEMS = 60;
const BLANK_IMG = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const P = (name, { colors = ["#ff3df0", "#ffe14d", "#ff4d4d"], ...o }) => ({
    id: name.toLowerCase().replace(/\W+/g, "-"), name,
    params: {
        version: PARAMS_VERSION, shape1: "circle", shape2: "circle", shape3: "circle", ratio: 0.5, fit: true,
        step: 0.002, dotSize: 1.5, putDots: false, doAnimate: true, pointsPerFrame: 60,
        colorMode: "curve", colorAngle: 45, gradType: "linear", stops: colors.map((c, i) => [i / (colors.length - 1), c]), ...o,
    },
});
// Presets, from the simplest curve to the most intricate (by the length of the drawn line).
const PRESETS = [
    P("Peanut", { r1: 220, r2: 60, r3: 0, s1: 3, s2: 1, turns: 1, dotSize: 2.5, colors: ["#f472b6", "#c084fc", "#60a5fa"] }),
    P("Guitar pick", { r1: 170, r2: 110, r3: 55, s1: 2, s2: -3, turns: 1, dotSize: 3, colors: ["#fdba74", "#f472b6", "#a78bfa"] }),
    P("Ellipse bloom", { r1: 200, r2: 100, r3: 40, s1: 3, s2: 8, shape1: "ellipse", shape2: "ellipse", shape3: "circle", ratio: 0.4, turns: 1, colors: ["#60a5fa", "#e879f9", "#fb7185"] }),
    P("Egg", { r1: 200, r2: 80, r3: 40, s1: 4, s2: 9, shape1: "ellipse", shape2: "circle", shape3: "ellipse", ratio: 0.6, turns: 1, colors: ["#f9a8d4", "#fde68a", "#86efac"] }),
    P("Star flower", { r1: 200, r2: 90, r3: 40, s1: 6, s2: -9, turns: 1, colors: ["#38bdf8", "#a78bfa", "#f472b6"] }),
    P("Square bloom", { r1: 170, r2: 100, r3: 40, s1: 5, s2: -3, shape1: "square", shape2: "square", shape3: "circle", turns: 1, colors: ["#4ade80", "#22d3ee", "#818cf8"] }),
    P("Rosette", { r1: 180, r2: 120, r3: 0, s1: 5, s2: 1, turns: 1, dotSize: 2, colors: ["#fbbf24", "#f87171", "#c084fc"] }),
    P("Cogwheel", { r1: 210, r2: 50, r3: 25, s1: 12, s2: 24, turns: 1, colors: ["#a3e635", "#2dd4bf", "#38bdf8"] }),
    P("Fine web", { r1: 200, r2: 70, r3: 30, s1: 17, s2: -23, step: 0.001, turns: 1, dotSize: 1, colors: ["#34d399", "#22d3ee", "#818cf8"] }),
    P("Tight knot", { r1: 160, r2: 140, r3: 60, s1: 11, s2: -4, step: 0.001, turns: 1, dotSize: 1, colors: ["#ffffff", "#7dd3fc", "#6366f1"] }),
    P("Spiderweb", { r1: 200, r2: 120, r3: 40, s1: 19, s2: -21, step: 0.001, turns: 1, dotSize: 1, colors: ["#d1d5db", "#9ca3af", "#ffffff"] }),
    P("Moiré", { r1: 200, r2: 90, r3: 30, s1: 29, s2: -31, step: 0.0015, turns: 1, dotSize: 1, colors: ["#2dd4bf", "#ffffff", "#f472b6"] }),
    P("Cosmos", { rings: [{ r: 230, shape: "circle", speed: 1, ratio: 0.5 }, { r: 110, shape: "circle", speed: 13.2, ratio: 0.5 }, { r: 70, shape: "circle", speed: -24.4, ratio: 0.5 }],
        step: 0.001, turns: 5, colorMode: "gradient", gradType: "radial", colorAngle: 180, dotSize: 1, pointsPerFrame: 500, colors: ["#ffffff", "#38bdf8", "#312e81"] }),
    P("Tapestry", { rings: [{ r: 200, shape: "square", speed: 1, ratio: 0.5 }, { r: 120, shape: "square", speed: 7.1, ratio: 0.5 }, { r: 60, shape: "circle", speed: -15.2, ratio: 0.5 }],
        step: 0.0012, turns: 10, colorMode: "gradient", gradType: "radial", colorAngle: 180, dotSize: 1, pointsPerFrame: 500, colors: ["#fde68a", "#fb7185", "#8b5cf6"] }),
    P("Sunflower", { rings: [{ r: 200, shape: "circle", speed: 1, ratio: 0.5 }, { r: 160, shape: "circle", speed: 9.1, ratio: 0.5 }, { r: 70, shape: "circle", speed: -17, ratio: 0.5 }],
        step: 0.0015, turns: 10, colorMode: "gradient", gradType: "radial", colorAngle: 180, dotSize: 1, pointsPerFrame: 500, colors: ["#fde047", "#f97316", "#7f1d1d"] }),
    P("Pagoda", { rings: [{ r: 210, shape: "square", speed: 1, ratio: 0.5 }, { r: 130, shape: "circle", speed: 5.05, ratio: 0.5 }, { r: 50, shape: "circle", speed: -11, ratio: 0.5 }],
        step: 0.0015, turns: 20, colorMode: "gradient", gradType: "radial", colorAngle: 180, dotSize: 1, pointsPerFrame: 600, colors: ["#fecaca", "#f43f5e", "#4c0519"] }),
    P("Hydra", { rings: [{ r: 200, shape: "circle", speed: 1, ratio: 0.5 }, { r: 120, shape: "circle", speed: 3.1, ratio: 0.5 }, { r: 80, shape: "circle", speed: -8.05, ratio: 0.5 }, { r: 40, shape: "circle", speed: 19, ratio: 0.5 }],
        step: 0.0015, turns: 20, colorMode: "gradient", gradType: "radial", colorAngle: 180, dotSize: 1, pointsPerFrame: 600, colors: ["#bef264", "#14b8a6", "#1e3a8a"] }),
    P("Silk", { rings: [{ r: 210, shape: "ellipse", speed: 1, ratio: 0.5 }, { r: 160, shape: "ellipse", speed: 6.04, ratio: 0.5 }, { r: 60, shape: "circle", speed: -11, ratio: 0.5 }],
        step: 0.0015, turns: 25, colorMode: "gradient", gradType: "radial", colorAngle: 180, dotSize: 1, pointsPerFrame: 700, colors: ["#f0abfc", "#818cf8", "#0ea5e9"] }),
    P("Lacework", { rings: [{ r: 220, shape: "circle", speed: 1, ratio: 0.5 }, { r: 140, shape: "circle", speed: 7.05, ratio: 0.5 }, { r: 60, shape: "circle", speed: -13, ratio: 0.5 }],
        step: 0.0015, turns: 20, colorMode: "gradient", gradType: "radial", colorAngle: 180, dotSize: 1, pointsPerFrame: 600, colors: ["#22d3ee", "#a78bfa", "#f472b6"] }),
    P("Dahlia", { rings: [{ r: 212, shape: "circle", speed: 1, ratio: 0.5 }, { r: 356, shape: "circle", speed: 6, ratio: 0.5 }, { r: 122, shape: "circle", speed: -9.15, ratio: 0.5 }],
        step: 0.001, turns: 20, colorMode: "gradient", gradType: "radial", colorAngle: 180, dotSize: 1.5, doAnimate: false, pointsPerFrame: 100, caption: false, colors: ["#fff200", "#00f0ff", "#ff00e5"] }),
    P("Lotus", { rings: [{ r: 220, shape: "circle", speed: 1, ratio: 0.5 }, { r: 150, shape: "circle", speed: -5.04, ratio: 0.5 }, { r: 100, shape: "circle", speed: 12.1, ratio: 0.5 }],
        step: 0.0015, turns: 25, colorMode: "gradient", gradType: "radial", colorAngle: 180, dotSize: 1, pointsPerFrame: 700, colors: ["#a5f3fc", "#6366f1", "#d946ef"] }),
    P("Plume", { rings: [{ r: 190, shape: "circle", speed: 1, ratio: 0.5 }, { r: 190, shape: "circle", speed: 4.02, ratio: 0.5 }, { r: 100, shape: "circle", speed: -7.01, ratio: 0.5 }],
        step: 0.002, turns: 100, colorMode: "curve", gradType: "radial", colorAngle: 180, dotSize: 1, pointsPerFrame: 1600, colors: ["#fbbf24", "#ef4444", "#7c3aed"] }),
    P("Lace", { r1: 230, r2: 115, r3: 25, s1: 7.01, s2: 3.03, step: 0.005, turns: 100, dotSize: 2, putDots: true, pointsPerFrame: 400 }),
    // 3D: ring planes tilted in space, seen in perspective.
    P("Torus", { rings: [{ r: 190, shape: "circle", speed: 1, ratio: 0.5, tiltX: 80, tiltY: 0 }, { r: 100, shape: "circle", speed: 5.1, ratio: 0.5, tiltX: 0, tiltY: 0 }],
        step: 0.002, turns: 10, viewX: 30, viewY: 20, perspective: 0.6, dotSize: 1.5, pointsPerFrame: 200, colors: ["#bef264", "#22d3ee", "#6366f1"] }),
    P("Barrel", { rings: [{ r: 200, shape: "circle", speed: 1, ratio: 0.5, tiltX: 60, tiltY: 0 }, { r: 120, shape: "circle", speed: 9.1, ratio: 0.5, tiltX: 0, tiltY: 60 }],
        step: 0.0015, turns: 10, viewX: 20, viewY: 30, perspective: 0.5, dotSize: 1, pointsPerFrame: 300, colors: ["#22d3ee", "#a78bfa", "#f472b6"] }),
    P("Coil", { rings: [{ r: 216, shape: "circle", speed: 1, ratio: 0.5, tiltX: 75, tiltY: 0 }, { r: 132, shape: "circle", speed: 6.02, ratio: 0.5, tiltX: 0, tiltY: 75 }, { r: 60, shape: "circle", speed: -11, ratio: 0.5, tiltX: 45, tiltY: 45 }],
        fit: false, step: 0.0015, turns: 50, viewX: -20, viewY: 40, perspective: 0.5, dotSize: 1, pointsPerFrame: 1000, colors: ["#bef264", "#14b8a6", "#1e3a8a"] }),
    P("Nebula", { rings: [{ r: 200, shape: "circle", speed: 1, ratio: 0.5, tiltX: 0, tiltY: 0 }, { r: 130, shape: "circle", speed: 5.04, ratio: 0.5, tiltX: 60, tiltY: 20 }, { r: 80, shape: "circle", speed: -9, ratio: 0.5, tiltX: 20, tiltY: 70 }],
        step: 0.0015, turns: 25, viewX: 40, viewY: 20, perspective: 0.7, dotSize: 1, pointsPerFrame: 600, colors: ["#fde047", "#f43f5e", "#4c1d95"] }),
    P("Lantern", { rings: [{ r: 240, shape: "square", speed: 1, ratio: 0.5, tiltX: 80, tiltY: 0 }, { r: 132, shape: "circle", speed: 7.05, ratio: 0.5, tiltX: 0, tiltY: 80 }, { r: 60, shape: "circle", speed: -13, ratio: 0.5, tiltX: 80, tiltY: 80 }],
        fit: false, step: 0.0015, turns: 20, viewX: 30, viewY: 25, perspective: 0.5, dotSize: 1, pointsPerFrame: 500, colors: ["#f9a8d4", "#fbbf24", "#7c3aed"] }),
    P("Cocoon", { rings: [{ r: 210, shape: "ellipse", speed: 1, ratio: 0.5, tiltX: 60, tiltY: 0 }, { r: 150, shape: "ellipse", speed: -7.04, ratio: 0.5, tiltX: 0, tiltY: 60 }, { r: 50, shape: "circle", speed: 13, ratio: 0.5, tiltX: 30, tiltY: 30 }],
        step: 0.0012, turns: 25, viewX: 25, viewY: -30, perspective: 0.6, dotSize: 1, pointsPerFrame: 700, colors: ["#ffffff", "#7dd3fc", "#6366f1"] }),
    P("Jellyfish", { rings: [{ r: 180, shape: "circle", speed: 1, ratio: 0.5, tiltX: 70, tiltY: 0 }, { r: 130, shape: "circle", speed: 8.04, ratio: 0.5, tiltX: 0, tiltY: 0 }, { r: 60, shape: "circle", speed: -16, ratio: 0.5, tiltX: 70, tiltY: 0 }],
        step: 0.0012, turns: 25, viewX: -25, viewY: 15, perspective: 0.7, dotSize: 1, pointsPerFrame: 700, colors: ["#f0abfc", "#818cf8", "#0ea5e9"] }),
    P("Glasses", { rings: [{ r: 160, shape: "circle", speed: 1, ratio: 0.5 }, { r: 160, shape: "circle", speed: -1, ratio: 0.5 }, { r: 80, shape: "circle", speed: 2, ratio: 0.5 }, { r: 80, shape: "circle", speed: 2, ratio: 0.5, tiltY: 180 }, { r: 42, shape: "circle", speed: 40.1, ratio: 0.5, tiltX: 70 }],
        fit: false, step: 0.0004, turns: 10, colorMode: "gradient", gradType: "reflected", colorAngle: 0, dotSize: 1, pointsPerFrame: 52, viewX: 35, viewY: 25, perspective: 0.4, colors: ["#fde68a", "#f59e0b", "#7c2d12"] }),
    // 3D with "Tilt follows path": the tilted planes precess with the ring before them.
    P("Gyroscope", { rings: [{ r: 190, shape: "circle", speed: 1, ratio: 0.5, tiltX: 0, tiltY: 0 }, { r: 120, shape: "circle", speed: 3.02, ratio: 0.5, tiltX: 60, tiltY: 0, follow: true }, { r: 50, shape: "circle", speed: -7, ratio: 0.5, tiltX: 0, tiltY: 40, follow: true }],
        step: 0.0015, turns: 50, viewX: 25, viewY: 30, perspective: 0.5, dotSize: 1, pointsPerFrame: 1000, colors: ["#fde047", "#f97316", "#7f1d1d"] }),
    P("Wobble", { rings: [{ r: 200, shape: "circle", speed: 1, ratio: 0.5, tiltX: 0, tiltY: 0 }, { r: 130, shape: "circle", speed: 5.04, ratio: 0.5, tiltX: 50, tiltY: 0, follow: true }],
        step: 0.0015, turns: 25, viewX: 30, viewY: -25, perspective: 0.6, dotSize: 1, pointsPerFrame: 700, colors: ["#a5f3fc", "#6366f1", "#d946ef"] }),
    P("Helix", { rings: [{ r: 180, shape: "circle", speed: 1, ratio: 0.5, tiltX: 0, tiltY: 0 }, { r: 100, shape: "circle", speed: 4.03, ratio: 0.5, tiltX: 45, tiltY: 0, follow: true }, { r: 60, shape: "circle", speed: -9, ratio: 0.5, tiltX: 45, tiltY: 0, follow: true }, { r: 30, shape: "circle", speed: 17, ratio: 0.5, tiltX: 0, tiltY: 50, follow: true }],
        step: 0.001, turns: 100, viewX: -20, viewY: 35, perspective: 0.5, dotSize: 1, pointsPerFrame: 1500, colors: ["#f0abfc", "#818cf8", "#0ea5e9"] }),
    P("Satellite", { rings: [{ r: 260, shape: "circle", speed: 1, ratio: 0.5, tiltX: 0, tiltY: 0 }, { r: 117, shape: "circle", speed: 2, ratio: 0.5, tiltX: 0, tiltY: 65, follow: true }, { r: 78, shape: "circle", speed: 11.05, ratio: 0.5, tiltX: 40, tiltY: 0, follow: true }],
        fit: false, step: 0.0012, turns: 20, viewX: 30, viewY: 25, perspective: 0.7, dotSize: 1, pointsPerFrame: 600, colors: ["#fbbf24", "#ef4444", "#7c3aed"] }),
    P("Interlock", { rings: [{ r: 195, shape: "circle", speed: 1, ratio: 0.5 }, { r: 136, shape: "ellipse", speed: 6, ratio: 0.5, tiltX: 75 }, { r: 136, shape: "ellipse", speed: -6, ratio: 0.5, tiltY: 75 }, { r: 26, shape: "circle", speed: 25.02, ratio: 0.5 }],
        fit: false, step: 0.0008, turns: 50, viewX: 35, viewY: -30, perspective: 0.5, dotSize: 1, pointsPerFrame: 800, colors: ["#67e8f9", "#a78bfa", "#f472b6"] }),
    // P("Snowflake", { r1: 200, r2: 70, r3: 35, s1: 6, s2: 12, turns: 1, dotSize: 1.5, colors: ["#e0f2fe", "#7dd3fc", "#38bdf8"] }),
    // P("Diamond ring", { r1: 190, r2: 90, r3: 0, s1: 7, s2: 1, shape1: "square", shape2: "circle", shape3: "circle", turns: 1, dotSize: 2, colors: ["#fbbf24", "#fb7185", "#e879f9"] }),
    // P("Flat spiral", { r1: 210, r2: 110, r3: 30, s1: 13, s2: 2, shape1: "ellipse", shape2: "ellipse", shape3: "ellipse", ratio: 0.3, step: 0.002, turns: 1, colors: ["#38bdf8", "#34d399", "#fde047"] }),
    // P("Crown", { r1: 180, r2: 80, r3: 50, s1: 8, s2: -16, turns: 1, dotSize: 2, colors: ["#facc15", "#f97316", "#dc2626"] }),
    // P("Dream", { r1: 220, r2: 100, r3: 20, s1: 9.5, s2: 4.5, turns: 2, step: 0.002, dotSize: 1, colors: ["#818cf8", "#f0abfc", "#67e8f9"] }),
];

function loadJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (e) { return fallback; }
}

// Draws a curve on a small canvas the way the main canvas would show it, and returns it
// as a JPEG data URL. Long curves are sampled more coarsely (but still go all the way round).
function renderThumb(params) {
    const S = THUMB_SIZE;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d");
    g.fillStyle = "#000";
    g.fillRect(0, 0, S, S);
    // Stored params may be an older format or incomplete: normalise the rings the way applyParams does.
    params = { ...params, rings: ringsFromParams(params, DEFAULT_RINGS) || DEFAULT_RINGS };
    paintCurve(g, params, S, cw || 800, { maxPoints: THUMB_MAX_POINTS, boost: 1.6 });
    return c.toDataURL("image/jpeg", 0.85);
}

// ----- stored curves -----
function loadGallery() {
    const items = loadJson(GALLERY_KEY, []);
    return Array.isArray(items) ? items.filter(it => it && typeof it.params === "object" && it.params) : [];
}
let galleryItems = loadGallery();

function storeGallery() {
    try {
        localStorage.setItem(GALLERY_KEY, JSON.stringify(galleryItems));
        return true;
    } catch (e) {
        showMessage("Could not save to the gallery: the browser storage is full or unavailable.", "danger");
        return false;
    }
}

function saveToGallery(params = null) { // the current form, or the given params (from the History list)
    const errors = params ? [] : validateInputs();
    if (errors.length)
        return showMessage("Fix the highlighted fields first: " + errors.map(e => e.msg).join(". ") + ".", "danger");
    if (galleryItems.length >= GALLERY_MAX_ITEMS)
        return showMessage(`The gallery is full (${GALLERY_MAX_ITEMS} curves). Delete one first.`, "warning");
    params = params || getParams();
    const now = new Date();
    const item = {
        id: "u" + now.getTime().toString(36) + Math.random().toString(36).slice(2, 6),
        name: now.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }),
        time: now.getTime(), params, thumb: renderThumb(params),
    };
    galleryItems.unshift(item);
    if (!storeGallery()) { galleryItems.shift(); return; }
    showMessage("Saved to the gallery.", "success");
    renderGallery();
}

function deleteFromGallery(id) {
    galleryItems = galleryItems.filter(it => it.id !== id);
    storeGallery();
    renderGallery();
}

function renameInGallery(id, name) {
    const it = galleryItems.find(x => x.id === id);
    name = name.trim().slice(0, 40);
    if (it && name && name !== it.name) { it.name = name; storeGallery(); }
    renderGallery();
}

// Replaces a card's label with a text field; Enter or leaving the field saves, Escape cancels.
function startRename(id, label) {
    const it = galleryItems.find(x => x.id === id);
    const input = document.createElement("input");
    input.type = "text";
    input.className = "gcard-rename";
    input.value = it.name;
    input.maxLength = 40;
    input.setAttribute("aria-label", "Name");
    let done = false;
    const finish = save => { if (done) return; done = true; save ? renameInGallery(id, input.value) : renderGallery(); };
    input.addEventListener("keydown", e => {
        if (e.key === "Enter") { e.stopPropagation(); finish(true); }
        else if (e.key === "Escape") { e.stopPropagation(); finish(false); }
    });
    input.addEventListener("blur", () => finish(true));
    label.replaceWith(input);
    input.focus();
    input.select();
}

// Saves the gallery as a JSON file (names and parameters; thumbnails are made again on import).
function exportGallery() {
    if (!galleryItems.length)
        return showMessage("Nothing to export: save a curve to the gallery first.", "warning");
    const data = { app: "spirograph-gallery", version: 1,
        items: galleryItems.map(({ name, time, params }) => ({ name, time, params })) };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
    a.download = "rosette-gallery.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showMessage(`Exported ${galleryItems.length} curve${galleryItems.length === 1 ? "" : "s"}.`, "success");
}

// The raw field values (also the unparsed ones), to put the form back exactly as it was.
function snapshotForm() {
    return { fields: FIELDS.map(f => { const el = document.getElementById(f.id); return f.type === "bool" ? el.checked : el.value; }), rings: readRings(false) };
}
function restoreForm(state) {
    FIELDS.forEach((f, i) => { const el = document.getElementById(f.id); if (f.type === "bool") el.checked = state.fields[i]; else el.value = state.fields[i]; });
    setRings(state.rings); // also syncs
}
const FORM_DEFAULTS = snapshotForm(); // the page's initial values

// Adds the curves of an exported file to the gallery (skipping invalid ones and, past the limit, the rest).
function importGallery(file) {
    if (!file)
        return;
    file.text().then(text => {
        const data = JSON.parse(text);
        if (!data || data.app !== "spirograph-gallery" || !Array.isArray(data.items))
            throw new Error("this is not a Rosette gallery file");
        const before = galleryItems.slice();
        const formState = snapshotForm(); // validating goes through the form fields; put them back after
        const fresh = [];
        let added = 0, skipped = 0;
        for (const raw of data.items) {
            if (galleryItems.length + fresh.length >= GALLERY_MAX_ITEMS || !raw || typeof raw.params !== "object" || !raw.params) { skipped++; continue; }
            try {
                // run the params through the form's own rules: apply them, read them back, validate
                restoreForm(FORM_DEFAULTS); // keys the item lacks get defaults, not the previous item's values
                applyParams(raw.params);
                if (validateInputs().length) throw new Error("invalid");
                const params = getParams();
                fresh.push({
                    id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                    name: String(raw.name || "Imported").slice(0, 40),
                    time: Number.isFinite(raw.time) ? raw.time : Date.now(),
                    params, thumb: "", // made one per frame below
                });
                added++;
            } catch (e) { skipped++; }
        }
        restoreForm(formState);
        validateInputs(); // clears any highlight left by a rejected curve
        galleryItems = [...fresh, ...galleryItems];
        if (!storeGallery()) galleryItems = before;
        renderGallery();
        ensureItemThumbs();
        showMessage(`Imported ${added} curve${added === 1 ? "" : "s"}` + (skipped ? `, skipped ${skipped} (invalid or gallery full).` : "."), skipped && !added ? "warning" : "success");
    }).catch(e => showMessage("Could not import: " + e.message, "danger"));
}

// The star on the canvas: filled when the current settings are in "My gallery".
const starBtn = document.getElementById("starBtn");
let starTimer = 0;
function updateStar() {
    cancelAnimationFrame(starTimer);
    starTimer = requestAnimationFrame(() => {
        const key = JSON.stringify(getParams());
        const saved = galleryItems.some(it => JSON.stringify(it.params) === key);
        starBtn.setAttribute("aria-pressed", saved);
        starBtn.title = saved ? "In your gallery (click to remove)" : "Add to gallery";
    });
}
function starCurrent() {
    if (starBtn.getAttribute("aria-pressed") !== "true")
        return saveToGallery();
    const key = JSON.stringify(getParams()); // filled: take the curve (every saved copy of it) out again
    galleryItems = galleryItems.filter(it => JSON.stringify(it.params) !== key);
    storeGallery();
    renderGallery();
    showMessage("Removed from the gallery.", "success");
}
document.addEventListener("input", updateStar);
document.addEventListener("change", updateStar);

function openFromGallery(params) {
    resetView();
    applyParams(params);
    galleryDialog.close();
    draw(true);
}

// ----- the sheet -----
const galleryDialog = document.getElementById("gallery");
const presetGrid = document.getElementById("presetGrid");
const myGrid = document.getElementById("myGrid");
const myEmpty = document.getElementById("myEmpty");
let presetThumbs = null; // { presetId: dataURL }, from the cache or made on first open

function card(name, thumb, onOpen, onDelete, onRename) {
    const el = document.createElement("div");
    el.className = "gcard";
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gcard-open";
    b.title = "Open " + name;
    const img = document.createElement("img");
    img.alt = "";
    img.width = img.height = THUMB_SIZE / 2;
    if (thumb) img.src = thumb;
    else { img.src = BLANK_IMG; img.className = "pending"; } // no src would show a broken-image frame
    img.dataset.name = name;
    const label = document.createElement("span");
    label.textContent = name;
    b.append(img, label);
    b.addEventListener("click", onOpen);
    el.append(b);
    if (onRename) {
        const r = document.createElement("button");
        r.type = "button";
        r.className = "gcard-rename-btn";
        r.title = "Rename " + name;
        r.setAttribute("aria-label", "Rename " + name);
        r.textContent = "\u270e";
        r.addEventListener("click", () => onRename(label));
        el.append(r);
    }
    if (onDelete) {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "gcard-delete";
        d.title = "Delete " + name;
        d.setAttribute("aria-label", "Delete " + name);
        d.textContent = "×";
        d.addEventListener("click", onDelete);
        el.append(d);
    }
    return el;
}

function renderGallery() {
    presetGrid.replaceChildren(...PRESETS.map(pr =>
        card(pr.name, presetThumbs && presetThumbs[pr.id], () => openFromGallery(pr.params))));
    myGrid.replaceChildren(...galleryItems.map(it => {
        return card(it.name, it.thumb, () => openFromGallery(it.params), () => deleteFromGallery(it.id), label => startRename(it.id, label));
    }));
    myEmpty.classList.toggle("hidden", galleryItems.length > 0);
    document.getElementById("myCount").textContent = galleryItems.length ? `(${galleryItems.length})` : "";
    updateStar();
}

// Presets and My gallery are two tabs, so a long list of saved curves is not buried under the presets.
function showGalleryTab(name) {
    const mine = name === "mine";
    presetGrid.hidden = mine;
    document.getElementById("myPanel").hidden = !mine;
    document.getElementById("tabPresets").setAttribute("aria-selected", String(!mine));
    document.getElementById("tabMine").setAttribute("aria-selected", String(mine));
    document.querySelector("#gallery .sheet-body").scrollTop = 0;
    try { localStorage.setItem(GALLERY_TAB_KEY, name); } catch (e) { /* storage unavailable */ }
}
document.querySelectorAll("[data-gtab]").forEach(b => b.addEventListener("click", () => showGalleryTab(b.dataset.gtab)));

// Makes the missing thumbnails of saved curves (e.g. after an import), one per animation frame.
let itemThumbsRunning = false;
function ensureItemThumbs() {
    if (itemThumbsRunning || !galleryItems.some(it => !it.thumb))
        return;
    itemThumbsRunning = true;
    const failed = new Set();
    const next = () => {
        const it = galleryItems.find(x => !x.thumb && !failed.has(x));
        if (!it) {
            itemThumbsRunning = false;
            storeGallery();
            return;
        }
        try {
            it.thumb = renderThumb(it.params);
            const img = myGrid.children[galleryItems.indexOf(it)]?.querySelector("img");
            if (img) { img.src = it.thumb; img.classList.remove("pending"); }
        } catch (e) { failed.add(it); } // leave the placeholder
        requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
}

// Makes the missing preset thumbnails one per animation frame, then caches them.
function ensurePresetThumbs() {
    if (presetThumbs)
        return;
    const cached = loadJson(PRESET_THUMBS_KEY, null);
    presetThumbs = cached && cached.version === THUMB_VERSION ? { ...cached.thumbs } : {};
    const todo = PRESETS.filter(pr => !presetThumbs[pr.id]);
    renderGallery();
    const next = () => {
        const pr = todo.shift();
        if (!pr) {
            try { localStorage.setItem(PRESET_THUMBS_KEY, JSON.stringify({ version: THUMB_VERSION, thumbs: presetThumbs })); } catch (e) { /* only a cache */ }
            return;
        }
        try {
            presetThumbs[pr.id] = renderThumb(pr.params);
            const img = [...presetGrid.querySelectorAll("img")].find(i => i.dataset.name === pr.name);
            if (img) { img.src = presetThumbs[pr.id]; img.classList.remove("pending"); }
        } catch (e) { /* leave the placeholder */ }
        requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
}

function openGallery() {
    galleryItems = loadGallery(); // another tab may have changed it
    renderGallery();
    let tab = "presets";
    try { if (localStorage.getItem(GALLERY_TAB_KEY) === "mine") tab = "mine"; } catch (e) { /* storage unavailable */ }
    showGalleryTab(tab);
    ensurePresetThumbs();
    ensureItemThumbs();
    galleryDialog.showModal();
}

galleryDialog.addEventListener("click", e => { if (e.target === galleryDialog) galleryDialog.close(); }); // backdrop

document.getElementById("galleryImportFile").addEventListener("change", e => {
    importGallery(e.target.files[0]);
    e.target.value = ""; // so the same file can be chosen again
});
