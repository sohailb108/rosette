"use strict";

// The axis guide on the canvas (like a CAD viewport's): shows where the X, Y and Z axes of the 3D view
// point, from the View X / View Y fields. X is right, Y is down and Z comes toward you when the view is 0.
// It is an overlay (never part of the saved image). Clicking it turns the view back to the front (orbit.js).

const gizmoEl = document.getElementById("axisGizmo");
const GIZMO_AXES = [["X", "#ff5d5d"], ["Y", "#5fd35f"], ["Z", "#5da8ff"]];
const GIZMO_SIZE = 72, GIZMO_LEN = 21;

function updateGizmo() {
    const vx = +document.getElementById("txtViewX").value || 0, vy = +document.getElementById("txtViewY").value || 0;
    const V = matMul(rotX(vx), rotY(vy)); // the same view as ringsOf (js/curve.js)
    const c = GIZMO_SIZE / 2;
    const axes = GIZMO_AXES.map(([name, color], j) => ({ name, color, x: V[0][j], y: V[1][j], z: V[2][j] }))
        .sort((a, b) => a.z - b.z); // far ones first, so near ones are drawn over them
    let svg = `<circle cx="${c}" cy="${c}" r="2.5" fill="#8a8aa0"/>`;
    for (const a of axes) {
        const near = (a.z + 1) / 2, o = +(0.4 + 0.6 * near).toFixed(2);
        const len = Math.hypot(a.x, a.y), tx = c + a.x * GIZMO_LEN, ty = c + a.y * GIZMO_LEN;
        // an axis pointing at (or away from) the viewer has no length on screen: put its label beside the centre
        const lx = len > 0.25 ? c + a.x * (GIZMO_LEN + 11) : c + 9, ly = len > 0.25 ? c + a.y * (GIZMO_LEN + 11) : c + 9;
        svg += `<g opacity="${o}"><line x1="${c}" y1="${c}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${a.color}" stroke-width="2" stroke-linecap="round"/>` +
            `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="${(2.5 + 1.5 * near).toFixed(1)}" fill="${a.color}"/>` +
            `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" fill="${a.color}" text-anchor="middle" dominant-baseline="central">${a.name}</text></g>`;
    }
    gizmoEl.querySelector("svg").innerHTML = svg;
    const fmt = v => +(+v).toFixed(1);
    gizmoEl.querySelector(".gizmo-angles").textContent = `${fmt(vx)}° / ${fmt(vy)}°`;
}

document.querySelector(".panel").addEventListener("input", e => { if (e.target.id === "txtViewX" || e.target.id === "txtViewY") updateGizmo(); });

gizmoEl.addEventListener("pointerdown", e => e.stopPropagation()); // not the start of an orbit drag or a pan
gizmoEl.addEventListener("click", () => resetOrbitView());
