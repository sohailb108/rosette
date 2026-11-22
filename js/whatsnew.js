"use strict";

// "What's new" window, shown once on the first launch after an update. CHANGES (js/changes.js) is part of
// the app itself, so it always matches the running version and works offline. The last version the user
// has seen is kept in localStorage; every entry newer than it is listed.

const SEEN_VERSION_KEY = "rosette.seenVersion";

function versionParts(v) { return String(v).replace(/^v/, "").split(".").map(n => parseInt(n, 10) || 0); }
function isNewerVersion(a, b) {
    const x = versionParts(a), y = versionParts(b);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
}

// Decided now, before main.js draws and saves LastParams: no saved version but saved drawings means an
// existing user who updated from a release that did not track this yet (shows the newest entry only);
// neither means a fresh install (shows nothing).
const whatsNewState = (() => {
    const current = document.getElementById("appVersion").textContent.replace(/^v/, "");
    let seen = null, returning = false;
    try {
        seen = localStorage.getItem(SEEN_VERSION_KEY);
        returning = localStorage.getItem(LAST_PARAMS_KEY) !== null;
    } catch (e) { /* storage may be blocked: then nothing is shown */ }
    return { current, seen, returning };
})();

function whatsNewEntries() {
    const { current, seen, returning } = whatsNewState;
    if (seen === current) return [];
    if (seen === null && !returning) return [];
    const list = CHANGES.filter(e => e.changes && e.changes.length).sort((a, b) => isNewerVersion(a.version, b.version) ? -1 : 1);
    if (seen === null) return list.slice(0, 1);
    return list.filter(e => isNewerVersion(e.version, seen));
}

function showWhatsNew(entries) {
    const dlg = document.createElement("dialog");
    dlg.id = "whatsNewSheet";
    dlg.className = "sheet";
    dlg.setAttribute("aria-labelledby", "whatsNewTitle");
    const head = document.createElement("header");
    head.className = "sheet-head";
    const title = document.createElement("h2");
    title.id = "whatsNewTitle";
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
    const ok = document.createElement("button");
    ok.type = "button";
    ok.className = "btn primary";
    ok.textContent = "Got it";
    foot.appendChild(ok);
    dlg.append(head, body, foot);
    ok.addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); }); // backdrop
    dlg.addEventListener("close", () => dlg.remove());
    document.body.appendChild(dlg);
    dlg.showModal();
}

window.addEventListener("load", () => {
    const entries = whatsNewEntries();
    try { localStorage.setItem(SEEN_VERSION_KEY, whatsNewState.current); } catch (e) { /* only a convenience */ }
    if (entries.length) showWhatsNew(entries);
});
