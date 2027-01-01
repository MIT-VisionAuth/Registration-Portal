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
