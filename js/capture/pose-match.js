function calculateFaceMetrics(lm) {
    const nose = lm[1];
    const leftCheek = lm[234];
    const rightCheek = lm[454];
    const topHead = lm[10];
    const chin = lm[152];

    const cheekWidth = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y) || 0.001;
    const midCheekX = (leftCheek.x + rightCheek.x) / 2;
    const yawOffset = (nose.x - midCheekX) / cheekWidth;

    const faceHeight = Math.hypot(chin.x - topHead.x, chin.y - topHead.y) || 0.001;
    const midVertY = (topHead.y + chin.y) / 2;
    const pitchOffset = (nose.y - midVertY) / faceHeight;

    const roll = Math.atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x) * (180 / Math.PI);

    const lipLeft = lm[61];
    const lipRight = lm[291];
    const mouthWidth = Math.hypot(lipRight.x - lipLeft.x, lipRight.y - lipLeft.y);
    const smileRatio = mouthWidth / cheekWidth;

    const eyeTop = lm[159];
    const eyeBottom = lm[145];
    const eyeLeft = lm[33];
    const eyeRight = lm[133];
    const ear = Math.hypot(eyeTop.x - eyeBottom.x, eyeTop.y - eyeBottom.y) / (Math.hypot(eyeRight.x - eyeLeft.x, eyeRight.y - eyeLeft.y) || 0.001);

    return { yawOffset, pitchOffset, roll, smileRatio, ear };
}

function checkPoseMatch(targetType, m) {
    const yVal = isCameraMirrored ? m.yawOffset : -m.yawOffset;

    switch (targetType) {
        case 'frontal':
            return Math.abs(yVal) < 0.08 && Math.abs(m.pitchOffset - 0.02) < 0.10;
        case 'left_slight':
            return yVal >= 0.10 && yVal <= 0.22;
        case 'left_moderate':
            return yVal > 0.22;
        case 'right_slight':
            return yVal <= -0.10 && yVal >= -0.22;
        case 'right_moderate':
            return yVal < -0.22;
        case 'chin_up':
            return m.pitchOffset < -0.05;
        case 'chin_down':
            return m.pitchOffset > 0.08;
        case 'smile_blink':
            return m.smileRatio > 0.36 || m.ear < 0.18;
        default:
            return false;
    }
}

function getPoseGuidanceText(targetType, m) {
    const yVal = isCameraMirrored ? m.yawOffset : -m.yawOffset;

    switch (targetType) {
        case 'frontal':
            return Math.abs(yVal) >= 0.08 ? "Center your head in oval" : "Look straight into camera";
        case 'left_slight':
            return yVal < 0.10 ? "Turn head slightly LEFT (~20°)" : "Hold 20° left angle...";
        case 'left_moderate':
            return yVal <= 0.22 ? "Turn head further LEFT (~45°)" : "Hold 45° left angle...";
        case 'right_slight':
            return yVal > -0.10 ? "Turn head slightly RIGHT (~20°)" : "Hold 20° right angle...";
        case 'right_moderate':
            return yVal >= -0.22 ? "Turn head further RIGHT (~45°)" : "Hold 45° right angle...";
        case 'chin_up':
            return m.pitchOffset >= -0.05 ? "Tilt head UPWARDS (+15°)" : "Hold chin up position...";
        case 'chin_down':
            return m.pitchOffset <= 0.08 ? "Tilt head DOWNWARDS (-15°)" : "Hold chin down position...";
        case 'smile_blink':
            return "Smile or Blink your eyes";
        default:
            return "Align face inside oval guide";
    }
}

