"use strict";

// The About sheet: opened from the version badge (top bar) or the version line in the Share menu (phones).

const aboutDialog = document.getElementById("aboutSheet");

function openAbout() {
    document.getElementById("aboutVersion").textContent = "Rosette " + document.getElementById("appVersion").textContent;
    document.getElementById("exportMenu").open = false;
    aboutDialog.showModal();
}

aboutDialog.addEventListener("click", e => { if (e.target === aboutDialog) aboutDialog.close(); }); // backdrop
