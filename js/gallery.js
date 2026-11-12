"use strict";

// The gallery: built-in presets plus curves the user saved, each shown as a small thumbnail.
// Thumbnails are drawn on an offscreen canvas and cached as small JPEGs in localStorage:
//  - saved curves keep their thumbnail inside their entry (made once, when saved);
//  - presets get theirs the first time the gallery is opened (one per animation frame, so
//    the page never stalls) and are cached until THUMB_VERSION changes.

const GALLERY_KEY = "Gallery";              // [{ id, name, time, params, thumb }]
const PRESET_THUMBS_KEY = "GalleryPresetThumbs"; // { version, thumbs: { presetId: dataURL } }
const THUMB_VERSION = 1;  // bump when thumbnail drawing changes, to drop cached preset thumbnails
const THUMB_SIZE = 192;   // pixels (shown at about half that, so it is sharp on HiDPI screens)
const THUMB_MAX_POINTS = 60000;
const GALLERY_MAX_ITEMS = 60;
const BLANK_IMG = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const P = (name, o) => ({
    id: name.toLowerCase().replace(/\W+/g, "-"), name,
    params: {
        version: PARAMS_VERSION, shape1: "circle", shape2: "circle", shape3: "circle", ratio: 0.5, fit: true,
        step: 0.002, dotSize: 1.5, putDots: false, doAnimate: true, pointsPerFrame: 60,
        color1: "magenta", color2: "yellow", color3: "red", ...o,
    },
});
const PRESETS = [
    P("Lace", { r1: 230, r2: 115, r3: 25, s1: 7.01, s2: 3.03, step: 0.005, turns: 100, dotSize: 2, putDots: true, pointsPerFrame: 400 }),
    P("Star flower", { r1: 200, r2: 90, r3: 40, s1: 6, s2: -9, turns: 1, color1: "#38bdf8", color2: "#a78bfa", color3: "#f472b6" }),
    P("Fine web", { r1: 200, r2: 70, r3: 30, s1: 17, s2: -23, step: 0.001, turns: 1, dotSize: 1, color1: "#34d399", color2: "#22d3ee", color3: "#818cf8" }),
    P("Rosette", { r1: 180, r2: 120, r3: 0, s1: 5, s2: 1, turns: 1, dotSize: 2, color1: "#fbbf24", color2: "#f87171", color3: "#c084fc" }),
    P("Square dance", { r1: 190, r2: 80, r3: 30, s1: 4, s2: -7, shape1: "square", shape2: "circle", shape3: "circle", turns: 1, color1: "#f472b6", color2: "#fb923c", color3: "#facc15" }),
    P("Ellipse bloom", { r1: 200, r2: 100, r3: 40, s1: 3, s2: 8, shape1: "ellipse", shape2: "ellipse", shape3: "circle", ratio: 0.4, turns: 1, color1: "#60a5fa", color2: "#e879f9", color3: "#fb7185" }),
    P("Tight knot", { r1: 160, r2: 140, r3: 60, s1: 11, s2: -4, step: 0.001, turns: 1, dotSize: 1, color1: "#ffffff", color2: "#7dd3fc", color3: "#6366f1" }),
    P("Cogwheel", { r1: 210, r2: 50, r3: 25, s1: 12, s2: 24, turns: 1, color1: "#a3e635", color2: "#2dd4bf", color3: "#38bdf8" }),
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

    const p = { ...params, cx: S / 2, cy: S / 2 };
    p.rings = ringsOf(p);
    const mainSize = cw || 800;               // what the real canvas would be like
    const k = S / mainSize;                   // real pixels -> thumbnail pixels
    const total = p.rings.reduce((sum, ring) => sum + ringExtent(ring, p.ratio), 0);
    const maxTotal = mainSize / 2 - p.dotSize;
    p.scale = (p.fit && total > maxTotal ? maxTotal / total : 1) * k;
    if (pointCount(p) > THUMB_MAX_POINTS)
        p.step = p.turns * TWO_PI / THUMB_MAX_POINTS;
    const n = pointCount(p);

    const gradient = g.createLinearGradient(0, 0, S, S);
    gradient.addColorStop(0, p.color1);
    gradient.addColorStop(0.5, p.color2);
    gradient.addColorStop(1, p.color3);
    g.strokeStyle = g.fillStyle = gradient;
    g.lineWidth = Math.max(1, p.dotSize * k * 1.6);

    if (p.putDots) {
        const d = Math.max(1, p.dotSize * k * 1.6);
        for (let i = 0; i <= n; i++) {
            const pt = pointAt(p, i);
            g.fillRect(pt.x - d / 2, pt.y - d / 2, d, d);
        }
    } else {
        g.beginPath();
        for (let i = 0; i <= n; i++) {
            const pt = pointAt(p, i);
            if (i) g.lineTo(pt.x, pt.y); else g.moveTo(pt.x, pt.y);
        }
        g.stroke();
    }
    return c.toDataURL("image/jpeg", 0.85);
}

// ----- stored curves -----
let galleryItems = loadJson(GALLERY_KEY, []);

function storeGallery() {
    try {
        localStorage.setItem(GALLERY_KEY, JSON.stringify(galleryItems));
        return true;
    } catch (e) {
        showMessage("Could not save to the gallery: the browser storage is full or unavailable.", "danger");
        return false;
    }
}

function saveToGallery() {
    const errors = validateInputs();
    if (errors.length)
        return showMessage("Fix the highlighted fields first: " + errors.map(e => e.msg).join(". ") + ".", "danger");
    if (galleryItems.length >= GALLERY_MAX_ITEMS)
        return showMessage(`The gallery is full (${GALLERY_MAX_ITEMS} curves). Delete one first.`, "warning");
    const params = getParams();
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

function openFromGallery(params) {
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

function card(name, thumb, onOpen, onDelete) {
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
        if (!it.thumb) { try { it.thumb = renderThumb(it.params); } catch (e) { /* keep placeholder */ } }
        return card(it.name, it.thumb, () => openFromGallery(it.params), () => deleteFromGallery(it.id));
    }));
    myEmpty.classList.toggle("hidden", galleryItems.length > 0);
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
    galleryItems = loadJson(GALLERY_KEY, []); // another tab may have changed it
    renderGallery();
    ensurePresetThumbs();
    galleryDialog.showModal();
}

galleryDialog.addEventListener("click", e => { if (e.target === galleryDialog) galleryDialog.close(); }); // backdrop
