// =====================================================================
// MIT-VisionAuth  -  app.js  (table of contents)
// Search for the "STEP n" or "SECTION" headings below to jump around:
// 
//   SECTION 0  Configuration + shared state     (links/settings come from config.json)
//   SECTION 1  Shared helpers                   (config loading, step navigation, toast)
//   STEP 1     Student data form                (PRN, email lock, registered check)
//   STEP 2     Face capture                     (camera, AI pose, 8 photos)
//   STEP 3     Verification + upload            (review photos, one-click submit)
//   STEP 4     Submission receipt               (receipt, wipe photos, reset)
// =====================================================================

// =====================================================================
// SECTION 0 - CONFIGURATION + SHARED STATE  (starts here)
// Default settings and every global variable used by the steps below.
// Links and keys are NOT written here: put them in config.json.
// =====================================================================

// Global application configuration state.
let APP_CONFIG = {
    // Links are NOT stored here. These are filled from config.json at startup (see loadExternalConfig):
    supabaseUrl: "",            // Supabase project URL          -> config.json "supabaseUrl"
    supabaseKey: "",            // publishable (anon) key        -> config.json "supabaseKey"
    photoBucket: "student-photos", // private storage bucket     -> config.json "photoBucket"
    allowUpdates: false,        // photo updates for already-registered PRNs (needs sign-in) -> config.json "allowUpdates"
    mediapipeBaseUrl: "",       // face-detection model files     -> config.json "mediapipeBaseUrl"
    allowedEmailDomain: "@mitaoe.ac.in",
    institutionName: "MIT Academy of Engineering (MIT AoE)",
    appName: "MIT-VisionAuth",
    appVersion: "v5.0 AI",
    holdDurationMs: 1000,
    imageOptimization: {
        maxWidth: 640,
        maxHeight: 480,
        quality: 0.90
    },
    deptCodes: {
        "0111": "CSE(AIML)",
        "0112": "CSE(DS)",
        "0110": "CSE(SE)",
        "0104": "CSE",
        "0108": "IT",
        "0107": "EnTC",
        "0106": "EEE",
        "0109": "MECH",
        "0103": "CIVIL",
        "0105": "CHEM"
    },
    academicYearStartMonth: 7,   // July: from this month on, the new academic year counts
    courseDurationYears: 4
};

let academicStructure = {};

let deptAutoSet = false;
let yearAutoSet = false;
let lastAutoEmail = '';
let emailLocked = false;          // email is read-only once the 12-digit PRN is entered
let isAlreadyRegistered = false;  // set by the PRN lookup against the registration sheet
let prnCheckToken = 0;            // ignores out-of-date lookup responses
let prnCheckPromise = null;       // lets the submit handler wait for an in-flight lookup
let sb = null;                    // Supabase client (created after config.json is read)
let configReadyPromise = null;    // resolves when config.json has been read (links come from it)

// Camera pose definitions and timing configuration.
const POSE_STEPS = [
    { id: 1, name: "Direct Frontal", title: "0° (Center) - Look straight into camera", icon: "fa-user", type: "frontal", arrow: null },
    { id: 2, name: "Slight Left Turn", title: "Yaw ~20° - Turn head slightly to your Left", icon: "fa-arrow-left", type: "left_slight", arrow: "fa-arrow-left" },
    { id: 3, name: "Moderate Left Turn", title: "Yaw ~45° - Turn head further to your Left", icon: "fa-angles-left", type: "left_moderate", arrow: "fa-angles-left" },
    { id: 4, name: "Slight Right Turn", title: "Yaw ~20° - Turn head slightly to your Right", icon: "fa-arrow-right", type: "right_slight", arrow: "fa-arrow-right" },
    { id: 5, name: "Moderate Right Turn", title: "Yaw ~45° - Turn head further to your Right", icon: "fa-angles-right", type: "right_moderate", arrow: "fa-angles-right" },
    { id: 6, name: "Chin Up (Look Up)", title: "Pitch +15° - Tilt chin / head Upward", icon: "fa-arrow-up", type: "chin_up", arrow: "fa-arrow-up" },
    { id: 7, name: "Chin Down (Look Down)", title: "Pitch -15° - Tilt chin / head Downward", icon: "fa-arrow-down", type: "chin_down", arrow: "fa-arrow-down" },
    { id: 8, name: "Smile / Eye Blink", title: "Frontal (0°) - Smile naturally or blink eyes", icon: "fa-face-smile-wink", type: "smile_blink", arrow: "fa-face-smile" }
];

let currentStep = 1;
let currentPoseIndex = 0;
let studentData = {};
let capturedPhotos = new Array(8).fill(null);
let capturedAspects = new Array(8).fill(4 / 3);   // width / height of each captured photo
let isSubmitting = false;                           // true while the upload runs (button is locked)
let mediaStream = null;
let isCameraMirrored = true;

let faceMesh = null;
let isProcessingFrame = false;
let animFrameId = null;
let holdStartTime = null;
let isCapturing = false;
let captureComplete = false;   // true after the 8th photo: camera is off, capturing stopped
let cameraStarting = false;
let loopId = 0;

// =====================================================================
// SECTION 1 - SHARED HELPERS  (starts here)
// Used by all steps: config.json loading, step bar / navigation, toast, beep.
// =====================================================================

function formatDateTime24(dateObj = new Date()) {
    const d = new Date(dateObj);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}`;
}

// Load the external configuration file during app startup.
async function loadExternalConfig() {
    try {
        const response = await fetch('./config.json?v=' + Date.now());
        if (response.ok) {
            const data = await response.json();
            if (data) {
                // Links (kept in config.json, not in the code)
                if (isValidEndpointUrl(data.supabaseUrl)) APP_CONFIG.supabaseUrl = data.supabaseUrl;
                if (data.supabaseKey) APP_CONFIG.supabaseKey = data.supabaseKey;
                if (data.photoBucket) APP_CONFIG.photoBucket = data.photoBucket;
                if (typeof data.allowUpdates === 'boolean') APP_CONFIG.allowUpdates = data.allowUpdates;
                if (data.mediapipeBaseUrl) APP_CONFIG.mediapipeBaseUrl = data.mediapipeBaseUrl;

                if (data.allowedEmailDomain) APP_CONFIG.allowedEmailDomain = data.allowedEmailDomain;
                if (data.appName) APP_CONFIG.appName = data.appName;
                if (data.appVersion) APP_CONFIG.appVersion = data.appVersion;
                if (data.holdDurationMs) APP_CONFIG.holdDurationMs = data.holdDurationMs;
                if (data.imageOptimization) APP_CONFIG.imageOptimization = data.imageOptimization;
                if (data.academicYearStartMonth) APP_CONFIG.academicYearStartMonth = data.academicYearStartMonth;
                if (data.courseDurationYears) APP_CONFIG.courseDurationYears = data.courseDurationYears;

                updateUIFromConfig();
            }
        }
    } catch (err) {
        console.warn("External config.json not reachable, using localized state fallback:", err);
    }

    // Create the Supabase client. Only the publishable key is used here; the database is protected by RLS.
    if (isValidEndpointUrl(APP_CONFIG.supabaseUrl) && APP_CONFIG.supabaseKey && window.supabase) {
        // Uses the sign-in session, so data and photo uploads run as the signed-in student.
        sb = window.supabase.createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseKey);
    } else {
        console.error('Supabase is not configured: check supabaseUrl / supabaseKey in config.json and the supabase-js script tag in index.html.');
        showToast("Setup problem: Supabase link missing. Check config.json is uploaded next to index.html.", 9000);
    }
}

function updateUIFromConfig() {
    const titleEl = document.getElementById('app-title-display');
    const versionBadge = document.getElementById('app-version-badge');
    const footerVersion = document.getElementById('footer-version-display');
    const emailHint = document.getElementById('email-domain-hint');

    if (titleEl) titleEl.innerText = APP_CONFIG.appName;
    if (versionBadge) versionBadge.innerText = APP_CONFIG.appVersion;
    if (footerVersion) footerVersion.innerText = `${APP_CONFIG.appName} ${APP_CONFIG.appVersion}`;
    if (emailHint) updateEmailHint();
}

// Only https endpoints are accepted. (The Content-Security-Policy in index.html additionally
// restricts which hosts the page may talk to.)
function isValidEndpointUrl(url) {
    try {
        return new URL(url).protocol === 'https:';
    } catch (e) {
        return false;
    }
}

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

// =====================================================================
// STEP 1 - STUDENT DATA  (starts here)
// Page startup, PRN decoding (department / year), locked email,
// "already registered" lookup + update prompt, form validation.
// HTML for this step: #step-section-1 in index.html
// =====================================================================

window.addEventListener('DOMContentLoaded', async () => {
    const prnInput = document.getElementById('input-prn');
    const emailInput = document.getElementById('input-email');

    renderStepNav(1);
    updateEmailHint();

    function onPrnInput() {
        // Keep only digits and cap the PRN at 12 characters.
        prnInput.value = prnInput.value.replace(/\D/g, '').slice(0, 12);
        const prnVal = prnInput.value;

        if (prnVal.length < 12) {
            // PRN edited after being complete: release the email lock first.
            clearPrnDerived();

            // Auto-fill the institutional email while typing, without overwriting a manually entered value.
            if (emailInput && (!emailInput.value || emailInput.value === lastAutoEmail)) {
                lastAutoEmail = prnVal ? `${prnVal}${APP_CONFIG.allowedEmailDomain}` : '';
                emailInput.value = lastAutoEmail;
            }
            showPrnInfo(prnVal.length ? `${prnVal.length}/12 digits` : '', 'neutral');
            return;
        }

        // Complete PRN: the email is always PRN + domain, and is locked like the department.
        if (emailInput) {
            lastAutoEmail = `${prnVal}${APP_CONFIG.allowedEmailDomain}`;
            emailInput.value = lastAutoEmail;
            setEmailLocked(true);
        }

        // Infer the department and study year immediately.
        applyPrnDetails(parsePRN(prnVal));
        checkPRNRegistration(prnVal);
    }

    if (prnInput) prnInput.addEventListener('input', onPrnInput);

    const phoneInput = document.getElementById('input-phone');
    if (phoneInput) {
        phoneInput.addEventListener('input', () => {
            phoneInput.value = phoneInput.value.replace(/\D/g, '').slice(0, 10);
        });
    }

    // Never leave the camera running if the page is closed or sent to the background.
    window.addEventListener('pagehide', stopCamera);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeUpdateModal();
    });

    configReadyPromise = loadExternalConfig();
    await configReadyPromise;
    await loadAcademicStructure();
});

// Divisions and batches now come from Supabase (get_divisions), one department + year at a time,
// and are cached here in the same shape the old JSON files had: academicStructure[dept].years[yearKey].divisions[div] = [batches]
async function loadAcademicStructure() { /* nothing to preload any more */ }

async function ensureDivisions(dept, yearKey) {
    if (academicStructure[dept]?.years?.[yearKey]) return;
    if (!sb) throw new Error('Supabase is not configured');
    const code = Object.keys(APP_CONFIG.deptCodes).find(k => APP_CONFIG.deptCodes[k] === dept);
    const dbYear = ({ 'FY': 'FY', 'SY': 'SY', 'TY': 'TY', 'Final Year': 'LY' })[yearKey];
    if (!code || !dbYear) return;
    const { data, error } = await sb.rpc('get_divisions', { p_dept: code, p_year: dbYear });
    if (error) throw error;
    const divisions = {};
    (data || []).forEach(r => { divisions[r.division] = r.batches || []; });
    if (!academicStructure[dept]) academicStructure[dept] = { name: dept, years: {} };
    academicStructure[dept].years[yearKey] = { divisions };
}

// Decode the PRN into admission year, department code, and registration number.
function parsePRN(prn) {
    const s = String(prn || '').trim();
    if (!/^\d{12}$/.test(s)) return { valid: false };
    const deptCode = s.slice(4, 8);
    // The second digit of the department code identifies DSY admissions.
    const isDSY = deptCode.charAt(1) === '2';
    const baseDeptCode = isDSY ? deptCode.charAt(0) + '1' + deptCode.slice(2) : deptCode;
    return {
        valid: true,
        prn: s,
        admissionYear: parseInt(s.slice(0, 4), 10),
        deptCode: deptCode,
        baseDeptCode: baseDeptCode,
        isDSY: isDSY,
        regNo: s.slice(8, 12)
    };
}

// Return the current academic year status for a parsed PRN object.
function getYearOfStudy(info, now = new Date()) {
    const month = now.getMonth() + 1;
    const academicStart = month >= APP_CONFIG.academicYearStartMonth ? now.getFullYear() : now.getFullYear() - 1;
    const n = academicStart - info.admissionYear + 1 + (info.isDSY ? 1 : 0);   // DSY students join in the second year.
    const labels = ["", "1st Year", "2nd Year", "3rd Year", "4th Year"];
    if (n < (info.isDSY ? 2 : 1)) return { status: 'future', n };
    if (n > APP_CONFIG.courseDurationYears) return { status: 'passed', n };
    return { status: 'ok', n, label: labels[n] };
}

function showPrnInfo(message, tone) {
    const el = document.getElementById('prn-detect-info');
    if (!el) return;
    const colors = { ok: 'text-emerald-700', warn: 'text-amber-700', error: 'text-rose-700', neutral: 'text-slate-500' };
    el.className = 'text-xs font-bold mt-1.5 block ' + (colors[tone] || colors.neutral);
    el.innerText = message || '';
}

function setDeptLocked(locked) {
    const sel = document.getElementById('input-department');
    sel.disabled = locked;
    sel.classList.toggle('opacity-70', locked);
    sel.classList.toggle('cursor-not-allowed', locked);
}

function setEmailLocked(locked) {
    const el = document.getElementById('input-email');
    emailLocked = locked;
    if (el) {
        el.readOnly = locked;
        el.classList.toggle('opacity-70', locked);
        el.classList.toggle('cursor-not-allowed', locked);
    }
    updateEmailHint();
}

function updateEmailHint() {
    const hint = document.getElementById('email-domain-hint');
    if (!hint) return;
    hint.innerText = emailLocked
        ? `Email is generated from your PRN and locked (${APP_CONFIG.allowedEmailDomain}).`
        : `Must end with official domain (${APP_CONFIG.allowedEmailDomain}).`;
}

// Switch the main button between "start session" and "update my images".
function setStartButtonMode(isUpdate) {
    const btn = document.getElementById('btn-start-session');
    const label = document.getElementById('btn-start-label');
    if (!btn || !label) return;
    label.innerText = isUpdate ? 'Update My Registered Images' : 'Start Automatic AI Camera Session';
    btn.classList.toggle('bg-cyan-600', !isUpdate);
    btn.classList.toggle('hover:bg-cyan-700', !isUpdate);
    btn.classList.toggle('shadow-cyan-600/30', !isUpdate);
    btn.classList.toggle('bg-amber-600', isUpdate);
    btn.classList.toggle('hover:bg-amber-700', isUpdate);
    btn.classList.toggle('shadow-amber-600/30', isUpdate);
}

function setRegisteredState(registered) {
    isAlreadyRegistered = !!registered;
    const banner = document.getElementById('prn-registered-banner');
    if (banner) banner.classList.toggle('hidden', !registered);
    setStartButtonMode(isAlreadyRegistered);
}

function showUpdateModal() {
    const prnEl = document.getElementById('update-modal-prn');
    if (prnEl) prnEl.innerText = document.getElementById('input-prn').value.trim();
    const modal = document.getElementById('update-modal');
    if (modal) modal.classList.remove('hidden');
}

function closeUpdateModal() {
    const modal = document.getElementById('update-modal');
    if (modal) modal.classList.add('hidden');
}

function confirmUpdateImages() {
    closeUpdateModal();
    goToStep(2);
}

function clearPrnDerived() {
    const deptSel = document.getElementById('input-department');
    const yearSel = document.getElementById('input-year');
    if (deptAutoSet) { deptSel.value = ''; deptAutoSet = false; }
    if (yearAutoSet) { yearSel.value = ''; yearAutoSet = false; }
    setDeptLocked(false);
    setEmailLocked(false);
    // PRN is incomplete again: drop any lookup result and cancel in-flight lookups.
    prnCheckToken++;
    const spinner = document.getElementById('prn-check-spinner');
    if (spinner) spinner.classList.add('hidden');
    setRegisteredState(false);
}

function applyPrnDetails(info) {
    const deptSel = document.getElementById('input-department');
    const yearSel = document.getElementById('input-year');
    const parts = [`Admission ${info.admissionYear}${info.isDSY ? ' (DSY)' : ''}`];
    let tone = 'ok';

    // Resolve the department from the parsed code.
    const deptValue = APP_CONFIG.deptCodes[info.baseDeptCode];
    deptSel.value = deptValue || '';
    if (deptValue && deptSel.value === deptValue) {
        deptAutoSet = true;
        setDeptLocked(true);
        parts.push(deptSel.options[deptSel.selectedIndex].text);
    } else {
        deptAutoSet = false;
        setDeptLocked(false);
        deptSel.value = '';
        parts.push(`dept code ${info.deptCode} not recognised - select your department manually`);
        tone = 'warn';
    }

    // Determine the student's current academic year from the admission year.
    const yr = getYearOfStudy(info);
    if (yr.status === 'ok') {
        yearSel.value = yr.label;
        yearAutoSet = true;
        parts.push(yr.label);
    } else if (yr.status === 'passed') {
        yearSel.value = '';
        yearAutoSet = false;
        parts.push('course duration exceeded - select your year manually');
        tone = 'warn';
    } else {
        yearSel.value = '';
        yearAutoSet = false;
        parts.push('admission year is in the future - check your PRN');
        tone = 'error';
    }

    // Trigger cascading division update
    onYearChange();

    showPrnInfo((tone === 'ok' ? '✓ ' : '⚠️ ') + parts.join(' · '), tone);
}

function mapYearKey(yearLabel) {
    if (yearLabel.includes("1st")) return "FY";
    if (yearLabel.includes("2nd")) return "SY";
    if (yearLabel.includes("3rd")) return "TY";
    if (yearLabel.includes("4th")) return "Final Year";
    return yearLabel;
}

function onDepartmentChange() {
    const dept = document.getElementById('input-department').value;
    const yearSel = document.getElementById('input-year');
    const divSel = document.getElementById('input-division');
    const batchSel = document.getElementById('input-batch');

    divSel.innerHTML = '<option value="" disabled selected>Select Division First</option>';
    batchSel.innerHTML = '<option value="" disabled selected>Select Division First</option>';
    divSel.disabled = true;
    batchSel.disabled = true;

    if (dept) {
        onYearChange();
    }
}

async function onYearChange() {
    const dept = document.getElementById('input-department').value;
    const yearLabel = document.getElementById('input-year').value;
    const divSel = document.getElementById('input-division');
    const batchSel = document.getElementById('input-batch');
    const placeholder = '<option value="" disabled selected>Select Division</option>';

    divSel.innerHTML = placeholder;
    batchSel.innerHTML = '<option value="" disabled selected>Select Division First</option>';
    batchSel.disabled = true;
    divSel.disabled = true;

    const yearKey = mapYearKey(yearLabel);
    if (!dept || !yearKey) return;

    divSel.innerHTML = '<option value="" disabled selected>Loading divisions...</option>';
    try {
        if (configReadyPromise) await configReadyPromise;
        await ensureDivisions(dept, yearKey);
    } catch (err) {
        console.error('Could not load divisions:', err);
        divSel.innerHTML = placeholder;
        showToast("Could not load divisions. Check your internet and select the year again.", 6000);
        return;
    }

    // The student changed department / year while this was loading: ignore this reply.
    if (document.getElementById('input-department').value !== dept ||
        document.getElementById('input-year').value !== yearLabel) return;

    divSel.innerHTML = placeholder;
    const divisionsObj = academicStructure[dept]?.years?.[yearKey]?.divisions || {};
    Object.keys(divisionsObj).forEach(divKey => {
        const opt = document.createElement('option');
        opt.value = divKey;
        opt.textContent = `Division ${divKey}`;
        divSel.appendChild(opt);
    });
    divSel.disabled = Object.keys(divisionsObj).length === 0;
}

function onDivisionChange() {
    const dept = document.getElementById('input-department').value;
    const yearLabel = document.getElementById('input-year').value;
    const div = document.getElementById('input-division').value;
    const batchSel = document.getElementById('input-batch');

    batchSel.innerHTML = '<option value="" disabled selected>Select Batch</option>';

    const yearKey = mapYearKey(yearLabel);

    if (dept && yearKey && div && academicStructure[dept]?.years[yearKey]?.divisions[div]) {
        const batchesArr = academicStructure[dept].years[yearKey].divisions[div];
        batchesArr.forEach(bName => {
            const opt = document.createElement('option');
            opt.value = bName;
            opt.textContent = `Batch ${bName}`;
            batchSel.appendChild(opt);
        });
        batchSel.disabled = false;
    } else {
        batchSel.disabled = true;
    }
}

function checkPRNRegistration(prn) {
    const promise = runPrnCheck(prn);
    prnCheckPromise = promise;
    promise.finally(() => { if (prnCheckPromise === promise) prnCheckPromise = null; });
    return promise;
}

async function runPrnCheck(prn) {
    if (!/^\d{12}$/.test(prn)) return;
    const token = ++prnCheckToken;
    const spinner = document.getElementById('prn-check-spinner');

    if (spinner) spinner.classList.remove('hidden');

    try {
        // The backend link comes from config.json: wait until it has been read.
        if (configReadyPromise) await configReadyPromise;
        if (token !== prnCheckToken) return;

        if (sb) {
            const { data, error } = await sb.rpc('is_prn_registered', { p_prn: prn });
            if (error) throw error;

            // The PRN was edited while the lookup was running: ignore this reply.
            if (token !== prnCheckToken) return;

            // Saved details but fewer than 8 photos: let the student finish.
            const own = data === true ? await sb.from('student_photos').select('angle_no').eq('prn', prn) : null;
            const unfinished = !!own && !own.error && own.data.length < 8;

            if (data === true && !unfinished) {
                setRegisteredState(true);
                showToast(APP_CONFIG.allowUpdates
                    ? "⚠️ This PRN is already registered. You can update your photos."
                    : "⚠️ This PRN is already registered. Photo updates are not open yet - contact your coordinator.", 4000, 'warning');
            } else {
                setRegisteredState(false);
            }
        } else {
            console.error('Registration check skipped: Supabase is not configured.');
            showToast("Registration check unavailable: Supabase link missing in config.json.", 9000);
        }
    } catch (err) {
        console.warn("PRN registration check failed:", err && err.message);
        if (token === prnCheckToken) {
            showToast("Could not check if this PRN is already registered. You can still continue.");
        }
    } finally {
        if (token === prnCheckToken && spinner) spinner.classList.add('hidden');
    }
}

async function handleStep1Submit(event) {
    if (event) event.preventDefault();
    if (!validateStudentForm()) return false;

    // Wait for an in-flight registration lookup so we know which flow to use.
    if (prnCheckPromise) {
        try { await prnCheckPromise; } catch (e) { /* lookup failures are non-fatal */ }
    }

    // Already registered: updates need sign-in, which is not switched on yet.
    if (isAlreadyRegistered && !APP_CONFIG.allowUpdates) {
        showToast("This PRN is already registered. Photo updates need college-email sign-in, which is not enabled yet.", 6000, 'warning');
        return false;
    }

    // Already registered: ask before replacing the existing images.
    if (isAlreadyRegistered) {
        showUpdateModal();
        return false;
    }

    goToStep(2);
    return false;
}

function saveStep1Data() {
    studentData = {
        fullName: document.getElementById('input-fullname').value.trim(),
        prn: document.getElementById('input-prn').value.trim().toUpperCase(),
        phone: document.getElementById('input-phone').value.trim(),
        email: document.getElementById('input-email').value.trim().toLowerCase(),
        department: document.getElementById('input-department').value,
        year: document.getElementById('input-year').value,
        division: document.getElementById('input-division').value,
        batch: document.getElementById('input-batch').value,
        isUpdate: isAlreadyRegistered
    };
}

function validateStudentForm() {
    const name = document.getElementById('input-fullname').value.trim();
    const prn = document.getElementById('input-prn').value.trim();
    const phone = document.getElementById('input-phone').value.trim();
    const email = document.getElementById('input-email').value.trim();

    if (!name || name.length < 2) {
        showToast("Please enter a valid full name.");
        return false;
    }
    const prnInfo = parsePRN(prn);
    if (!prnInfo.valid) {
        showToast("PRN must be exactly 12 digits (e.g. 202401110044).");
        return false;
    }
    if (getYearOfStudy(prnInfo).status === 'future') {
        showToast("Admission year in your PRN is in the future. Please check your PRN.");
        return false;
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
        showToast("Enter a valid 10-digit mobile number.");
        return false;
    }
    if (!email.toLowerCase().endsWith(APP_CONFIG.allowedEmailDomain)) {
        showToast(`Email must belong to ${APP_CONFIG.allowedEmailDomain} domain.`);
        return false;
    }
    if (!document.getElementById('input-department').value) {
        showToast("Please select your academic department.");
        return false;
    }
    if (!document.getElementById('input-year').value) {
        showToast("Please select your year of study.");
        return false;
    }
    if (!document.getElementById('input-division').value) {
        showToast("Please select your division.");
        return false;
    }
    if (!document.getElementById('input-batch').value) {
        showToast("Please select your practical batch.");
        return false;
    }
    if (!document.getElementById('check-consent').checked) {
        showToast("You must accept the academic research consent disclaimer.");
        return false;
    }
    return true;
}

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

function calculateFaceMetrics(lm) {
    const nose = lm[1];
    const leftCheek = lm[234];
    const rightCheek = lm[454];
    const topHead = lm[10];
    const chin = lm[152];

    const cheekWidth = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y) || 0.001;
    const midCheekX = (leftCheek.x + rightCheek.x) / 2;
    const yawOffset = (nose.x - midCheekX) / cheekWidth;

    const faceHeight = Math.hypot(chin.x - topHead.x, chin.y - topHead.y) || 0.001;
    const midVertY = (topHead.y + chin.y) / 2;
    const pitchOffset = (nose.y - midVertY) / faceHeight;

    const roll = Math.atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x) * (180 / Math.PI);

    const lipLeft = lm[61];
    const lipRight = lm[291];
    const mouthWidth = Math.hypot(lipRight.x - lipLeft.x, lipRight.y - lipLeft.y);
    const smileRatio = mouthWidth / cheekWidth;

    const eyeTop = lm[159];
    const eyeBottom = lm[145];
    const eyeLeft = lm[33];
    const eyeRight = lm[133];
    const ear = Math.hypot(eyeTop.x - eyeBottom.x, eyeTop.y - eyeBottom.y) / (Math.hypot(eyeRight.x - eyeLeft.x, eyeRight.y - eyeLeft.y) || 0.001);

    return { yawOffset, pitchOffset, roll, smileRatio, ear };
}

function checkPoseMatch(targetType, m) {
    const yVal = isCameraMirrored ? m.yawOffset : -m.yawOffset;

    switch (targetType) {
        case 'frontal':
            return Math.abs(yVal) < 0.08 && Math.abs(m.pitchOffset - 0.02) < 0.10;
        case 'left_slight':
            return yVal >= 0.10 && yVal <= 0.22;
        case 'left_moderate':
            return yVal > 0.22;
        case 'right_slight':
            return yVal <= -0.10 && yVal >= -0.22;
        case 'right_moderate':
            return yVal < -0.22;
        case 'chin_up':
            return m.pitchOffset < -0.05;
        case 'chin_down':
            return m.pitchOffset > 0.08;
        case 'smile_blink':
            return m.smileRatio > 0.36 || m.ear < 0.18;
        default:
            return false;
    }
}

function getPoseGuidanceText(targetType, m) {
    const yVal = isCameraMirrored ? m.yawOffset : -m.yawOffset;

    switch (targetType) {
        case 'frontal':
            return Math.abs(yVal) >= 0.08 ? "Center your head in oval" : "Look straight into camera";
        case 'left_slight':
            return yVal < 0.10 ? "Turn head slightly LEFT (~20°)" : "Hold 20° left angle...";
        case 'left_moderate':
            return yVal <= 0.22 ? "Turn head further LEFT (~45°)" : "Hold 45° left angle...";
        case 'right_slight':
            return yVal > -0.10 ? "Turn head slightly RIGHT (~20°)" : "Hold 20° right angle...";
        case 'right_moderate':
            return yVal >= -0.22 ? "Turn head further RIGHT (~45°)" : "Hold 45° right angle...";
        case 'chin_up':
            return m.pitchOffset >= -0.05 ? "Tilt head UPWARDS (+15°)" : "Hold chin up position...";
        case 'chin_down':
            return m.pitchOffset <= 0.08 ? "Tilt head DOWNWARDS (-15°)" : "Hold chin down position...";
        case 'smile_blink':
            return "Smile or Blink your eyes";
        default:
            return "Align face inside oval guide";
    }
}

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

    showToast(`Angle ${currentPoseIndex + 1} Captured!`);

    const nextEmptyIndex = capturedPhotos.findIndex(img => img === null);
    if (nextEmptyIndex !== -1) {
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
    currentPoseIndex = 0;
    renderPoseList();
    renderThumbnailTray();
    initializeCameraAndAI();
}

function renderPoseList() {
    const container = document.getElementById('pose-list-container');
    if (!container) return;

    container.innerHTML = POSE_STEPS.map((pose, idx) => {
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
                                ${isCaptured ? '<i class="fa-solid fa-check"></i>' : idx + 1}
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

    tray.innerHTML = POSE_STEPS.map((pose, idx) => {
        const photo = capturedPhotos[idx];
        return `
                    <div onclick="selectPoseStep(${idx})" class="relative aspect-square rounded-xl bg-slate-100 border border-slate-300 overflow-hidden cursor-pointer hover:border-cyan-600 transition group shadow-sm">
                        ${photo ? `<img src="${photo}" class="w-full h-full object-cover">` : `<div class="w-full h-full flex flex-col items-center justify-center text-slate-500 text-[10px] p-1 text-center font-bold"><i class="fa-solid ${pose.icon} mb-1 text-sm text-slate-400"></i>Angle ${idx + 1}</div>`}
                        <div class="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-xs text-white font-extrabold">
                            ${photo ? 'Retake' : 'Capture'}
                        </div>
                        <div class="absolute bottom-1 left-1 right-1 bg-slate-900/80 px-1 py-0.5 rounded text-[9px] text-white font-mono font-bold truncate text-center">
                            A${idx + 1}
                        </div>
                    </div>
                `;
    }).join('');
}

// =====================================================================
// STEP 3 - VERIFICATION + UPLOAD  (starts here)
// Photo review grid, image compression, one-click upload to the backend.
// HTML for this step: #step-section-3 in index.html
// =====================================================================

function populateVerificationGrid() {
    document.getElementById('review-name').innerText = studentData.fullName;
    document.getElementById('review-prn').innerText = studentData.prn;
    document.getElementById('review-dept').innerText = `${studentData.department} (${studentData.year}) • Div ${studentData.division} • Batch ${studentData.batch}`;
    const submitLabel = document.getElementById('submit-btn-label');
    if (submitLabel) submitLabel.innerText = studentData.isUpdate ? 'Update My Photos' : 'Submit Registration';

    const grid = document.getElementById('verification-grid');
    grid.innerHTML = POSE_STEPS.map((pose, idx) => {
        const photo = capturedPhotos[idx];
        const ratio = (capturedAspects[idx] || 4 / 3).toFixed(3);
        return `
                    <div class="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden p-2 space-y-2 shadow-sm">
                        <div class="rounded-lg overflow-hidden bg-slate-900 relative" style="aspect-ratio: ${ratio}">
                            <img src="${photo}" alt="${pose.name}" class="w-full h-full object-cover">
                            <span class="absolute top-1 left-1 bg-slate-900/90 px-2 py-0.5 rounded text-[10px] text-cyan-300 font-mono font-bold">
                                Angle ${idx + 1}
                            </span>
                        </div>
                        <div class="text-xs font-extrabold text-slate-900 truncate">${pose.name}</div>
                    </div>
                `;
    }).join('');
}

async function compressBase64Image(base64Str, maxWidth = 640, maxHeight = 480, quality = 0.72) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;
            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve(base64Str);
        img.src = base64Str;
    });
}

// Locks the submit button while the upload runs so a second tap cannot send it twice.
function setSubmitting(active) {
    isSubmitting = active;
    const btn = document.getElementById('btn-submit');
    const retake = document.getElementById('btn-retake-photos');
    const label = document.getElementById('submit-btn-label');
    const icon = document.getElementById('submit-btn-icon');
    if (btn) btn.disabled = active;
    if (retake) retake.disabled = active;
    if (label) {
        label.innerText = active
            ? 'Uploading… please wait'
            : (studentData.isUpdate ? 'Update My Photos' : 'Submit Registration');
    }
    if (icon) {
        icon.className = active ? 'fa-solid fa-circle-notch animate-spin' : 'fa-solid fa-cloud-arrow-up';
    }
}

// Canvas -> compressed JPEG Blob (no data: fetch needed, which the page's CSP would block).
function compressToBlob(dataUrl, maxWidth = 640, maxHeight = 480, quality = 0.9) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            let width = img.width;
            let height = img.height;
            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            canvas.getContext('2d').drawImage(img, 0, 0, width, height);
            canvas.toBlob(b => b ? resolve(b) : reject(new Error('Could not prepare photo')), 'image/jpeg', quality);
        };
        img.onerror = () => reject(new Error('Could not read photo'));
        img.src = dataUrl;
    });
}

// Upload one angle (3 tries), then tell the database it arrived.
async function uploadOnePhoto(prn, angle, blob) {
    const path = `${prn}/angle_${angle}.jpg`;
    let lastErr = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const { error } = await sb.storage.from(APP_CONFIG.photoBucket)
                .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
            // 409 = file already there from an earlier, interrupted attempt: safe to continue.
            const alreadyThere = error && (String(error.statusCode) === '409' || /already exists|duplicate/i.test(error.message || ''));
            if (error && !alreadyThere) throw error;
            if (alreadyThere && studentData.isUpdate) {
                throw new Error('Existing photos cannot be replaced until sign-in is enabled.');
            }
            const rec = await sb.rpc('record_photo', { p_prn: prn, p_angle: angle });
            if (rec.error) throw rec.error;
            return;
        } catch (e) {
            lastErr = e;
            if (attempt < 3) await new Promise(r => setTimeout(r, 700 * attempt));
        }
    }
    throw lastErr || new Error('Upload failed');
}

// Turn a database error into a message a student can act on.
function friendlyDbError(err) {
    const msg = (err && err.message) || '';
    if (/already registered/i.test(msg)) return 'This PRN is already registered.';
    if (err && err.code === '23505') {
        if (/mobile/i.test(msg)) return 'This mobile number is already used by another registration.';
        return 'Some of these details already belong to another registration.';
    }
    if (err && err.code === '23503') return 'Your department is not set up in the system yet. Contact your coordinator.';
    console.error('register_student failed:', err);
    return 'Could not save your details. [' + ((err && (err.code || err.status)) || 'error') + '] ' + msg.slice(0, 140);
}

async function submitDataset() {
    if (isSubmitting) return;   // ignore repeat taps
    if (!allPhotosCaptured()) {
        showToast("Please capture all 8 photos first.");
        return;
    }
    setSubmitting(true);

    const progressContainer = document.getElementById('upload-progress-container');
    const progressBar = document.getElementById('upload-progress-bar');
    const progressText = document.getElementById('upload-status-text');
    const percentageText = document.getElementById('upload-percentage');
    const setProgress = (pct, text) => {
        progressBar.style.width = pct + '%';
        percentageText.innerText = pct + '%';
        if (text) progressText.innerText = text;
    };

    progressContainer.classList.remove('hidden');

    try {
        if (!sb) throw new Error("Submission is not available right now. Please contact your coordinator.");

        // 1) Student details (one row per PRN).
        setProgress(5, "Saving your details...");
        const info = parsePRN(studentData.prn);
        const deptCode = Object.keys(APP_CONFIG.deptCodes).find(k => APP_CONFIG.deptCodes[k] === studentData.department) || info.baseDeptCode;
        const years = info.isDSY ? APP_CONFIG.courseDurationYears - 1 : APP_CONFIG.courseDurationYears;
        const ayBatch = `${info.admissionYear}-${String((info.admissionYear + years) % 100).padStart(2, '0')}`;

        const saved = await sb.from('students').select('prn').eq('prn', studentData.prn).maybeSingle();
        if (saved.error) throw new Error(friendlyDbError(saved.error));
        const { error: dbErr } = saved.data ? {} : await sb.rpc('register_student', {
            p_prn: studentData.prn,
            p_full_name: studentData.fullName,
            p_mobile_no: studentData.phone,
            p_dept_code: deptCode,
            p_ay_batch: ayBatch,
            p_year_of_study: ({ 'FY': 'FY', 'SY': 'SY', 'TY': 'TY', 'Final Year': 'LY' })[mapYearKey(studentData.year)] || 'Graduated',
            p_division: studentData.division,
            p_batch: studentData.batch
        });
        if (dbErr) throw new Error(friendlyDbError(dbErr));

        // 2) Photos, one at a time, each with its own retry.
        const maxW = APP_CONFIG.imageOptimization ? APP_CONFIG.imageOptimization.maxWidth : 640;
        const maxH = APP_CONFIG.imageOptimization ? APP_CONFIG.imageOptimization.maxHeight : 480;
        const quality = APP_CONFIG.imageOptimization ? APP_CONFIG.imageOptimization.quality : 0.9;

        for (let i = 0; i < capturedPhotos.length; i++) {
            setProgress(10 + Math.round((i / 8) * 88), `Uploading photo ${i + 1} of 8...`);
            const blob = await compressToBlob(capturedPhotos[i], maxW, maxH, quality);
            try {
                await uploadOnePhoto(studentData.prn, i + 1, blob);
            } catch (e) {
                console.warn(`Photo ${i + 1} failed:`, e && e.message);
                throw new Error(`Photo ${i + 1} could not be uploaded. Check your internet and tap submit again - finished photos are kept.`);
            }
        }

        setProgress(100, "Done");

        // Success: the button stays locked and the photos are wiped from the page.
        populateReceipt();
        wipeLocalPhotos();
        setTimeout(() => goToStep(4), 600);

    } catch (err) {
        console.error("Submission failed:", err && err.message);
        progressContainer.classList.add('hidden');
        setSubmitting(false);   // only a failed upload may be tried again
        if (err && /already registered/i.test(err.message || '')) {
            setRegisteredState(true);
            showToast("This PRN is already registered. Photo updates need sign-in, which is not enabled yet.", 6000, 'warning');
            goToStep(1);
            return;
        }
        showToast(err && err.message ? err.message : "Upload failed. Please try again.", 6000);
    }
}

// =====================================================================
// STEP 4 - SUBMISSION RECEIPT  (starts here)
// Receipt, wiping photos from memory after upload, reset for the next student.
// HTML for this step: #step-section-4 in index.html
// =====================================================================

// Remove the photos from memory and from the page once they have been uploaded (shared devices).
function wipeLocalPhotos() {
    capturedPhotos = new Array(8).fill(null);
    const grid = document.getElementById('verification-grid');
    if (grid) grid.innerHTML = '';
    const tray = document.getElementById('thumbnail-tray');
    if (tray) tray.innerHTML = '';
}

function populateReceipt() {
    const refId = `MIT-VA-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    document.getElementById('receipt-ref-id').innerText = refId;
    const receiptTitle = document.getElementById('receipt-title');
    if (receiptTitle) receiptTitle.innerText = studentData.isUpdate ? 'Photos Updated Successfully' : 'Registration Successful';
    document.getElementById('receipt-timestamp').innerText = formatDateTime24();
    document.getElementById('receipt-prn').innerText = studentData.prn;
}

function downloadReceiptPDF() {
    window.print();
}

function resetDatasetPortal() {
    capturedPhotos = new Array(8).fill(null);
    capturedAspects = new Array(8).fill(4 / 3);
    studentData = {};
    setSubmitting(false);
    const progress = document.getElementById('upload-progress-container');
    if (progress) progress.classList.add('hidden');
    currentPoseIndex = 0;
    captureComplete = false;
    const doneEl = document.getElementById('camera-done-overlay');
    if (doneEl) doneEl.classList.add('hidden');
    prnCheckToken++;
    setRegisteredState(false);
    document.getElementById('student-form').reset();
    deptAutoSet = false;
    yearAutoSet = false;
    lastAutoEmail = '';
    setDeptLocked(false);
    setEmailLocked(false);
    showPrnInfo('', 'neutral');
    goToStep(1);
}