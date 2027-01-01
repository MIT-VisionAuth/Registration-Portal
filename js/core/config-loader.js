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

