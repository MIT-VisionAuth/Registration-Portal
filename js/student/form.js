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

