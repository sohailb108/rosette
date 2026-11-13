"use strict";

// The axis guide on the canvas: shows where the X, Y and Z axes of the 3D view point, from the
// View X / View Y fields, as in a CAD viewport: X is right, Y is up and Z comes toward you when the view is 0
// (the canvas itself counts y downward, so the Y axis shown is the opposite of the canvas's y).
// It is an overlay (never part of the saved image). Clicking it turns the view back to the front (orbit.js).

const gizmoEl = document.getElementById("axisGizmo");
const GIZMO_AXES = [["X", "#ff5d5d"], ["Y", "#5fd35f"], ["Z", "#5da8ff"]];
const GIZMO_SIZE = 72, GIZMO_LEN = 21;

// The axes for view angles vx, vy: [{ name, color, x, y, z, near }] with x, y on the screen (unit length at most,
// y down) and z the depth, far ones first so that the near ones are drawn over them. near: 0 far .. 1 near.
function gizmoAxes(vx, vy) {
    const V = matMul(rotX(vx), rotY(vy)); // the same view as ringsOf (js/curve.js)
    return GIZMO_AXES.map(([name, color], j) => {
        const s = name === "Y" ? -1 : 1; // the canvas counts y downward: show Y the other way up
        const z = s * V[2][j];
        return { name, color, x: s * V[0][j], y: s * V[1][j], z, near: (z + 1) / 2 };
    }).sort((a, b) => a.z - b.z);
}

// Where an axis's tip and label are, relative to the guide's centre. An axis pointing at (or away from) the
// viewer has no length on screen: its label goes beside the centre.
function gizmoLayout(a) {
    const len = Math.hypot(a.x, a.y), flat = len > 0.25;
    return {
        tx: a.x * GIZMO_LEN, ty: a.y * GIZMO_LEN,
        lx: flat ? a.x * (GIZMO_LEN + 11) : 9, ly: flat ? a.y * (GIZMO_LEN + 11) : 9,
        opacity: +(0.4 + 0.6 * a.near).toFixed(2), radius: 2.5 + 1.5 * a.near,
    };
}

const gizmoAngleText = (vx, vy) => `${+vx.toFixed(1)}\u00b0 / ${+vy.toFixed(1)}\u00b0`;

function updateGizmo() {
    const vx = +document.getElementById("txtViewX").value || 0, vy = +document.getElementById("txtViewY").value || 0;
    const c = GIZMO_SIZE / 2;
    let svg = `<circle cx="${c}" cy="${c}" r="2.5" fill="#8a8aa0"/>`;
    for (const a of gizmoAxes(vx, vy)) {
        const l = gizmoLayout(a);
        svg += `<g opacity="${l.opacity}"><line x1="${c}" y1="${c}" x2="${(c + l.tx).toFixed(1)}" y2="${(c + l.ty).toFixed(1)}" stroke="${a.color}" stroke-width="2" stroke-linecap="round"/>` +
            `<circle cx="${(c + l.tx).toFixed(1)}" cy="${(c + l.ty).toFixed(1)}" r="${l.radius.toFixed(1)}" fill="${a.color}"/>` +
            `<text x="${(c + l.lx).toFixed(1)}" y="${(c + l.ly).toFixed(1)}" fill="${a.color}" text-anchor="middle" dominant-baseline="central">${a.name}</text></g>`;
    }
    gizmoEl.querySelector("svg").innerHTML = svg;
    gizmoEl.querySelector(".gizmo-angles").textContent = gizmoAngleText(vx, vy);
}

// Draws the same guide on a canvas context g, top-left corner at (x, y) (in the context's units), for a view
// of vx, vy degrees. Used for the saved image.
function paintGizmo(g, x, y, vx, vy) {
    const c = GIZMO_SIZE / 2;
    g.save();
    g.translate(x, y);
    g.lineCap = "round";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#8a8aa0";
    g.beginPath();
    g.arc(c, c, 2.5, 0, TWO_PI);
    g.fill();
    g.font = "700 11px sans-serif";
    for (const a of gizmoAxes(vx, vy)) {
        const l = gizmoLayout(a);
        g.globalAlpha = l.opacity;
        g.strokeStyle = g.fillStyle = a.color;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(c, c);
        g.lineTo(c + l.tx, c + l.ty);
        g.stroke();
        g.beginPath();
        g.arc(c + l.tx, c + l.ty, l.radius, 0, TWO_PI);
        g.fill();
        g.fillText(a.name, c + l.lx, c + l.ly);
    }
    g.globalAlpha = 1;
    g.font = "10px sans-serif";
    g.fillStyle = "#8b8ba3";
    g.fillText(gizmoAngleText(vx, vy), c, GIZMO_SIZE + 2);
    g.restore();
}

// "Axis guide in saved images" (a preference of this browser, off by default).
const GIZMO_IMAGE_KEY = "GizmoInImage";
const gizmoImageSwitch = document.getElementById("chkGizmoImage");
try { gizmoImageSwitch.checked = localStorage.getItem(GIZMO_IMAGE_KEY) === "on"; } catch (e) { /* storage may be blocked */ }
gizmoImageSwitch.addEventListener("change", () => {
    try { localStorage.setItem(GIZMO_IMAGE_KEY, gizmoImageSwitch.checked ? "on" : "off"); } catch (e) { /* only a preference */ }
});

document.querySelector(".panel").addEventListener("input", e => { if (e.target.id === "txtViewX" || e.target.id === "txtViewY") updateGizmo(); });

gizmoEl.addEventListener("pointerdown", e => e.stopPropagation()); // not the start of an orbit drag or a pan
gizmoEl.addEventListener("click", () => resetOrbitView());
