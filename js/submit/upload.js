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

