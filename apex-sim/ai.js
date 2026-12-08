export function computeAiInput(car, aiProfile, spline, allCars, weather = { wetness: 0 }) {
  const n = spline.sampleCount;
  const halfW = spline.width * 0.5;
  const wetness = weather?.wetness ?? 0;

  // Pit stop decision (fuel, wear, or weather tire mismatch) if at least 2 laps remain
  const lapsRemaining = spline.laps - car.lap + 1;
  const isWetCompound = car.compoundId === 'inter' || car.compoundId === 'wet';
  const needWetTires = wetness > 0.30 && !isWetCompound;
  const needDryTires = wetness < 0.14 && isWetCompound;

  if (
    car.pitState === 'none' &&
    lapsRemaining >= 2 &&
    (car.fuel < car.spec.fuelCapacity * 0.16 || car.tireHealth < 26 || needWetTires || needDryTires)
  ) {
    car.pitState = 'requested';
    if (wetness > 0.65) {
      car.pitTargetCompound = 'wet';
    } else if (wetness > 0.28) {
      car.pitTargetCompound = 'inter';
    } else {
      car.pitTargetCompound = lapsRemaining <= 3 ? 'soft' : 'medium';
    }
  }

  // Target lateral offset: pit corridor vs racing line + overtaking
  let targetLat = 0;
  const inPitWindow =
    car.pitState === 'requested' &&
    car.progressT > spline.pitStartT - 0.04 &&
    car.progressT <= spline.pitEndT;

  if (car.pitState === 'in_lane' || inPitWindow) {
    targetLat = spline.pitSide * (halfW + 7.2);
  } else if (car.pitState === 'exiting') {
    const exitStart = spline.pitEndT - 0.032;
    const exitEnd = spline.pitEndT + 0.01;
    if (car.progressT <= exitStart) {
      targetLat = spline.pitSide * (halfW + 7.2);
    } else {
      const blend = Math.min(1, Math.max(0, (car.progressT - exitStart) / (exitEnd - exitStart)));
      targetLat = spline.pitSide * (halfW + 7.2) * (1 - blend);
    }
  } else {
    // Look for slower cars ahead to overtake
    const fwdX = Math.sin(car.yaw);
    const fwdZ = Math.cos(car.yaw);
    for (let i = 0; i < allCars.length; i++) {
      const other = allCars[i];
      if (other.id === car.id) continue;
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 20) {
        const dot = (dx * fwdX + dz * fwdZ) / (dist || 1);
        if (dot > 0.72 && Math.abs(other.lateralOffset - car.lateralOffset) < 3.2) {
          targetLat = other.lateralOffset >= 0 ? -halfW * 0.52 : halfW * 0.52;
          break;
        }
      }
    }
  }

  // Lookahead steering point
  const lookAheadSteps = Math.max(8, Math.min(22, Math.round(car.speed * 0.35)));
  const targetIdx = (car.trackIdx + lookAheadSteps) % n;
  const targetSample = spline.samples[targetIdx];

  const tx = targetSample.x + targetSample.nx * targetLat;
  const tz = targetSample.z + targetSample.nz * targetLat;

  const toTargetX = tx - car.x;
  const toTargetZ = tz - car.z;
  const desiredYaw = Math.atan2(toTargetX, toTargetZ);

  let yawError = desiredYaw - car.yaw;
  while (yawError > Math.PI) yawError -= Math.PI * 2;
  while (yawError < -Math.PI) yawError += Math.PI * 2;

  const steer = Math.max(-1, Math.min(1, yawError * 2.3));

  // Corner curvature speed profiling (lookahead 12..36 samples)
  let maxCurvature = 0;
  for (let offset = 6; offset <= 34; offset += 2) {
    const s = spline.samples[(car.trackIdx + offset) % n];
    if (s.curvature > maxCurvature) {
      maxCurvature = s.curvature;
    }
  }

  const gripScale = Math.sqrt(car.spec.baseGrip / 1.15) * (1 - wetness * (isWetCompound ? 0.08 : 0.28));
  const cornerSpeedLimit = maxCurvature > 0.002 ? Math.min(92, (2.25 / Math.sqrt(maxCurvature)) * gripScale * aiProfile.skill) : 95;
  const targetSpeed =
    car.pitState === 'in_lane' || (car.pitState === 'exiting' && car.progressT < spline.pitEndT - 0.02)
      ? 20
      : Math.min(95, cornerSpeedLimit);

  let throttle = 1.0;
  let brake = 0.0;

  if (car.speed > targetSpeed + 2.5) {
    throttle = 0;
    brake = Math.min(1, (car.speed - targetSpeed) * 0.14);
  } else if (car.speed > targetSpeed) {
    throttle = 0.35;
  } else {
    throttle = Math.min(1, 0.75 + aiProfile.aggression * 0.25);
  }

  if (Math.abs(yawError) > 0.45 && car.speed > 20) {
    throttle *= 0.45;
  }

  return {
    throttle,
    brake,
    steer,
    shiftUp: false,
    shiftDown: false,
    togglePit: false
  };
}
