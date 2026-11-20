"use strict";

// Start-up: everything else is defined by the scripts loaded before this one (see index.html).
// A first visit starts with the Cosmos curve from the gallery.
// On a phone the caption (2-3 lines of parameters under the picture) costs too much room, so it starts off there.
// A saved session or a shared link keeps its own setting.
if (window.matchMedia("(max-width: 900px)").matches)
    document.getElementById("chkCaption").checked = false;
if (!restoreParams())
    applyParams(PRESETS.find(pr => pr.id === "cosmos").params);
draw(true);
