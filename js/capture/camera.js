// =====================================================================
// STEP 2 - FACE CAPTURE  (starts here)
// Camera + MediaPipe face tracking, pose matching, auto-capture of the 8 photos,
// camera switches off after the 8th photo.
// HTML for this step: #step-section-2 in index.html
// =====================================================================

function initializeCamera() {
    initializeCameraAndAI();
}

function allPhotosCaptured() {
    return capturedPhotos.every(Boolean);
}

// Entering the capture step: reopen the camera, or show the "all done" state if 8 photos already exist.
function enterCaptureStep() {
    renderPoseList();
    renderThumbnailTray();
    if (allPhotosCaptured()) {
        showCaptureComplete();
    } else {
        initializeCameraAndAI();
    }
}

async function initializeCameraAndAI() {
    if (cameraStarting) return;
    cameraStarting = true;

    const videoEl = document.getElementById('webcam-feed');
    const fallbackEl = document.getElementById('camera-fallback');
    const doneEl = document.getElementById('camera-done-overlay');

    captureComplete = false;
    if (doneEl) doneEl.classList.add('hidden');

    // Release any previous stream before opening a new one.
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: "user"
            },
            audio: false
        });

        // The student left the capture step while the permission prompt was open.
        if (currentStep !== 2) {
            stream.getTracks().forEach(track => track.stop());
            return;
        }

        mediaStream = stream;
        videoEl.srcObject = mediaStream;
        await videoEl.play();
        fallbackEl.classList.add('hidden');

        if (!faceMesh && typeof window.FaceMesh !== 'undefined') {
            faceMesh = new window.FaceMesh({
                locateFile: (file) => `${APP_CONFIG.mediapipeBaseUrl}${file}`
            });

            faceMesh.setOptions({
                maxNumFaces: 2,   // 2 so that a second person in the frame can be detected
                refineLandmarks: true,
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5
            });

            faceMesh.onResults(onFaceMeshResults);
        }

        startProcessingLoop();
    } catch (err) {
        console.error("Camera / AI initialization error:", err);
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            mediaStream = null;
        }
        fallbackEl.classList.remove('hidden');
    } finally {
        cameraStarting = false;
    }

    renderPoseList();
    renderThumbnailTray();
}

function startProcessingLoop() {
    const videoEl = document.getElementById('webcam-feed');
    const myLoop = ++loopId;   // a newer loop (or stopCamera) invalidates this one
    resetQualityState();

    async function processFrame() {
        if (myLoop !== loopId) return;
        if (videoEl && !videoEl.paused && !videoEl.ended && faceMesh && !isProcessingFrame) {
            isProcessingFrame = true;
            try {
                await faceMesh.send({ image: videoEl });
            } catch (e) {
                console.warn("FaceMesh process frame warning:", e);
            }
            isProcessingFrame = false;
        }
        if (mediaStream && myLoop === loopId) {
            animFrameId = requestAnimationFrame(processFrame);
        }
    }

    if (animFrameId) cancelAnimationFrame(animFrameId);
    animFrameId = requestAnimationFrame(processFrame);
}

function stopCamera() {
    loopId++;
    if (animFrameId) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
    }
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }
    const videoEl = document.getElementById('webcam-feed');
    if (videoEl) {
        videoEl.pause();
        videoEl.srcObject = null;
    }
    resetHoldProgress();
    clearMeshCanvas();
    resetQualityState();
}

function clearMeshCanvas() {
    const canvas = document.getElementById('mesh-canvas');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
}

