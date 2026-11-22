// Installable/offline support: registers the service worker and, when a new version has
// been downloaded, offers a reload instead of swapping files under the user mid-drawing.
if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").then((reg) => {
            const offer = (worker) => showUpdateBar(worker);
            if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
            reg.addEventListener("updatefound", () => {
                const worker = reg.installing;
                worker.addEventListener("statechange", () => {
                    if (worker.state === "installed" && navigator.serviceWorker.controller) offer(worker);
                });
            });
        }).catch(() => { /* no service worker: the app still works online */ });

        // A first install also fires controllerchange (clients.claim); only an update should reload.
        const hadController = !!navigator.serviceWorker.controller;
        let reloading = false;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
            if (!hadController || reloading) return;
            reloading = true;
            location.reload();
        });
    });
}

function showUpdateBar(worker) {
    if (document.getElementById("updateBar")) return;
    const bar = document.createElement("div");
    bar.id = "updateBar";
    bar.setAttribute("role", "status");
    bar.innerHTML = '<span>A new version is available.</span><button type="button" class="btn" data-update>Reload</button><button type="button" class="btn icon" data-dismiss aria-label="Later">&times;</button>';
    bar.querySelector("[data-update]").addEventListener("click", () => worker.postMessage("skipWaiting"));
    bar.querySelector("[data-dismiss]").addEventListener("click", () => bar.remove());
    document.body.appendChild(bar);
}
