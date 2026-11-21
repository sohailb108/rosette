"use strict";

// "AI" sheet: a prompt to give any chatbot (it answers with the parameters of a curve), and a box to
// paste the answer into. Nothing is sent anywhere: the user copies and pastes by hand.

const aiDialog = document.getElementById("aiSheet");
const aiTheme = document.getElementById("aiTheme");
const aiPromptBox = document.getElementById("aiPrompt");
const aiAnswer = document.getElementById("aiAnswer");
const aiError = document.getElementById("aiError");

const AI_PROMPT = `You design curves for a Rosette web app. Your final reply must be ONLY one JSON object: no explanation, no markdown, no code fence. It describes one visually striking curve. If you can open URLs, check your design first (see "Checking your design" below) and improve it before you answer.

## How the curve is made
Rings are chained. Ring 1 is centred on the canvas. Each next ring's centre sits at the end of the previous ring's radius, and the tip of the LAST ring draws the curve. Each ring has:
- "r": radius in pixels (number > 0)
- "shape": "circle" | "square" | "rectangle" | "ellipse" (circle is the safe default; square and ellipse give corners and flattened loops)
- "speed": rotation speed relative to ring 1. Ring 1 always has speed 1. The others can be any number, positive or negative (negative turns the other way)
- "ratio": height / width, used only by "ellipse" and "rectangle"; use 0.5 for the others
- "tiltX", "tiltY" (optional): degrees (-180 to 180) that tilt the plane the ring turns in, for a 3D look; 0 and 0 = flat. Tilting some rings by 30-70 degrees gives a woven, spherical look. "follow": true (optional, rings 2 and up, needs a tilt) makes the tilt turn with the previous ring so the plane precesses, for more twisted 3D shapes; "followSpeed" (optional number, only with follow) sets how fast the tilt turns instead of the previous ring's speed

The curve is sampled at angles 0, step, 2*step, ... up to turns * 2π (the angle of ring 1). It closes after "turns" full turns of ring 1 when every speed is a rational number whose denominator divides "turns".

## What makes a curve interesting
1. Use 3 or 4 rings with decreasing radii: ring 1 about 200-230, ring 2 40-70% of that, ring 3 10-50%.
2. Use a big speed contrast: ring 2 around 3 to 13, ring 3 around -7 to -25 (the opposite sign of ring 2).
3. Make at least one speed slightly off a whole number (7.05, -13.2, 4.02). Each turn then lands slightly rotated from the last, and the lines fan out into a dense lace or net instead of a plain flower.
4. Choose "turns" so the curve closes: the speed's fractional part must be a multiple of 1/turns. Speed 7.05 needs turns 20, 6.04 needs 25, 9.1 needs 10, 4.02 needs 50, 13.2 needs 5. Whole-number speeds close with turns 1.
5. Choose "step" so the fastest ring moves at most about 0.02 rad per point: step <= 0.02 / max(|speed|). Dense curves usually use 0.001-0.002.
6. Keep the total points (turns * 6.2832 / step) under 3,000,000.
7. Prefer symmetry and a clear focal centre over noise. Avoid equal speeds on neighbouring rings (the rings just cancel).

## Output format (exactly these keys)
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
- "stops": 2 to 5 colours as [position from 0 to 1, "#rrggbb"], positions ascending. Radial works best from a bright centre colour to a dark edge colour. Use harmonious palettes, not random hues.
- "dotSize": line width. 1 (up to 1.5) for dense curves, 2-3 for sparse ones.
- "putDots": false for connected lines (dense curves), true for separate dots.
- "pointsPerFrame": animation speed, about total points / 3000, rounded, at least 20.
- "viewX", "viewY": degrees (-180 to 180) that turn the whole curve in 3D before it is shown (0 = as is). Optional; 20-40 gives a gentle perspective on tilted rings.
- "perspective": 0 to 0.9 (optional): makes the near parts of a tilted or turned curve bigger and the far parts smaller; 0.3-0.6 looks natural. "depthCue": true (optional) also fades and thins the far parts.
- "fit": true scales the radii down so the curve fits the canvas.

## Checking your design (only if you can open URLs; otherwise skip this)
Keep the address SHORT: some tools limit its length. Leave out every value that has its default (turns 2, step 0.005, fit true, colorMode gradient, gradType radial, colorAngle 45, dotSize 2, putDots true, perspective 0, viewX 0, viewY 0, depthCue false, ring ratio 0.5, ring shape circle, tilts 0), but send every value that differs from those: the check must describe exactly the curve you will deliver. Write the parameters as plain keys instead of JSON:
- rings=r,shape,speed,ratio,tiltX,tiltY;... one ring per ";", a field left empty (or cut off at the end) takes its default. Example: rings=210;110,circle,7;40,,-19 (ring 1 has speed 1, shape "circle", ratio 0.5, no tilt).
- turns, step, fit (true/false), dotSize, colorMode, gradType, colorAngle, perspective, viewX, viewY and the other keys above are plain keys too: turns=5&step=0.004. Leave out what you don't change.
- stops=position:color;... CSS colours, and a hex colour needs no #. Example: stops=0:ff3df0;0.5:ffe14d;1:ff4d4d
(If you prefer, p=JSON also works; plain keys win over p.)
Open these addresses and read what the page shows:
- https://rosette-c2248a.gitlab.io/api.html?verb=validate&rings=...&turns=... : the page text is JSON with "ok", "errors" (what stops it from drawing) and "warnings" (keys that were ignored or replaced, e.g. a misspelt key or a bad shape). Fix every error and read every warning.
- https://rosette-c2248a.gitlab.io/api.html?verb=analyze&rings=...&turns=... : adds "analysis": whether the curve closes, how much of the canvas it fills (widthPct, heightPct), clipping, smoothness, "coveragePct" (how much of the picture has ink) and "hints" (a list of problems found; aim for none).
- https://rosette-c2248a.gitlab.io/api.html?verb=render&rings=...&size=600 : a PNG of the curve on black (add &bg=transparent for a transparent background). Look at it: is it striking, balanced and centred, with a clear focal point? If not, change the design and render again.
Check at most a few times, then answer with the final JSON object only (the full JSON, not the short form).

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
