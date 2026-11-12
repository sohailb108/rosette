// CanvasRecorder.js - smusamashah
// To record canvas effitiently using MediaRecorder
// https://github.com/SMUsamaShah/CanvasRecorder
// https://webrtc.github.io/samples/src/content/capture/canvas-record/

function CanvasRecorder(canvas, video_bits_per_sec) {
    var recordedBlobs = [];
    var mediaRecorder = null;
    var self = this;

    // Preferred formats, best first.
    var types = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
    ];
    var supportedType = null;
    var stream = null;

    if (typeof MediaRecorder !== "undefined" && typeof canvas.captureStream === "function") {
        for (var i = 0; i < types.length; i++) {
            if (MediaRecorder.isTypeSupported(types[i])) {
                supportedType = types[i];
                break;
            }
        }
        // A fixed frame rate keeps the video running even when the canvas is not changing.
        if (supportedType)
            stream = canvas.captureStream(30);
    }

    this.isSupported = function () { return stream !== null; };
    this.hasData = function () { return recordedBlobs.length > 0; };
    this.onstop = null; // optional callback, called once a recording has fully stopped
    this.onflush = null; // optional callback: data was delivered while paused or stopped, so save() is safe
    this.start = startRecording;
    this.stop = stopRecording;
    this.pause = pauseRecording;
    this.resume = resumeRecording;
    this.reset = resetRecording;
    this.isActive = function () { return !!mediaRecorder && mediaRecorder.state !== 'inactive'; };
    this.save = download;

    // Returns true if recording started.
    function startRecording() {
        if (!stream)
            return false;

        var options = {
            mimeType: supportedType,
            videoBitsPerSecond: video_bits_per_sec || 2500000 // 2.5Mbps
        };

        recordedBlobs = [];
        var mr;
        try {
            mr = new MediaRecorder(stream, options);
        } catch (e) {
            console.error('Exception while creating MediaRecorder:', e);
            return false;
        }
        mediaRecorder = mr;

        // Ignore events from a recorder that has since been replaced by a new one.
        mr.onstop = function () {
            if (mr === mediaRecorder && typeof self.onstop === 'function')
                self.onstop();
        };
        mr.ondataavailable = function (event) {
            if (mr !== mediaRecorder)
                return;
            if (event.data && event.data.size > 0)
                recordedBlobs.push(event.data);
            if (mr.state !== 'recording' && typeof self.onflush === 'function')
                self.onflush();
        };
        mr.start(100); // collect 100ms of data blobs
        return true;
    }

    function stopRecording() {
        if (!mediaRecorder || mediaRecorder.state === 'inactive')
            return;
        mediaRecorder.stop();
    }

    // Pauses and asks for the data so far, so that save() works while paused.
    // The video keeps one continuous timeline across pause/resume.
    function pauseRecording() {
        if (!mediaRecorder || mediaRecorder.state !== 'recording')
            return;
        mediaRecorder.pause();
        mediaRecorder.requestData();
    }

    function resumeRecording() {
        if (mediaRecorder && mediaRecorder.state === 'paused')
            mediaRecorder.resume();
    }

    // Stops any recording and throws away the data.
    function resetRecording() {
        var mr = mediaRecorder;
        mediaRecorder = null; // events from the old recorder are now ignored
        recordedBlobs = [];
        if (mr && mr.state !== 'inactive')
            mr.stop();
    }

    function download(file_name) {
        if (recordedBlobs.length === 0)
            return;
        const name = file_name || 'recording.webm';
        const blob = new Blob(recordedBlobs, { type: supportedType });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        }, 100);
    }
}
