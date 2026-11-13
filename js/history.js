"use strict";

// The History list: thumbnails of the pictures drawn on a clear canvas in this session (random.js
// keeps the entries). Thumbnails are made when a card scrolls into view, so a long history opens fast.

const historyDialog = document.getElementById("history");
const historyGrid = document.getElementById("historyGrid");
let thumbObserver = null;

function openHistory() {
    if (!randomHistory.length)
        return;
    thumbObserver?.disconnect();
    thumbObserver = new IntersectionObserver(entries => {
        for (const e of entries) {
            if (!e.isIntersecting)
                continue;
            thumbObserver.unobserve(e.target);
            const entry = randomHistory[+e.target.dataset.index];
            if (!entry)
                continue;
            try { entry.thumb ||= renderThumb(entry.params); } catch (err) { continue; } // leave the placeholder
            e.target.src = entry.thumb;
            e.target.classList.remove("pending");
        }
    }, { root: historyDialog.querySelector(".sheet-body"), rootMargin: "300px" });

    const total = randomHistory.length;
    const cards = [];
    for (let i = total - 1; i >= 0; i--) {
        const entry = randomHistory[i];
        const el = card(`#${i + 1}`, entry.thumb, () => { historyDialog.close(); goToHistory(i); });
        el.classList.toggle("current", i === historyPos);
        const img = el.querySelector("img");
        img.dataset.index = i;
        el.querySelector(".gcard-open").title = i === historyPos ? "The picture on the canvas" : "Draw picture #" + (i + 1) + " again";
        const save = document.createElement("button");
        save.type = "button";
        save.className = "gcard-save";
        save.title = "Save to my gallery";
        save.setAttribute("aria-label", "Save picture #" + (i + 1) + " to my gallery");
        save.textContent = "☆";
        save.addEventListener("click", () => saveToGallery(entry.params));
        el.append(save);
        if (!entry.thumb)
            thumbObserver.observe(img);
        cards.push(el);
    }
    historyGrid.replaceChildren(...cards);
    historyDialog.showModal();
    historyGrid.querySelector(".current")?.scrollIntoView({ block: "center" });
}

// Backdrop click closes the sheet, as in the gallery.
historyDialog.addEventListener("click", e => { if (e.target === historyDialog) historyDialog.close(); });
