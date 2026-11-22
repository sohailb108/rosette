"use strict";

// The info sheet: About, Help and API tabs. It opens from the i button beside the title, from the version
// badge, or from the version line in the Share menu (phones), on the tab last used (About at first).

const aboutDialog = document.getElementById("aboutSheet");
let aboutTab = "about";

function showAboutTab(name) {
    aboutTab = name;
    for (const b of aboutDialog.querySelectorAll("[data-atab]")) {
        const on = b.dataset.atab === name;
        b.setAttribute("aria-selected", String(on));
        document.getElementById(b.getAttribute("aria-controls")).hidden = !on;
    }
    aboutDialog.querySelector(".sheet-body").scrollTop = 0;
}

function openAbout() {
    document.getElementById("aboutVersion").textContent = "Rosette " + document.getElementById("appVersion").textContent;
    document.getElementById("exportMenu").open = false;
    showAboutTab(aboutTab);
    aboutDialog.showModal();
}

aboutDialog.querySelectorAll("[data-atab]").forEach(b => b.addEventListener("click", () => showAboutTab(b.dataset.atab)));
aboutDialog.addEventListener("click", e => { if (e.target === aboutDialog) aboutDialog.close(); }); // backdrop
