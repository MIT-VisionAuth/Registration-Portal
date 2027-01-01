function onFaceMeshResults(results) {
    if (!mediaStream) return;   // camera already stopped

    const badgeText = document.getElementById('ai-status-text');
    const meshCanvas = document.getElementById('mesh-canvas');
    const videoEl = document.getElementById('webcam-feed');

    if (!meshCanvas || !videoEl) return;

    meshCanvas.width = videoEl.videoWidth || 640;
    meshCanvas.height = videoEl.videoHeight || 480;
    const ctx = meshCanvas.getContext('2d');
    ctx.clearRect(0, 0, meshCanvas.width, meshCanvas.height);

    const faces = results.multiFaceLandmarks || [];

    // ---- 1. No face: say so, and tell the student if the room is simply too dark ----
    if (faces.length === 0) {
        const light = getLightMetrics(videoEl, null);
        captureBlocked = true;
        if (badgeText) {
            badgeText.innerHTML = (light && light.overall < QUALITY.darkBlock)
                ? `<span class="text-amber-400 font-bold">Too dark - move to a brighter place</span>`
                : `<span class="text-amber-400 font-bold">No face detected in frame</span>`;
        }
        setOvalState(null);
        setQualityHint(null);
        resetHoldProgress();
        return;
    }

    // ---- 2. More than one face: pause capture and ask the others to move aside ----
    const boxes = faces.map(getFaceBox);
    const realFaces = boxes.filter(b => b.h >= QUALITY.minFaceHeightToCount).length;
    if (realFaces > 1) {
        captureBlocked = true;
        if (badgeText) badgeText.innerHTML = `<span class="text-rose-400 font-bold"><i class="fa-solid fa-users"></i> ${realFaces} faces - others please move aside</span>`;
        setOvalState('multi');
        setQualityHint(null);
        resetHoldProgress();
        return;
    }

    // ---- 3. One face: use the biggest one ----
    let main = 0;
    boxes.forEach((b, i) => { if (b.h > boxes[main].h) main = i; });
    const landmarks = faces[main];
    const box = boxes[main];

    // landmark dots use the theme accent colour (--a-400 in styles.css)
    const accentRgb = (getComputedStyle(document.documentElement).getPropertyValue('--a-400') || '').trim().replace(/\s+/g, ',') || '34,211,238';
    ctx.fillStyle = `rgba(${accentRgb}, 0.8)`;
    const keyPoints = [1, 33, 263, 61, 291, 199, 10, 152, 234, 454];
    keyPoints.forEach(ptIdx => {
        const pt = landmarks[ptIdx];
        if (pt) {
            ctx.beginPath();
            ctx.arc(pt.x * meshCanvas.width, pt.y * meshCanvas.height, 3, 0, 2 * Math.PI);
            ctx.fill();
        }
    });

    const metrics = calculateFaceMetrics(landmarks);

    // ---- 4. Visibility + lighting checks ----
    const light = getLightMetrics(videoEl, box);
    const issues = evaluateQuality(box, getVisibleRegion(videoEl), light, metrics.yawOffset);
    const blocking = issues.find(i => i.block);
    const advice = issues.find(i => !i.block);
    captureBlocked = !!blocking;
    setQualityHint(advice ? advice.msg : null);

    if (blocking) {
        if (badgeText) badgeText.innerHTML = `<span class="text-amber-400 font-bold"><i class="fa-solid fa-triangle-exclamation"></i> ${blocking.msg}</span>`;
        setOvalState('warn');
        resetHoldProgress();
        return;
    }

    // ---- 5. Everything is fine: normal pose matching ----
    const currentReqPose = POSE_STEPS[currentPoseIndex].type;
    const isMatch = checkPoseMatch(currentReqPose, metrics);

    if (isMatch) {
        if (badgeText) badgeText.innerHTML = `<span class="text-emerald-400 font-bold"><i class="fa-solid fa-circle-check"></i> Pose matched</span>`;
        setOvalState('matched');
        startOrUpdateHoldTimer();
    } else {
        if (badgeText) badgeText.innerHTML = `<span class="text-cyan-300 font-medium">${getPoseGuidanceText(currentReqPose, metrics)}</span>`;
        setOvalState(null);
        resetHoldProgress();
    }
}

