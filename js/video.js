"use strict";

// Video recording of the drawing (see lib/CanvasRecorder.js).

// Videos are recorded from a hidden canvas that always holds just the square drawing
// area (no caption strip). Its size never changes during a session, even though the
// visible canvas grows with each draw with "Keep previous drawing", so one video can span several draws.
const recCanvas = document.createElement("canvas");
const recCtx = recCanvas.getContext("2d");

let videoRecording = false; // the recorder is running (not paused / not started)

const recorder = new CanvasRecorder(recCanvas);
if (recorder.isSupported()) {
    // Save Video is only enabled while the recorder is paused and has delivered its data.
    recorder.onflush = () => { videoBtn.disabled = videoRecording || !recorder.hasData(); };
} else {
    videoBtn.hidden = true;
}

// Video session: started by the first animated draw after a clear draw, paused when an
// animation ends or is interrupted, and resumed by the next animated kept draw.
function beginVideo() {
    if (!recorder.isSupported())
        return;
    if (recorder.isActive())
        recorder.resume();
    else if (!recorder.start())
        return;
    videoRecording = true;
    captureFrame();
}

function pauseVideo() {
    if (!videoRecording)
        return;
    videoRecording = false;
    recorder.pause();
}

// Throws the video away (new canvas, or a canvas of a different size).
function resetVideo() {
    videoRecording = false;
    recorder.reset();
    videoBtn.disabled = true;
}

function captureFrame() {
    if (videoRecording)
        recCtx.drawImage(canvas, 0, 0, recCanvas.width, recCanvas.height, 0, 0, recCanvas.width, recCanvas.height);
}

function saveVideo() {
    if (videoRecording || !recorder.hasData())
        return;
    recorder.save('spirograph.webm');
}
