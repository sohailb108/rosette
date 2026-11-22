// Installable/offline support: registers the service worker and, when a new version has
// been downloaded, offers a reload instead of swapping files under the user mid-drawing.
if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").then((reg) => {
            const offer = (worker) => showUpdate(worker);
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

// Tries to show a "What's new" pop-up with the changes since the installed version (changes.json is
// fetched from the network, never precached, so it is always the latest). Without a usable list
// (offline, bad file, nothing newer) it falls back to the plain bar.
function versionParts(v) { return String(v).replace(/^v/, "").split(".").map(n => parseInt(n, 10) || 0); }
function isNewerVersion(a, b) {
    const x = versionParts(a), y = versionParts(b);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
}

function showUpdate(worker) {
    if (document.getElementById("updateBar") || document.getElementById("updateSheet")) return;
    const installed = document.getElementById("appVersion").textContent;
    fetch("changes.json", { cache: "no-store" })
        .then(r => r.ok ? r.json() : Promise.reject())
        .then(list => {
            const entries = list.filter(e => e && isNewerVersion(e.version, installed) && Array.isArray(e.changes) && e.changes.length)
                .sort((a, b) => isNewerVersion(a.version, b.version) ? -1 : 1);
            if (entries.length) showUpdateSheet(worker, entries); else showUpdateBar(worker);
        })
        .catch(() => showUpdateBar(worker));
}

function showUpdateSheet(worker, entries) {
    const dlg = document.createElement("dialog");
    dlg.id = "updateSheet";
    dlg.className = "sheet";
    dlg.setAttribute("aria-labelledby", "updateTitle");
    const head = document.createElement("header");
    head.className = "sheet-head";
    const title = document.createElement("h2");
    title.id = "updateTitle";
    title.textContent = "What's new in " + entries[0].version;
    head.appendChild(title);
    const body = document.createElement("div");
    body.className = "sheet-body about-body";
    for (const e of entries) {
        if (entries.length > 1) {
            const h = document.createElement("h3");
            h.textContent = e.version;
            body.appendChild(h);
        }
        const ul = document.createElement("ul");
        for (const c of e.changes) {
            const li = document.createElement("li");
            li.textContent = c;
            ul.appendChild(li);
        }
        body.appendChild(ul);
    }
    const foot = document.createElement("footer");
    foot.className = "sheet-foot";
    const later = document.createElement("button");
    later.type = "button";
    later.className = "btn";
    later.textContent = "Later";
    const reload = document.createElement("button");
    reload.type = "button";
    reload.className = "btn primary";
    reload.textContent = "Update";
    foot.append(later, reload);
    dlg.append(head, body, foot);
    reload.addEventListener("click", () => worker.postMessage("skipWaiting"));
    later.addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); }); // backdrop
    dlg.addEventListener("close", () => { dlg.remove(); showUpdateBar(worker); }); // leaves the bar as a reminder
    document.body.appendChild(dlg);
    dlg.showModal();
}
