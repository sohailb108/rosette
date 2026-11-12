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
var dotSize = 3;

var videoBtn = document.getElementById("saveVideo");
var imageBtn = document.getElementById("saveImage");

var canvas = document.getElementById("myCanvas");
var canvasContainer = document.getElementById("canvasContainer");
var ctx = canvas.getContext("2d");

var didClear = true;
var isRecording = false;
var intervals = [];

document.getElementsByTagName("body")[0].addEventListener("keyup", function (event) {
    event.preventDefault();
    if (event.keyCode === 13) {
        draw(didClear);
    }
});


if (window.matchMedia("(orientation: portrait)").matches) {
    canvasContainer.style.height = canvasContainer.getClientRects()[0].width + 'px';
} else {
    canvasContainer.style.width = canvasContainer.getClientRects()[0].height + 'px';
    canvasContainer.style.height = canvasContainer.getClientRects()[0].height + 'px';
}

canvas.width = canvasContainer.getClientRects()[0].width;
canvas.height = canvasContainer.getClientRects()[0].height;

var cw = canvas.width;
var ch = canvas.height;
console.log("canvas: ", cw, ch);

document.getElementById("txtRadius1").value = roundTo5(220 / (800 / canvas.height));
document.getElementById("txtRadius2").value = roundTo5(110 / (800 / canvas.height));
document.getElementById("txtRadius3").value = roundTo5(22 / (800 / canvas.height));

var recorder = new CanvasRecorder(canvas);

draw(true);

//-----------------------------------------------------------------------------

function cleanup() {
    for (let i of intervals)
        clearInterval(i);
    intervals = [];

    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, cw, ch);
    // ctx.clearRect(0, 0, 800, 800);
}

function draw(doClear) {
    window.scrollTo(0, 0);

    didClear = doClear;
    if (doClear)
        cleanup();

    readInputs();
    addText();

    var gradient = ctx.createLinearGradient(0, 0, cw, ch);
    gradient.addColorStop("0", color1);
    gradient.addColorStop("0.5", color2);
    gradient.addColorStop("1.0", color3);

    // Fill with gradient
    ctx.strokeStyle = gradient;
    ctx.lineWidth = dotSize;
    // ctx.strokeStyle = "#FF0000";

    if (doAnimate) {
        imageBtn.classList.add("disabled");
        videoBtn.disabled = true;
        DrawCirclesDelayed(cw, ch, () => {
            console.log("done");
            videoBtn.disabled = false;
            imageBtn.classList.remove("disabled");
        });
    }
    else
        DrawCircles(cw, ch);

    // DrawCircles(800, 800, 200, 100, 20, 500, 5, 0.01, 2);


    function DrawCirclesDelayed(w, h, callback) {
        let old_x = r1 + r2 + r3 + w / 2;
        let old_y = h / 2;
        let a = 0;

        if (!isRecording) {
            isRecording = true;
            recorder.start();
        }

        let busy = false;

        let interval = setInterval(() => {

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
                    clearInterval(interval);
                    i = intervals.indexOf(interval);
                    if (i > -1)
                        intervals.splice(i, 1);

                    busy = false;

                    setTimeout(() => {
                        recorder.stop();
                        isRecording = false;
                    }, 1000);

                    if (callback)
                        callback();

                    return;
                }

                [x, y] = calcNext(a);
                if (putDots)
                    ctx.strokeRect(x, y, 1, 1);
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

        intervals.push(interval);
    }

    function DrawCircles(w, h) {
        ctx.beginPath();
        old_x = r1 + r2 + r3 + w / 2;
        old_y = h / 2;
        if (!putDots)
            ctx.moveTo(old_x, old_y);


        // Pen p = new Pen(Color.DarkCyan, 1);
        for (a = 0; a < turns * 2 * Math.PI + step; a += step) {
            [x, y] = calcNext(a);
            if (putDots)
                ctx.strokeRect(x, y, dotSize, dotSize);
            else
                ctx.lineTo(x, y);
            old_x = x;
            old_y = y;
        }

        ctx.stroke();
    }

    function calcNext(a) {
        b = a * s1;
        c = a * s2;

        // x = calcEllipseX(a, r1, r1 / 2) + calcCircleX(b, r2) + calcCircleX(c, r3) + cw / 2;
        // y = calcEllipseY(a, r1, r1 / 2) + calcCircleY(b, r2) + calcCircleY(c, r3) + ch / 2;

        // x = caclSqrX(a, r1) + calcCircleX(b, r2) + calcCircleX(c, r3) + cw / 2;
        // y = caclSqrY(a, r1) + calcCircleY(b, r2) + calcCircleY(c, r3) + ch / 2;

        x = r1 * Math.cos(a) + r2 * Math.cos(b) + r3 * Math.cos(c) + cw / 2;
        y = r1 * Math.sin(a) + r2 * Math.sin(b) + r3 * Math.sin(c) + ch / 2;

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
    recorder.save('spirograph.webm');
}

function saveImage() {
    var link = document.getElementById('saveImage');
    // link.href = canvas.toDataURL("image/png").replace(/^data:image\/[^;]/, 'data:application/octet-stream');
    link.href = canvas.toDataURL();
}


function addText() {
    ctx.font = "10pt Tahoma";
    ctx.fillStyle = "gray";
    ctx.fillText(`R1=${r1}, R2=${r2}, R3=${r3}, S1=${s1}, S2=${s2}, P=${step}, T=${turns}, Colors: ${color1}, ${color2}, ${color3}`, 10, ch - 10);
}

function loadParams() {
    ({ r1, r2, r3, s1, s2, step, turns, color1, color2, color3, doAnimate, pause } = JSON.parse(localStorage.getItem("Params")));
    writeInputs();
}

function saveParams() {
    var params = { r1, r2, r3, s1, s2, step, turns, color1, color2, color3, doAnimate, pause: pauseDuration };
    // console.log(params);
    localStorage.setItem("Params", JSON.stringify(params));
}

function toClipboard() {
    var params = { r1, r2, r3, s1, s2, step, turns, color1, color2, color3, dotSize, putDots, doAnimate, pause: pauseDuration };
    navigator.clipboard.writeText(JSON.stringify(params));
}

function fromClipboard() {
    navigator.clipboard.readText().then(text => {
        ({ r1, r2, r3, s1, s2, step, turns, color1, color2, color3, dotSize, useDots, doAnimate, pause } = JSON.parse(text));
        writeInputs();
    });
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
}

function roundTo5(x) {
    return Math.ceil((x + 1) / 5) * 5;
}
