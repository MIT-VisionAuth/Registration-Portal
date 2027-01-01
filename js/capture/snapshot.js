function startOrUpdateHoldTimer() {
    if (isCapturing) return;

    const container = document.getElementById('hold-progress-bar-container');
    const fill = document.getElementById('hold-progress-fill');
    const percText = document.getElementById('hold-percentage');

    if (container) container.classList.remove('hidden');

    if (!holdStartTime) {
        holdStartTime = performance.now();
        playBeepSound(800, 0.08);
    }

    const elapsed = performance.now() - holdStartTime;
    const progress = Math.min(100, Math.round((elapsed / APP_CONFIG.holdDurationMs) * 100));

    if (fill) fill.style.width = `${progress}%`;
    if (percText) percText.innerText = `${progress}%`;

    if (progress >= 100) {
        isCapturing = true;
        holdStartTime = null;
        resetHoldProgress();
        captureSnapshot();
        setTimeout(() => { isCapturing = false; }, 800);
    }
}

function resetHoldProgress() {
    holdStartTime = null;
    const container = document.getElementById('hold-progress-bar-container');
    const fill = document.getElementById('hold-progress-fill');
    if (container) container.classList.add('hidden');
    if (fill) fill.style.width = '0%';
}

function captureSnapshot() {
    if (!mediaStream) return;   // camera is off (all 8 captured): no more photos
    if (captureBlocked) return; // more than one face, or lighting / visibility problem

    const videoEl = document.getElementById('webcam-feed');
    const canvas = document.getElementById('snapshot-canvas');
    const flash = document.getElementById('shutter-flash');

    if (!videoEl || !canvas) return;

    if (flash) {
        flash.classList.remove('shutter-flash');
        void flash.offsetWidth;
        flash.classList.add('shutter-flash');
    }

    playBeepSound(1200, 0.15);

    canvas.width = videoEl.videoWidth || 1280;
    canvas.height = videoEl.videoHeight || 720;
    const ctx = canvas.getContext('2d');

    if (isCameraMirrored) {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
    }

    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

    const photoDataUrl = canvas.toDataURL('image/jpeg', 0.95);
    capturedPhotos[currentPoseIndex] = photoDataUrl;
    capturedAspects[currentPoseIndex] = canvas.width / canvas.height;

    showToast(`Angle ${poseNumber(currentPoseIndex)} Captured!`);

    const nextEmptyIndex = poseOrder.find(i => !capturedPhotos[i]);
    if (nextEmptyIndex !== undefined) {
        currentPoseIndex = nextEmptyIndex;
    }

    renderPoseList();
    renderThumbnailTray();
    updatePoseUI();

    // All 8 angles captured: switch the camera off so nothing else is captured.
    if (allPhotosCaptured()) {
        stopCamera();
        showCaptureComplete();
        showToast("All 8 photos captured. Camera turned off.");
    }
}

function showCaptureComplete() {
    captureComplete = true;
    const doneEl = document.getElementById('camera-done-overlay');
    if (doneEl) doneEl.classList.remove('hidden');
    updatePoseUI();
}

// Clear every photo and reopen the camera for a full fresh capture.
function retakeAllPhotos() {
    capturedPhotos = new Array(8).fill(null);
    currentPoseIndex = poseOrder[0];
    renderPoseList();
    renderThumbnailTray();
    initializeCameraAndAI();
}

