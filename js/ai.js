"use strict";

// "AI" sheet: a prompt to give any chatbot (it answers with the parameters of a curve), and a box to
// paste the answer into. Nothing is sent anywhere: the user copies and pastes by hand.

const aiDialog = document.getElementById("aiSheet");
const aiTheme = document.getElementById("aiTheme");
const aiPromptBox = document.getElementById("aiPrompt");
const aiAnswer = document.getElementById("aiAnswer");
const aiError = document.getElementById("aiError");

const AI_PROMPT = `You design curves for a Rosette web app (a spirograph). Reply with ONLY one JSON object: the first character of your reply is "{" and the last is "}". No explanation, no markdown, no code fence, no comments, no trailing commas, numbers as numbers (not strings), and no other curly braces anywhere in the reply. The object describes one visually striking curve.

You cannot draw the curve or look at it, so design it with the rules below and check the numbers carefully before you answer (see "Check before you answer"). Think it through first if you can; the reply itself is only the JSON.

## How the curve is made
Rings are chained. Ring 1 is centred on the canvas. Each next ring's centre sits at the end of the previous ring's radius, and the tip of the LAST ring draws the curve. Each ring has:
- "r": radius in pixels (number > 0)
- "shape": "circle" | "square" | "rectangle" | "ellipse" (circle is the safe default; square and rectangle give corners, ellipse gives flattened loops)
- "speed": rotation speed relative to ring 1. Ring 1 always has speed 1. The others can be any number, positive or negative (negative turns the other way)
- "ratio": height / width, used only by "ellipse" and "rectangle"; use 0.5 for the others
- "tiltX", "tiltY" (optional): degrees (-180 to 180) that tilt the plane the ring turns in, for a 3D look; 0 and 0 = flat. Tilting some rings by 30-70 degrees gives a woven, spherical look. "follow": true (optional, rings 2 and up, needs a tilt) makes the tilt turn with the previous ring so the plane precesses, for more twisted 3D shapes; "followSpeed" (optional number, only with follow) sets how fast the tilt turns instead of the previous ring's speed

The curve is sampled at angles 0, step, 2*step, ... up to turns * 2π (the angle of ring 1). Every ring turns at its own multiple of that angle, so the curve closes after "turns" full turns of ring 1 when every speed times turns is a whole number (a speed of 7.05 needs turns 20, because 7.05 * 20 = 141).

## Pick a style that fits the theme
Read the theme as a mood, a structure and a palette, not as a picture: the curve cannot draw a literal jellyfish, but it can have a jellyfish's soft symmetry and glow. Choose one of these families (or a mix) and vary it, so not every answer looks the same:
- Dense lace: 3 or 4 circle rings, a big speed contrast, one speed slightly off a whole number, thin connected lines, many turns (step 0.001-0.002). Looks like a net or a mandala. Good for delicate, organic, cosmic themes.
- Bold rosette: 2 or 3 rings with whole-number or simple-ratio speeds (for example 1, 5, -7 or 1, 3, 12), turns 1-3, wider lines (2-3) or dots, step 0.005-0.01. Few clear petals and loops. Good for geometric, floral, graphic themes. Square or rectangle rings give sharp, crystalline corners.
- Woven 3D: 3 or 4 rings with tilts of 30-70 degrees, viewX / viewY 20-40, perspective 0.3-0.5, thin lines. Looks like a sphere of thread or a shell. Good for deep, volumetric, spatial themes.

## Making any curve interesting
1. Ring radii decrease: ring 1 about 200-230, ring 2 40-70% of that, ring 3 10-50% of ring 2 (so the rings reach about 200-330 in total; "fit": true scales them down to fit).
2. Use a big speed contrast: ring 2 around 3 to 13, ring 3 around -7 to -25 (the opposite sign of ring 2). Avoid equal speeds on neighbouring rings (the rings cancel).
3. For dense lace, make at least one speed slightly off a whole number (7.05, -13.2, 4.02): each turn then lands slightly rotated from the last, and the lines fan out into a net instead of a plain flower.
4. Choose "turns" so the curve closes: the fractional part of each speed must be a multiple of 1/turns. Speed 7.05 needs turns 20, 6.04 needs 25, 9.1 needs 10, 4.02 needs 50, 13.2 needs 5. Whole-number speeds close with turns 1 (or any whole number).
5. Choose "step" so the fastest ring moves at most about 0.02 rad per point: step <= 0.02 / max(|speed|). Bold curves can use a larger step, but never more than 0.5 / max(|speed|) (beyond that the picture breaks into a sampling pattern).
6. Keep the total points, turns * 6.2832 / step, between about 2,000 and 3,000,000.
7. Prefer symmetry and a clear focal centre over noise.

## Colour
The canvas is black. Pick a harmonious palette of 2 to 5 colours that suits the theme (analogous hues, or one hue with a bright accent), and keep every stop bright enough to be seen on black: avoid very dark colours except as the outer end of a radial fade. Radial works best from a bright centre colour to a deeper edge colour. "curve" mode shows the colours along the line from start to end and suits long, flowing curves.

## Output format (exactly these keys; add "perspective" and "depthCue" only if you use them)
{
  "rings": [
    {"r": 220, "shape": "circle", "speed": 1, "ratio": 0.5},
    {"r": 140, "shape": "circle", "speed": 7.05, "ratio": 0.5},
    {"r": 60, "shape": "circle", "speed": -13, "ratio": 0.5}
  ],
  "step": 0.0015,
  "turns": 20,
  "fit": true,
  "colorMode": "gradient",
  "gradType": "radial",
  "colorAngle": 180,
  "stops": [[0, "#22d3ee"], [0.5, "#a78bfa"], [1, "#f472b6"]],
  "dotSize": 1,
  "putDots": false,
  "doAnimate": true,
  "pointsPerFrame": 600,
  "caption": true,
  "viewX": 0,
  "viewY": 0
}

Field rules:
- "colorMode": "gradient" (colour by position, uses gradType), "curve" (colours run along the line from start to end) or "solid" (first stop only).
- "gradType": "linear" | "reflected" | "radial" | "angular". For "radial" use colorAngle 180; for the others colorAngle is a direction in degrees (0-360).
- "stops": 2 to 5 colours as [position from 0 to 1, "#rrggbb"], positions ascending, the first at 0 and the last at 1.
- "dotSize": line width. 1 (up to 1.5) for dense curves, 2-3 for sparse or bold ones.
- "putDots": false for connected lines (dense curves), true for separate dots (only sensible for sparse curves).
- "pointsPerFrame": animation speed, about total points / 3000, rounded, at least 20.
- "viewX", "viewY": degrees (-180 to 180) that turn the whole curve in 3D before it is shown (0 = as is). 20-40 gives a gentle perspective on tilted rings.
- "perspective": 0 to 0.9 (optional): makes the near parts of a tilted or turned curve bigger and the far parts smaller; 0.3-0.6 looks natural. "depthCue": true (optional) also fades and thins the far parts.
- "fit": true scales the radii down so the curve fits the canvas.
For a woven 3D curve, tilts go inside the rings, for example {"r": 140, "shape": "circle", "speed": 7.05, "ratio": 0.5, "tiltX": 55, "tiltY": 20}, together with "viewX": 25, "viewY": 30, "perspective": 0.4.

## Check before you answer
1. Ring 1 has speed 1, every radius is above 0, and there are at most 50 rings.
2. For every speed, speed * turns is a whole number (or the curve is meant to stay open and dense; then use a large turns such as 50-200 with a step small enough for the point limit).
3. step <= 0.02 / max(|speed|) for dense curves, and turns * 6.2832 / step is under 3,000,000. Recompute it with your final numbers.
4. All colours are bright enough for a black background, and stops run from 0 to 1 in ascending order.
5. The reply is one valid JSON object and nothing else.

Design one curve inspired by: {THEME}`;

function aiPromptText() {
    return AI_PROMPT.replace("{THEME}", () => aiTheme.value.trim() || "anything you like, surprise me");
}

function openAI() {
    aiPromptBox.value = aiPromptText();
    aiAnswer.value = "";
    setAIError("");
    aiDialog.showModal();
    aiTheme.focus();
}

function setAIError(text) {
    aiError.textContent = text;
    aiError.classList.toggle("hidden", !text);
}

function copyAIPrompt() {
    navigator.clipboard.writeText(aiPromptText())
        .then(() => showMessage("Prompt copied. Paste it into a chatbot.", "success"))
        .catch(() => { // no clipboard permission: show the text so it can be copied by hand
            document.getElementById("aiPromptDetails").open = true;
            aiPromptBox.value = aiPromptText();
            aiPromptBox.select();
            showMessage("Could not copy automatically. The prompt is selected: press Ctrl+C.", "warning");
        });
}

function pasteAIAnswer() {
    navigator.clipboard.readText()
        .then(text => { aiAnswer.value = text; setAIError(""); aiAnswer.focus(); })
        .catch(() => setAIError("Could not read the clipboard. Paste into the box with Ctrl+V instead."));
}

// The first {...} object in the text (chatbots often add a sentence or a code fence around it).
function extractJson(text) {
    const start = text.indexOf("{"), end = text.lastIndexOf("}");
    if (start < 0 || end < start)
        throw new Error("no { ... } object found in the text");
    return JSON.parse(text.slice(start, end + 1));
}

function drawAIAnswer() {
    let params;
    try {
        params = extractJson(aiAnswer.value);
        if (!params || typeof params !== "object" || Array.isArray(params))
            throw new Error("not an object");
    } catch (e) {
        setAIError("That is not valid JSON: " + e.message + ".");
        return;
    }
    const before = getParams();
    try {
        applyParams(params);
    } catch (e) {
        setAIError("The parameters were not accepted: " + e.message + ".");
        return;
    }
    const errors = validateInputs(true);
    if (errors.length) { // keep the sheet open, and leave what was on the canvas as it was
        applyParams(before);
        setAIError("Cannot draw this: " + errors.map(e => e.msg).join("; ") + ". Ask the chatbot to fix it.");
        return;
    }
    applyParams(before);
    recordDrawn(); // settings edited since the last draw are not lost
    resetView();
    applyParams(params);
    aiDialog.close();
    draw(true);
    schedulePreview();
}

aiTheme.addEventListener("input", () => { aiPromptBox.value = aiPromptText(); });
aiAnswer.addEventListener("input", () => setAIError(""));
aiDialog.addEventListener("click", e => { if (e.target === aiDialog) aiDialog.close(); });
