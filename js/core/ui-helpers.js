function renderStepNav(stepNum) {
    const base = "step-nav-item flex items-center justify-center md:justify-start gap-3 p-3 sm:p-3.5 rounded-xl ";

    for (let i = 1; i <= 4; i++) {
        const navItem = document.getElementById(`step-nav-${i}`);
        if (!navItem) continue;

        const numEl = navItem.querySelector('.step-num');
        const subEl = navItem.querySelector('.step-label-sub');
        const mainEl = navItem.querySelector('.step-label-main');

        if (i === stepNum) {
            navItem.className = base + "bg-cyan-600 border-2 border-cyan-500 text-white shadow-md";
            if (numEl) numEl.className = "step-num w-9 h-9 rounded-lg bg-white text-cyan-800 font-extrabold flex items-center justify-center shrink-0 text-base shadow-sm";
            if (subEl) subEl.className = "step-label-sub text-xs font-bold uppercase tracking-wider text-cyan-100";
            if (mainEl) mainEl.className = "step-label-main text-sm font-extrabold text-white truncate";
        } else if (i < stepNum) {
            navItem.className = base + "bg-emerald-600 border-2 border-emerald-500 text-white shadow-md";
            if (numEl) numEl.className = "step-num w-9 h-9 rounded-lg bg-emerald-900 text-white font-extrabold flex items-center justify-center shrink-0 text-base shadow-sm";
            if (subEl) subEl.className = "step-label-sub text-xs font-bold uppercase tracking-wider text-emerald-100";
            if (mainEl) mainEl.className = "step-label-main text-sm font-extrabold text-white truncate";
        } else {
            navItem.className = base + "bg-white border border-slate-300 text-slate-600 shadow-sm";
            if (numEl) numEl.className = "step-num w-9 h-9 rounded-lg bg-slate-200 text-slate-700 font-bold flex items-center justify-center shrink-0 text-base";
            if (subEl) subEl.className = "step-label-sub text-xs font-bold uppercase tracking-wider text-slate-400";
            if (mainEl) mainEl.className = "step-label-main text-sm font-bold text-slate-700 truncate";
        }
    }
}

function goToStep(stepNum) {
    if (stepNum === 2 && currentStep === 1) {
        if (!validateStudentForm()) return;
        saveStep1Data();
    }

    if (stepNum !== 2 && currentStep === 2) {
        stopCamera();
    }

    if (stepNum === 3) {
        populateVerificationGrid();
    }

    document.querySelectorAll('.step-content').forEach(el => el.classList.add('hidden'));
    document.getElementById(`step-section-${stepNum}`).classList.remove('hidden');

    renderStepNav(stepNum);

    currentStep = stepNum;

    if (stepNum === 2) {
        enterCaptureStep();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function playBeepSound(freq, duration) {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
    } catch (e) { }
}

function showToast(message, ms = 3000, variant = 'info') {
    const toast = document.createElement('div');
    const backgroundClass = variant === 'warning' ? 'bg-amber-600' : 'bg-cyan-700';
    toast.className = `fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 sm:max-w-sm ${backgroundClass} text-white font-extrabold px-4 sm:px-5 py-3 sm:py-3.5 rounded-xl text-xs text-center sm:text-left shadow-2xl z-[60] transition transform translate-y-0`;
    toast.innerText = message;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, ms);
}

