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
    grid.innerHTML = poseOrder.map((idx, position) => {
        const pose = POSE_STEPS[idx];
        const photo = capturedPhotos[idx];
        const ratio = (capturedAspects[idx] || 4 / 3).toFixed(3);
        return `
                    <div class="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden p-2 space-y-2 shadow-sm">
                        <div class="rounded-lg overflow-hidden bg-slate-900 relative" style="aspect-ratio: ${ratio}">
                            <img src="${photo}" alt="${pose.name}" class="w-full h-full object-cover">
                            <span class="absolute top-1 left-1 bg-slate-900/90 px-2 py-0.5 rounded text-[10px] text-cyan-300 font-mono font-bold">
                                Angle ${position + 1}
                            </span>
                        </div>
                        <div class="text-xs font-extrabold text-slate-900 truncate">${pose.name}</div>
                    </div>
                `;
    }).join('');
}

