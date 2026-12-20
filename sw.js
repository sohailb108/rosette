// Offline cache. Bump CACHE_VERSION on every release so installed copies pick up the new files.
const CACHE_VERSION = "4.15.3";
const CACHE = "rosette-" + CACHE_VERSION;
const FILES = [
    "./",
    "index.html",
    "api.html",
    "style.css",
    "main.js",
    "manifest.webmanifest",
    "lib/CanvasRecorder.js",
    "js/about.js",
    "js/ai.js",
    "js/canvas.js",
    "js/changes.js",
    "js/colors.js",
    "js/controls.js",
    "js/curve.js",
    "js/gallery.js",
    "js/api.js",
    "js/gizmo.js",
    "js/history.js",
    "js/normalize.js",
    "js/orbit.js",
    "js/params.js",
    "js/pwa.js",
    "js/preview.js",
    "js/random.js",
    "js/render.js",
    "js/sheet.js",
    "js/spin.js",
    "js/ui.js",
    "js/video.js",
    "js/whatsnew.js",
    "js/zoom.js",
    "icons/icon.svg",
    "icons/icon-192.png",
    "icons/icon-512.png",
    "icons/icon-maskable-512.png",
    "icons/apple-touch-icon.png",
    "icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
    // No skipWaiting here: the page asks the user first (see js/pwa.js).
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener("message", (event) => {
    if (event.data === "skipWaiting") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => (k.startsWith("spirograph-") || k.startsWith("rosette-")) && k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

// Cache first (the app is static and versioned by CACHE_VERSION); anything else goes to the network.
self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;
    event.respondWith(
        caches.match(event.request, { ignoreSearch: true })
            .then((hit) => hit || fetch(event.request))
            .catch(() => event.request.mode === "navigate" ? caches.match("index.html") : Response.error())
    );
});
