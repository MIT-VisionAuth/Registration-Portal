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

// The order the poses are asked in is shuffled for every student.
// poseOrder holds POSE_STEPS indexes. Photos stay filed by pose (capturedPhotos[idx] -> angle_<id>.jpg),
// so angle_1.jpg is always "Direct Frontal" in the dataset, whatever order it was taken in.
let poseOrder = [];

function shufflePoseOrder() {
    poseOrder = POSE_STEPS.map((_, i) => i);
    for (let i = poseOrder.length - 1; i > 0; i--) {   // Fisher-Yates
        const j = Math.floor(Math.random() * (i + 1));
        [poseOrder[i], poseOrder[j]] = [poseOrder[j], poseOrder[i]];
    }
    currentPoseIndex = poseOrder[0];
}

// 1-based position of a pose in this student's order (what the screen shows).
function poseNumber(idx) {
    return poseOrder.indexOf(idx) + 1;
}

shufflePoseOrder();
