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

