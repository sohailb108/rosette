"use strict";

// Start-up: everything else is defined by the scripts loaded before this one (see index.html).
// A first visit starts with the Cosmos curve from the gallery.
if (!restoreParams())
    applyParams(PRESETS.find(pr => pr.id === "cosmos").params);
draw(true);
