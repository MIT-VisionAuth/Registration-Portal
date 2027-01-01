// =====================================================================
// SECTION 2B - FACE QUALITY CHECKS  (starts here)
// Runs on every camera frame: more than one face, face cut off / too far /
// too close, and lighting (too dark, too bright, light behind you, light on
// one side only, flat / washed-out face).
//   - "block" issues pause capture (the hold timer never starts).
//   - "advice" issues only show a tip; capture still continues.
// All limits are in QUALITY below (brightness is 0 = black ... 255 = white).
// If the tips feel too strict or too relaxed, change the numbers there.
// =====================================================================
const QUALITY = {
    sampleWidth: 160,          // frame is shrunk to this width before measuring (fast)
    intervalMs: 200,           // lighting is measured 5 times a second, not every frame
    minFaceHeightToCount: 0.10, // a face smaller than 10% of the frame height is ignored (tiny/far away)
    edgeMargin: 0.01,          // face touching the edge of the visible area = cut off
    tooFarHeight: 0.28,        // face height / visible height below this = too far
    tooCloseHeight: 0.92,      // above this = too close
    darkBlock: 45, darkAdvice: 75,
    brightBlock: 230, brightAdvice: 205,
    backlightDiff: 55,         // background brighter than the face by this much = light behind you
    unevenAdvice: 0.35, unevenBlock: 0.60,  // left/right brightness difference (0..1)
    lowContrastStd: 16         // very low spread of brightness on the face = flat / washed out
};

let qualityCanvas = null;
let qualityCtx = null;
let qualityLastTime = 0;
let qualityLastData = null;
let qualitySmooth = null;
let captureBlocked = false;   // true while a "block" issue is active

function resetQualityState() {
    qualityLastTime = 0;
    qualityLastData = null;
    qualitySmooth = null;
    captureBlocked = false;
    setOvalState(null);
    setQualityHint(null);
}

// bounding box of one face (landmark coordinates are 0..1 of the video frame)
function getFaceBox(lm) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of lm) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    }
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

// The video is shown with object-cover, so the camera box crops part of the frame.
// This returns the part the student can actually see (0..1 of the video frame).
function getVisibleRegion(videoEl) {
    const vw = videoEl.videoWidth, vh = videoEl.videoHeight;
    const cw = videoEl.clientWidth, ch = videoEl.clientHeight;
    const region = { x0: 0, x1: 1, y0: 0, y1: 1 };
    if (!vw || !vh || !cw || !ch) return region;
    const videoAspect = vw / vh, boxAspect = cw / ch;
    if (videoAspect > boxAspect) {            // sides are cropped
        const visible = boxAspect / videoAspect;
        region.x0 = (1 - visible) / 2;
        region.x1 = 1 - region.x0;
    } else {                                  // top and bottom are cropped
        const visible = videoAspect / boxAspect;
        region.y0 = (1 - visible) / 2;
        region.y1 = 1 - region.y0;
    }
    return region;
}

// Shrinks the current video frame and measures brightness (overall, and on the face if a box is given).
function measureLight(videoEl, box) {
    const vw = videoEl.videoWidth, vh = videoEl.videoHeight;
    if (!vw || !vh) return null;

    if (!qualityCanvas) {
        qualityCanvas = document.createElement('canvas');
        qualityCtx = qualityCanvas.getContext('2d', { willReadFrequently: true });
    }
    const w = QUALITY.sampleWidth;
    const h = Math.max(1, Math.round(w * vh / vw));
    if (qualityCanvas.width !== w || qualityCanvas.height !== h) {
        qualityCanvas.width = w;
        qualityCanvas.height = h;
    }
    qualityCtx.drawImage(videoEl, 0, 0, w, h);
    const px = qualityCtx.getImageData(0, 0, w, h).data;
    const lum = (i) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];

    let allSum = 0, allN = 0;
    for (let i = 0; i < px.length; i += 16) { allSum += lum(i); allN++; }
    const result = { overall: allSum / Math.max(1, allN) };
    if (!box) return result;

    // face area: an ellipse inside the face box (skips hair edges and background corners)
    const cx = box.cx * w, cy = box.cy * h;
    const rx = Math.max(2, box.w * w * 0.40), ry = Math.max(2, box.h * h * 0.45);
    let sum = 0, sumSq = 0, n = 0, lSum = 0, lN = 0, rSum = 0, rN = 0;
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(h - 1, Math.ceil(cy + ry)); y++) {
        for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(w - 1, Math.ceil(cx + rx)); x++) {
            const dx = (x - cx) / rx, dy = (y - cy) / ry;
            if (dx * dx + dy * dy > 1) continue;
            const l = lum((y * w + x) * 4);
            sum += l; sumSq += l * l; n++;
            if (x < cx) { lSum += l; lN++; } else { rSum += l; rN++; }
        }
    }
    if (n < 20) return result;
    const mean = sum / n;
    result.face = mean;
    result.std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
    result.left = lN ? lSum / lN : mean;
    result.right = rN ? rSum / rN : mean;

    // background: everything outside the face box (plus a small margin), sampled on a coarse grid
    const padX = box.w * 0.10 * w, padY = box.h * 0.10 * h;
    const bx0 = box.minX * w - padX, bx1 = box.maxX * w + padX;
    const by0 = box.minY * h - padY, by1 = box.maxY * h + padY;
    let bSum = 0, bN = 0;
    for (let y = 0; y < h; y += 4) {
        for (let x = 0; x < w; x += 4) {
            if (x >= bx0 && x <= bx1 && y >= by0 && y <= by1) continue;
            bSum += lum((y * w + x) * 4); bN++;
        }
    }
    if (bN > 10) result.bg = bSum / bN;
    return result;
}

// Throttled + smoothed light measurement (so tips do not flicker).
function getLightMetrics(videoEl, box) {
    const now = performance.now();
    if (qualityLastData && now - qualityLastTime < QUALITY.intervalMs) return qualityLastData;
    qualityLastTime = now;
    const m = measureLight(videoEl, box);
    if (!m) return qualityLastData;
    if (!qualitySmooth) qualitySmooth = {};
    for (const k in m) {
        qualitySmooth[k] = (qualitySmooth[k] === undefined) ? m[k] : qualitySmooth[k] * 0.5 + m[k] * 0.5;
    }
    qualityLastData = { ...qualitySmooth, hasFace: !!box && m.face !== undefined };
    return qualityLastData;
}

// Returns a list of issues, most important first: [{ msg, block }]
function evaluateQuality(box, view, light, yawOffset) {
    const issues = [];
    const push = (msg, block) => issues.push({ msg, block });

    // --- face visibility ---
    const m = QUALITY.edgeMargin;
    if (box.minX < view.x0 + m || box.maxX > view.x1 - m || box.minY < view.y0 + m || box.maxY > view.y1 - m) {
        push("Face cut off - move back", true);
    } else {
        const relH = box.h / (view.y1 - view.y0);
        if (relH < QUALITY.tooFarHeight) push("Too far - move closer", true);
        else if (relH > QUALITY.tooCloseHeight) push("Too close - move back a little", true);
    }

    // --- lighting ---
    if (light && light.hasFace) {
        const face = light.face;
        const backlit = light.bg !== undefined && (light.bg - face) > QUALITY.backlightDiff && face < 140;

        if (backlit) {
            push("Light behind you - face the light", face < QUALITY.darkAdvice);
        } else if (face < QUALITY.darkBlock) {
            push("Too dark - face a light", true);
        } else if (face < QUALITY.darkAdvice) {
            push("A bit dim - add more light", false);
        }

        if (face > QUALITY.brightBlock) {
            push("Too bright - reduce the light", true);
        } else if (face > QUALITY.brightAdvice) {
            push("Light is strong - soften it", false);
        }

        // left/right comparison is only fair when the head is facing the camera
        if (Math.abs(yawOffset) < 0.15 && Math.max(light.left, light.right) > 60) {
            const diff = Math.abs(light.left - light.right) / Math.max(light.left, light.right, 1);
            if (diff > QUALITY.unevenBlock) push("Light on one side - face it evenly", true);
            else if (diff > QUALITY.unevenAdvice) push("Uneven light - face the light", false);
        }

        if (light.std < QUALITY.lowContrastStd && face >= QUALITY.darkAdvice && face <= QUALITY.brightAdvice) {
            push("Face looks flat - use soft front light", false);
        }
    }
    return issues;
}

// oval colour: null = normal, 'matched' = green, 'warn' = amber (capture paused), 'multi' = red
function setOvalState(state) {
    const oval = document.getElementById('oval-guide');
    if (!oval) return;
    oval.classList.toggle('matched-pose', state === 'matched');
    oval.classList.toggle('quality-warn', state === 'warn');
    oval.classList.toggle('multi-face', state === 'multi');
}

// the small tip pill (lighting advice that does not stop capture)
function setQualityHint(text) {
    const box = document.getElementById('quality-hint');
    const label = document.getElementById('quality-hint-text');
    if (!box || !label) return;
    if (text) {
        label.textContent = text;
        box.classList.remove('hidden');
    } else {
        box.classList.add('hidden');
    }
}

// =====================================================================
// SECTION 2B - FACE QUALITY CHECKS  (ends here)
// =====================================================================

