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

