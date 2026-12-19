import { AI_DIFFICULTIES } from './data.js';

export function computeAiInput(bike, aiProfile, spline, allBikes, weatherId = 'dry', difficultyId = 'pro') {
  const n = spline.sampleCount;
  const halfW = spline.width * 0.5;
  const diff = AI_DIFFICULTIES[difficultyId] || AI_DIFFICULTIES.pro;

  // Pit stop decision for wear/fuel OR weather tire mismatch (only after Lap 1 start)
  const lapsRemaining = spline.laps - bike.lap + 1;
  const wrongTireForWet = weatherId === 'wet' && bike.compoundId !== 'wet';
  const wrongTireForDry = weatherId === 'dry' && bike.compoundId === 'wet';
  if (
    bike.pitState === 'none' &&
    bike.lap >= 2 &&
    lapsRemaining >= 2 &&
    (bike.fuel < 3.5 || bike.tireHealth < 26 || wrongTireForWet || wrongTireForDry)
  ) {
    bike.pitState = 'requested';
    bike.pitTargetCompound = weatherId === 'wet' ? 'wet' : (lapsRemaining <= 4 ? 'soft' : 'medium');
  }

  // Target lateral offset: pit lane (only enter at pit mouth) vs racing line + overtaking
  let targetLat = 0;
  const inPitWindow =
    bike.pitState === 'requested' &&
    bike.progressT > spline.pitStartT - 0.03 &&
    bike.progressT <= spline.pitStartT + 0.025;

  if (bike.pitState === 'in_lane' || inPitWindow) {
    targetLat = spline.pitSide * (halfW + 5.0);
  } else if (bike.pitState === 'exiting') {
    const exitStart = spline.pitEndT - 0.025;
    const exitEnd = spline.pitEndT + 0.01;
    if (bike.progressT <= exitStart) {
      targetLat = spline.pitSide * (halfW + 5.0);
    } else {
      const blend = Math.min(1, Math.max(0, (bike.progressT - exitStart) / (exitEnd - exitStart)));
      targetLat = spline.pitSide * (halfW + 5.0) * (1 - blend);
    }
  } else {
    const fwdX = Math.sin(bike.yaw);
    const fwdZ = Math.cos(bike.yaw);

    for (let i = 0; i < allBikes.length; i++) {
      const other = allBikes[i];
      if (other.id === bike.id) continue;
      const dx = other.x - bike.x;
      const dz = other.z - bike.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 20) {
        const dot = (dx * fwdX + dz * fwdZ) / (dist || 1);
        if (dot > 0.74 && Math.abs(other.lateralOffset - bike.lateralOffset) < 2.8) {
          targetLat = other.lateralOffset >= 0 ? -halfW * 0.5 : halfW * 0.5;
          break;
        }
      }
    }
  }

  const lookAheadSteps = Math.max(8, Math.min(24, Math.round(bike.speed * 0.34)));
  const targetIdx = (bike.trackIdx + lookAheadSteps) % n;
  const targetSample = spline.samples[targetIdx];

  const tx = targetSample.x + targetSample.nx * targetLat;
  const tz = targetSample.z + targetSample.nz * targetLat;

  const desiredYaw = Math.atan2(tx - bike.x, tz - bike.z);
  let yawError = desiredYaw - bike.yaw;
  while (yawError > Math.PI) yawError -= Math.PI * 2;
  while (yawError < -Math.PI) yawError += Math.PI * 2;

  // Negative steer = positive yawRate (left), positive steer = negative yawRate (right)
  const steer = Math.max(-1, Math.min(1, -yawError * 2.6));

  // Corner curvature speed profiling
  let maxCurvature = 0;
  for (let offset = 4; offset <= 44; offset += 2) {
    const s = spline.samples[(bike.trackIdx + offset) % n];
    if (s.curvature > maxCurvature) {
      maxCurvature = s.curvature;
    }
  }

  const weatherSpeedMult = weatherId === 'wet' && bike.compoundId !== 'wet' ? 0.78 : weatherId === 'damp' ? 0.92 : 1.0;
  const gripScale = Math.sqrt(bike.spec.baseGrip / 1.18) * weatherSpeedMult;
  const cornerSpeedLimit = maxCurvature > 0.002
    ? Math.min(96, (2.35 / Math.sqrt(maxCurvature)) * gripScale * aiProfile.skill * diff.cornerMult)
    : 98 * diff.paceMult;
  const targetSpeed =
    bike.pitState === 'in_lane' || bike.pitState === 'exiting'
      ? 16.0
      : cornerSpeedLimit;

  let throttle = 1.0;
  let brake = 0.0;

  if (bike.speed > targetSpeed + 2.5) {
    throttle = 0;
    brake = Math.min(1, (bike.speed - targetSpeed) * 0.14 * diff.brakeMult);
  } else if (bike.speed > targetSpeed) {
    throttle = 0.35;
  } else {
    throttle = Math.min(1, (0.78 + aiProfile.aggression * 0.22) * diff.paceMult);
  }

  if (Math.abs(yawError) > 0.45 && bike.speed > 22) {
    throttle *= 0.45;
  }

  return {
    throttle,
    brake,
    steer,
    tuck: bike.speed > 34 && Math.abs(yawError) < 0.15,
    shiftUp: false,
    shiftDown: false
  };
}
