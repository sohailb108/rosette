const MAX_POINTS = 5000000; // cap on points per drawing
const COLOR_IDS = ["txtColor1", "color2", "txtColor3"];

var r1 = null;
var r2 = null;
var r3 = null;
var s1 = null;
var s2 = null;
var step = null;
var turns = null;
var color1 = null;
var color2 = null;
var color3 = null;
var doAnimate = null;
var pauseDuration = null;
var putDots = true;
var dotSize = 2;
var fitToCanvas = true;
var fitScale = 1; // factor applied to all radii so the drawing fits the canvas

var videoBtn = document.getElementById("saveVideo");
var imageBtn = document.getElementById("saveImage");

var canvas = document.getElementById("myCanvas");
var ctx = canvas.getContext("2d");

var didClear = true;
var isRecording = false;
var currentAnimation = null; // { interval, stopTimer } while an animation (or its recording tail) is active

// Enter draws, except when focus is on something that handles Enter itself.
document.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" || event.repeat)
        return;
    if (event.target.closest("button, a, select, textarea, input[type=checkbox]"))
        return;
    event.preventDefault();
    draw(didClear);
});

// Clear the "invalid" highlight as soon as the user edits a field.
document.addEventListener("input", function (event) {
    event.target.classList.remove("is-invalid");
});


// Drawing size in CSS pixels. The canvas buffer is scaled by devicePixelRatio so it is sharp on HiDPI screens.
var cw, ch;
sizeCanvas();

// Setting the buffer size clears the canvas and resets the context state.
function sizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    cw = Math.floor(canvas.clientWidth);
    ch = Math.floor(canvas.clientHeight);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// When the layout changes the canvas size, resize the buffer (which clears it) and say so.
var resizeTimer;
new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (Math.floor(canvas.clientWidth) === cw && Math.floor(canvas.clientHeight) === ch)
            return;
        stopAnimation();
        sizeCanvas();
        cleanup();
        showMessage("The canvas was resized and cleared. Press Draw New to redraw.", "warning");
    }, 250);
}).observe(canvas);

var recorder = new CanvasRecorder(canvas);
// Save Video is only enabled once the recorder has stopped and has data.
recorder.onstop = () => { videoBtn.disabled = !recorder.hasData(); };

draw(true);

//-----------------------------------------------------------------------------

function stopAnimation() {
    if (!currentAnimation)
        return;
    clearInterval(currentAnimation.interval);
    clearTimeout(currentAnimation.stopTimer);
    currentAnimation = null;

    if (isRecording) {
        isRecording = false;
        recorder.stop();
    }
    imageBtn.classList.remove("disabled");
}

function cleanup() {
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, cw, ch);
}

// Checks the form without changing any state. Highlights bad fields and returns a list of messages.
function validateInputs() {
    const errors = [];
    const el = id => document.getElementById(id);
    el("message").classList.add("d-none");
    document.querySelectorAll(".is-invalid").forEach(e => e.classList.remove("is-invalid"));

    const bad = (id, msg) => { el(id).classList.add("is-invalid"); errors.push({ id, msg }); };
    const num = (id, label, ok, needs) => {
        const raw = el(id).value.trim();
        const v = +raw;
        if (raw === "" || !Number.isFinite(v))
            bad(id, `${label} must be a number`);
        else if (!ok(v))
            bad(id, `${label} must be ${needs}`);
        return v;
    };

    for (const [id, label] of [["txtRadius1", "Radius1"], ["txtRadius2", "Radius2"], ["txtRadius3", "Radius3"]])
        num(id, label, v => v >= 0, "0 or more");
    num("txtSpeed1", "Speed2", () => true);
    num("txtSpeed2", "Speed3", () => true);
    const stepV = num("txtStep", "Step", v => v > 0, "greater than 0");
    const turnsV = num("txtTurns", "Turns", v => v > 0, "greater than 0");
    num("txtDotSize", "Line/Dot Width", v => v > 0, "greater than 0");
    num("txtPause", "Interval", v => v >= 0, "0 or more");

    if (stepV > 0 && turnsV > 0 && turnsV * 2 * Math.PI / stepV > MAX_POINTS)
        bad("txtTurns", `Turns / Step would draw more than ${MAX_POINTS.toLocaleString()} points; reduce Turns or increase Step`);

    for (const id of COLOR_IDS) {
        const v = el(id).value.trim();
        if (!CSS.supports("color", v))
            bad(id, `"${v}" is not a valid colour`);
    }
    return errors;
}

function draw(doClear) {
    const errors = validateInputs();
    if (errors.length) {
        document.getElementById(errors[0].id).focus();
        showMessage(errors.map(e => e.msg).join(". ") + ".", "danger");
        return;
    }

    window.scrollTo(0, 0);
    readInputs();

    // Scale the radii down if they don't fit, or warn that the drawing will be clipped.
    fitScale = 1;
    const total = r1 + r2 + r3;
    const maxTotal = Math.min(cw, ch) / 2 - dotSize;
    if (total > maxTotal) {
        if (fitToCanvas)
            fitScale = maxTotal / total;
        else
            showMessage(`Radius1 + Radius2 + Radius3 (${total}) is larger than the canvas allows (${Math.floor(maxTotal)}), so the drawing will be clipped. Enable "Fit to canvas" to scale it down.`, "warning");
    }

    var gradient = ctx.createLinearGradient(0, 0, cw, ch);
    gradient.addColorStop("0", color1);
    gradient.addColorStop("0.5", color2);
    gradient.addColorStop("1.0", color3);

    // Only after validation: cancel any running animation, then optionally clear.
    stopAnimation();
    didClear = doClear;
    if (doClear) {
        cleanup();
        addText();
    }

    ctx.strokeStyle = gradient;
    ctx.fillStyle = gradient;
    ctx.lineWidth = dotSize;

    if (doAnimate) {
        imageBtn.classList.add("disabled");
        videoBtn.disabled = true;
        DrawCirclesDelayed(cw, ch, () => {
            console.log("done");
            imageBtn.classList.remove("disabled");
        });
    }
    else
        DrawCircles(cw, ch);

    // DrawCircles(800, 800, 200, 100, 20, 500, 5, 0.01, 2);


    function DrawCirclesDelayed(w, h, callback) {
        let old_x = fitScale * (r1 + r2 + r3) + w / 2;
        let old_y = h / 2;
        let a = 0;

        if (!isRecording) {
            isRecording = true;
            recorder.start();
        }

        let busy = false;

        const animation = { interval: null, stopTimer: null };
        currentAnimation = animation;

        animation.interval = setInterval(() => {

            if (busy)
                return;
            busy = true;

            let n = 1;
            if (pauseDuration < 10)
                n = 100 - (pauseDuration * 10);
            // if (dur < 1)
            //     n = 100 * (1 - dur);
            // else if (dur < 10)
            //     n = 10 - dur;

            if (!putDots) {
                ctx.beginPath();
                ctx.moveTo(old_x, old_y);
            }

            for (; n > 0; n--) {

                if (a > turns * 2 * Math.PI) {
                    if (!putDots)
                        ctx.stroke();
                    clearInterval(animation.interval);
                    busy = false;

                    // Keep recording briefly so the last frames are captured. stopAnimation()
                    // cancels this timer if a new draw starts first.
                    animation.stopTimer = setTimeout(() => {
                        currentAnimation = null;
                        isRecording = false;
                        recorder.stop();
                    }, 1000);

                    if (callback)
                        callback();

                    return;
                }

                [x, y] = calcNext(a);
                if (putDots)
                    plot(x, y);
                else
                    ctx.lineTo(x, y);
                old_x = x;
                old_y = y;

                a += step;
            }
            if (!putDots)
                ctx.stroke();
            busy = false;
        }, pauseDuration);
    }

    function DrawCircles(w, h) {
        ctx.beginPath();
        old_x = fitScale * (r1 + r2 + r3) + w / 2;
        old_y = h / 2;
        if (!putDots)
            ctx.moveTo(old_x, old_y);


        // Pen p = new Pen(Color.DarkCyan, 1);
        for (a = 0; a < turns * 2 * Math.PI + step; a += step) {
            [x, y] = calcNext(a);
            if (putDots)
                plot(x, y);
            else
                ctx.lineTo(x, y);
            old_x = x;
            old_y = y;
        }

        ctx.stroke();
    }

    // Draws one dot, centred on (x, y); shared by animated and static modes.
    function plot(x, y) {
        ctx.beginPath();
        ctx.arc(x, y, dotSize / 2, 0, 2 * Math.PI);
        ctx.fill();
    }

    function calcNext(a) {
        b = a * s1;
        c = a * s2;

        // x = calcEllipseX(a, r1, r1 / 2) + calcCircleX(b, r2) + calcCircleX(c, r3) + cw / 2;
        // y = calcEllipseY(a, r1, r1 / 2) + calcCircleY(b, r2) + calcCircleY(c, r3) + ch / 2;

        // x = caclSqrX(a, r1) + calcCircleX(b, r2) + calcCircleX(c, r3) + cw / 2;
        // y = caclSqrY(a, r1) + calcCircleY(b, r2) + calcCircleY(c, r3) + ch / 2;

        x = fitScale * (r1 * Math.cos(a) + r2 * Math.cos(b) + r3 * Math.cos(c)) + cw / 2;
        y = fitScale * (r1 * Math.sin(a) + r2 * Math.sin(b) + r3 * Math.sin(c)) + ch / 2;

        return [x, y];
    }

    function calcCircleX(a, r) {
        return r * Math.cos(a);
    }
    function calcCircleY(a, r) {
        return r * Math.sin(a);
    }

    function caclSqrX(a, r) {
        let p4 = Math.PI / 4;
        a = a % (2 * Math.PI);
        if (a >= 0 && a < p4)
            return r;
        else if (a >= p4 && a < 3 * p4)
            return r * Math.cos(a);
        else if (a >= 3 * p4 && a < 5 * p4)
            return -r;
        else if (a >= 5 * p4 && a < 7 * p4)
            return r * Math.cos(a);
        else
            return r;
    }

    function caclSqrY(a, r) {
        let p4 = Math.PI / 4;
        a = a % (2 * Math.PI);
        if (a >= 0 && a < p4)
            return r * Math.sin(a);
        else if (a >= p4 && a < 3 * p4)
            return r;
        else if (a >= 3 * p4 && a < 5 * p4)
            return r * Math.sin(a);
        else if (a >= 5 * p4 && a < 7 * p4)
            return -r;
        else
            return r * Math.sin(a);
    }

    function calcEllipseX(a, r1, r2) {
        let r = (r1 * r2) / Math.sqrt(r1 * r1 * Math.sin(a) * Math.sin(a) + r2 * r2 * Math.cos(a) * Math.cos(a));
        return r * Math.cos(a);
    }
    function calcEllipseY(a, r1, r2) {
        let r = (r1 * r2) / Math.sqrt(r1 * r1 * Math.sin(a) * Math.sin(a) + r2 * r2 * Math.cos(a) * Math.cos(a));
        return r * Math.sin(a);
    }


}

function saveVideo() {
    if (!recorder.hasData())
        return;
    recorder.save('spirograph.webm');
}

function saveImage() {
    var link = document.getElementById('saveImage');
    // link.href = canvas.toDataURL("image/png").replace(/^data:image\/[^;]/, 'data:application/octet-stream');
    link.href = canvas.toDataURL();
}


// Draws the parameter caption at the bottom of the canvas. Called only after the
// canvas is cleared, so captions from "Draw Over" don't pile up. Long text is
// wrapped on word boundaries to fit the canvas width.
function addText() {
    const size = 12, margin = 10;
    const mode = putDots ? `dots ${dotSize}px` : `lines ${dotSize}px`;
    const text = `R1=${r1}, R2=${r2}, R3=${r3}, S1=${s1}, S2=${s2}, P=${step}, T=${turns}, ${mode}, Colors: ${color1}, ${color2}, ${color3}`;

    ctx.font = `${size}px sans-serif`;
    ctx.fillStyle = "gray";

    const lines = [];
    let line = "";
    for (const word of text.split(" ")) {
        const test = line ? line + " " + word : word;
        if (line && ctx.measureText(test).width > cw - 2 * margin) {
            lines.push(line);
            line = word;
        } else
            line = test;
    }
    lines.push(line);

    const lineHeight = size * 1.3;
    lines.forEach((l, k) => ctx.fillText(l, margin, ch - margin - (lines.length - 1 - k) * lineHeight));
}

var messageTimer;

// Shows a short inline message under the Save/Load/Copy/Paste buttons.
// type is a Bootstrap alert colour: success, warning or danger.
function showMessage(text, type) {
    const el = document.getElementById("message");
    el.className = `alert alert-${type} py-1 px-2 mt-2 mb-0`;
    el.textContent = text;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => el.classList.add("d-none"), type === "success" ? 2500 : 6000);
}

function getParams() {
    readInputs();
    return { r1, r2, r3, s1, s2, step, turns, color1, color2, color3, dotSize, putDots, fit: fitToCanvas, doAnimate, pause: pauseDuration };
}

// Applies the keys that are present and valid; missing/invalid keys keep their current value.
function applyParams(p) {
    if (!p || typeof p !== "object")
        throw new Error("not an object");

    readInputs();
    const num = (v, old) => (v !== null && v !== "" && Number.isFinite(+v)) ? +v : old;
    const str = (v, old) => (typeof v === "string" && v !== "") ? v : old;
    const bool = (v, old) => (typeof v === "boolean") ? v : old;

    r1 = num(p.r1, r1);
    r2 = num(p.r2, r2);
    r3 = num(p.r3, r3);
    s1 = num(p.s1, s1);
    s2 = num(p.s2, s2);
    step = num(p.step, step);
    turns = num(p.turns, turns);
    color1 = str(p.color1, color1);
    color2 = str(p.color2, color2);
    color3 = str(p.color3, color3);
    dotSize = num(p.dotSize, dotSize);
    putDots = bool(p.putDots, bool(p.useDots, putDots));
    fitToCanvas = bool(p.fit, fitToCanvas);
    doAnimate = bool(p.doAnimate, bool(p.animate, doAnimate));
    pauseDuration = num(p.pause, num(p.pauseDuration, pauseDuration));
    writeInputs();
}

function loadParams() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem("Params"));
        if (saved === null)
            return showMessage("No saved parameters found.", "warning");
        applyParams(saved);
        showMessage("Parameters loaded.", "success");
    } catch (e) {
        showMessage("Could not load saved parameters: " + e.message, "danger");
    }
}

function saveParams() {
    localStorage.setItem("Params", JSON.stringify(getParams()));
    showMessage("Parameters saved.", "success");
}

function toClipboard() {
    navigator.clipboard.writeText(JSON.stringify(getParams()))
        .then(() => showMessage("Parameters copied.", "success"))
        .catch(e => showMessage("Could not copy to clipboard: " + e.message, "danger"));
}

function fromClipboard() {
    navigator.clipboard.readText()
        .then(text => applyParams(JSON.parse(text)))
        .then(() => showMessage("Parameters pasted.", "success"))
        .catch(e => showMessage("Could not paste parameters: " + e.message, "danger"));
}

function readInputs() {
    r1 = +document.getElementById("txtRadius1").value;
    r2 = +document.getElementById("txtRadius2").value;
    r3 = +document.getElementById("txtRadius3").value;
    s1 = +document.getElementById("txtSpeed1").value;
    s2 = +document.getElementById("txtSpeed2").value;
    step = +document.getElementById("txtStep").value;
    turns = +document.getElementById("txtTurns").value;
    color1 = document.getElementById("txtColor1").value;
    color2 = document.getElementById("color2").value;
    color3 = document.getElementById("txtColor3").value;
    doAnimate = document.getElementById("chkAnimate").checked;
    pauseDuration = +document.getElementById("txtPause").value;
    putDots = document.getElementById("chkDots").checked;
    dotSize = +document.getElementById("txtDotSize").value;
    fitToCanvas = document.getElementById("chkFit").checked;
}

function writeInputs() {
    document.getElementById("txtRadius1").value = r1;
    document.getElementById("txtRadius2").value = r2;
    document.getElementById("txtRadius3").value = r3;
    document.getElementById("txtSpeed1").value = s1;
    document.getElementById("txtSpeed2").value = s2;
    document.getElementById("txtStep").value = step;
    document.getElementById("txtTurns").value = turns;
    document.getElementById("txtColor1").value = color1;
    document.getElementById("color2").value = color2;
    document.getElementById("txtColor3").value = color3;
    document.getElementById("chkAnimate").checked = doAnimate;
    document.getElementById("txtPause").value = pauseDuration;
    document.getElementById("chkDots").checked = putDots;
    document.getElementById("txtDotSize").value = dotSize;
    document.getElementById("chkFit").checked = fitToCanvas;
}
