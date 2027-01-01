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

