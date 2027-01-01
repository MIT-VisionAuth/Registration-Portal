function renderPoseList() {
    const container = document.getElementById('pose-list-container');
    if (!container) return;

    container.innerHTML = poseOrder.map((idx, position) => {
        const pose = POSE_STEPS[idx];
        const isCaptured = !!capturedPhotos[idx];
        const isActive = idx === currentPoseIndex;

        let stateStyle = "bg-slate-50 border-slate-200 text-slate-700";
        if (isActive) {
            stateStyle = "bg-cyan-50 border-2 border-cyan-600 text-slate-900 ring-2 ring-cyan-500/20 shadow-sm";
        } else if (isCaptured) {
            stateStyle = "bg-emerald-50 border border-emerald-300 text-emerald-900";
        }

        return `
                    <div onclick="selectPoseStep(${idx})" class="p-3 rounded-xl border ${stateStyle} cursor-pointer transition flex items-center justify-between hover:border-slate-400">
                        <div class="flex items-center space-x-3 overflow-hidden">
                            <div class="w-7 h-7 rounded-lg ${isCaptured ? 'bg-emerald-600 text-white' : (isActive ? 'bg-cyan-600 text-white' : 'bg-slate-200 text-slate-700')} flex items-center justify-center text-xs shrink-0 font-bold">
                                ${isCaptured ? '<i class="fa-solid fa-check"></i>' : position + 1}
                            </div>
                            <div class="truncate">
                                <div class="text-xs font-extrabold truncate">${pose.name}</div>
                                <div class="text-[11px] font-medium text-slate-500 truncate">${pose.title}</div>
                            </div>
                        </div>
                        ${isCaptured ? '<span class="shrink-0 ml-2 text-[10px] px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded font-mono font-bold">Captured</span>' : ''}
                    </div>
                `;
    }).join('');

    updatePoseUI();
}

function selectPoseStep(index) {
    currentPoseIndex = index;
    resetHoldProgress();

    // The camera is off after 8 photos; reopen it to retake just this angle.
    if (currentStep === 2 && !mediaStream && !cameraStarting) {
        initializeCameraAndAI();
    }

    updatePoseUI();
    renderPoseList();
}

function updatePoseUI() {
    const titleEl = document.getElementById('pose-step-title');
    const instructionEl = document.getElementById('pose-instruction');
    const iconEl = document.getElementById('pose-icon');
    const hud = document.getElementById('direction-arrow-hud');
    const arrowContainer = document.getElementById('arrow-icon-container');
    const arrowLabel = document.getElementById('arrow-text-label');
    const dot = document.getElementById('live-sensor-dot');
    const sensorLabel = document.getElementById('live-sensor-label');

    if (captureComplete) {
        if (titleEl) titleEl.innerText = 'All 8 photos captured';
        if (instructionEl) instructionEl.innerText = 'Camera turned off. Continue to verify your photos.';
        if (iconEl) iconEl.innerHTML = '<i class="fa-solid fa-circle-check"></i>';
        if (hud) hud.classList.add('hidden');
    } else {
        const currentPose = POSE_STEPS[currentPoseIndex];
        if (currentPose) {
            if (titleEl) titleEl.innerText = currentPose.name;
            if (instructionEl) instructionEl.innerText = currentPose.title;
            if (iconEl) iconEl.innerHTML = `<i class="fa-solid ${currentPose.icon}"></i>`;

            if (currentPose.arrow && hud && arrowContainer) {
                arrowContainer.innerHTML = `<i class="fa-solid ${currentPose.arrow}"></i>`;
                if (arrowLabel) arrowLabel.innerText = currentPose.name;
                hud.classList.remove('hidden');
            } else if (hud) {
                hud.classList.add('hidden');
            }
        }
    }

    if (dot) {
        dot.classList.toggle('animate-ping', !captureComplete);
        dot.classList.toggle('bg-emerald-500', !captureComplete);
        dot.classList.toggle('bg-slate-400', captureComplete);
    }
    if (sensorLabel) sensorLabel.innerText = captureComplete ? 'Camera Off' : 'Live AI Pose Sensor';

    const capturedCount = capturedPhotos.filter(Boolean).length;
    document.getElementById('captured-ratio').innerText = `${capturedCount} / 8 Captured`;

    const btnTo3 = document.getElementById('btn-to-step3');
    if (btnTo3) btnTo3.disabled = capturedCount < 8;
}

function renderThumbnailTray() {
    const tray = document.getElementById('thumbnail-tray');
    if (!tray) return;

    tray.innerHTML = poseOrder.map((idx, position) => {
        const pose = POSE_STEPS[idx];
        const photo = capturedPhotos[idx];
        return `
                    <div onclick="selectPoseStep(${idx})" class="relative aspect-square rounded-xl bg-slate-100 border border-slate-300 overflow-hidden cursor-pointer hover:border-cyan-600 transition group shadow-sm">
                        ${photo ? `<img src="${photo}" class="w-full h-full object-cover">` : `<div class="w-full h-full flex flex-col items-center justify-center text-slate-500 text-[10px] p-1 text-center font-bold"><i class="fa-solid ${pose.icon} mb-1 text-sm text-slate-400"></i>Angle ${position + 1}</div>`}
                        <div class="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-xs text-white font-extrabold">
                            ${photo ? 'Retake' : 'Capture'}
                        </div>
                        <div class="absolute bottom-1 left-1 right-1 bg-slate-900/80 px-1 py-0.5 rounded text-[9px] text-white font-mono font-bold truncate text-center">
                            A${position + 1}
                        </div>
                    </div>
                `;
    }).join('');
}

