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
    shufflePoseOrder();   // new random order for the next student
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