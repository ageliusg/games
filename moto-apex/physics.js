import {
  BASE_FINAL_DRIVE,
  BASE_GEAR_RATIOS,
  PARTS_CATALOG,
  POWER_MAPS,
  TIRE_COMPOUNDS,
  WEATHER_MODES,
  projectToTrack
} from './data.js';

const DEG_TO_RAD = Math.PI / 180;
const GRAVITY = 9.81;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getPart(category, id) {
  return PARTS_CATALOG[category].find((p) => p.id === id) || PARTS_CATALOG[category][0];
}

export function computeBikeSpec(profile) {
  const engine = getPart('engine', profile.equippedParts.engine);
  const transmission = getPart('transmission', profile.equippedParts.transmission);
  const chassis = getPart('chassis', profile.equippedParts.chassis);
  const aero = getPart('aero', profile.equippedParts.aero);
  const brakes = getPart('brakes', profile.equippedParts.brakes);

  const skills = profile.skills || {};
  const electronics = profile.electronics || {
    tcLevel: 3,
    awLevel: 2,
    ebLevel: 2,
    powerMap: 'race'
  };

  const ratios = transmission.tunableGears && profile.gearTuning?.ratios
    ? [...profile.gearTuning.ratios]
    : [...BASE_GEAR_RATIOS];
  const finalDrive = transmission.tunableGears && profile.gearTuning?.finalDrive
    ? profile.gearTuning.finalDrive
    : BASE_FINAL_DRIVE;

  const leanSkill = 1 + (skills.lean_mastery || 0) * 0.06;
  const maxLeanDeg = (profile.assistMode ? 58 : 64) * (1 + (skills.lean_mastery || 0) * 0.02);

  const pi = Math.round(
    (engine.peakTorque * 2.1) +
    (brakes.baseGrip * 170) +
    ((180 - chassis.mass) * 4.5) +
    (aero.downforce * 95) +
    (1 / Math.max(0.015, transmission.shiftTime)) * 1.4
  );

  return {
    peakTorque: engine.peakTorque,
    redlineRpm: engine.redlineRpm,
    engineBrake: engine.engineBrake,
    shiftTime: transmission.shiftTime,
    tunableGears: transmission.tunableGears,
    ratios,
    finalDrive,
    mass: chassis.mass,
    leanSpeed: chassis.leanSpeed * leanSkill,
    kerbStability: chassis.kerbStability,
    downforce: aero.downforce,
    dragCoeff: aero.dragCoeff,
    hasRideHeight: aero.hasRideHeight,
    tuckDragBonus: aero.tuckDragBonus,
    baseGrip: brakes.baseGrip,
    brakeForce: brakes.brakeForce,
    coolingRate: brakes.coolingRate,
    fuelCapacity: 22.0,
    maxLeanRad: maxLeanDeg * DEG_TO_RAD,
    assistMode: profile.assistMode !== false,
    steerSensitivity: profile.steerSensitivity ?? 0.75,
    electronics: { ...electronics },
    tireWearMult: 1 - (skills.tire_whisperer || 0) * 0.10,
    trailBrakeBonus: 1 + (skills.trail_braking || 0) * 0.08,
    holeshotBonus: 1 + (skills.holeshot_launch || 0) * 0.10,
    draftBonus: 1 + (skills.slipstream_master || 0) * 0.15,
    pi
  };
}

export function createBikeState({
  id,
  name,
  color,
  spec,
  compoundId = 'medium',
  spline,
  startIdx = 0,
  lateralOffset = 0,
  isPlayer = false,
  autoShift = true
}) {
  const sample = spline.samples[startIdx];
  const yaw = Math.atan2(sample.tx, sample.tz);
  const x = sample.x + sample.nx * lateralOffset;
  const z = sample.z + sample.nz * lateralOffset;

  return {
    id,
    name,
    color,
    spec,
    isPlayer,
    autoShift,
    compoundId,
    powerMap: spec.electronics?.powerMap || 'race',
    tcLevel: spec.electronics?.tcLevel ?? 3,
    awLevel: spec.electronics?.awLevel ?? 2,
    ebLevel: spec.electronics?.ebLevel ?? 2,
    x,
    z,
    vx: 0,
    vz: 0,
    yaw,
    speed: 0,
    leanAngle: 0,
    leanVel: 0,
    pitchAngle: 0,
    tuck: 0,
    wheelie: 0,
    stoppie: 0,
    rideHeightActive: false,
    gear: 1,
    rpm: 2400,
    shiftTimer: 0,
    throttle: 0,
    brake: 0,
    steer: 0,
    lateralSlip: 0,
    inDraft: false,
    tireHealth: 100,
    tireTemp: 72,
    fuel: spec.fuelCapacity,
    trackIdx: startIdx,
    lateralOffset,
    progressT: startIdx / spline.sampleCount,
    lap: 1,
    lapStartTime: 0,
    bestLapTime: null,
    lastLapTime: null,
    totalDistance: 0,
    finished: false,
    finishTime: null,
    offTrack: false,
    offTrackTimer: 0,
    warningCooldown: 0,
    trackLimitWarnings: 0,
    penaltyTime: 0,
    crashTimer: 0,
    crashReason: '',
    lastWarnings: 0,
    pitState: 'none', // none | requested | in_lane | servicing | exiting
    pitTimer: 0,
    pitTargetCompound: compoundId
  };
}

function getEngineTorque(rpm, spec, mapMult) {
  const norm = clamp(rpm / spec.redlineRpm, 0.1, 1.08);
  let curve = 0.52;
  if (norm < 0.45) {
    curve = 0.52 + (norm / 0.45) * 0.36;
  } else if (norm < 0.85) {
    curve = 0.88 + ((norm - 0.45) / 0.40) * 0.12;
  } else {
    curve = 1.0 - ((norm - 0.85) / 0.23) * 0.28;
  }
  return spec.peakTorque * Math.max(0.2, curve) * mapMult;
}

export function stepBikePhysics(bike, input, spline, allBikes, dt, raceTime, totalLaps, weatherId = 'dry') {
  if (bike.finished) {
    bike.speed *= Math.max(0, 1 - dt * 1.4);
    bike.leanAngle *= Math.max(0, 1 - dt * 4);
    bike.vx = Math.sin(bike.yaw) * bike.speed;
    bike.vz = Math.cos(bike.yaw) * bike.speed;
    bike.x += bike.vx * dt;
    bike.z += bike.vz * dt;
    return;
  }

  // Crash recovery (Pro mode lowside / highside)
  if (bike.crashTimer > 0) {
    bike.crashTimer = Math.max(0, bike.crashTimer - dt);
    bike.speed *= Math.max(0, 1 - dt * 3.5);
    bike.leanAngle *= Math.max(0, 1 - dt * 5);
    bike.pitchAngle *= Math.max(0, 1 - dt * 5);
    bike.vx = Math.sin(bike.yaw) * bike.speed;
    bike.vz = Math.cos(bike.yaw) * bike.speed;
    bike.x += bike.vx * dt;
    bike.z += bike.vz * dt;
    if (bike.crashTimer === 0) {
      const proj = projectToTrack(spline, bike.x, bike.z, bike.trackIdx);
      bike.yaw = Math.atan2(proj.sample.tx, proj.sample.tz);
      bike.crashReason = '';
    }
    return;
  }

  const spec = bike.spec;
  const compound = TIRE_COMPOUNDS[bike.compoundId] || TIRE_COMPOUNDS.medium;
  const map = POWER_MAPS[bike.powerMap] || POWER_MAPS.race;
  const wheelRadius = 0.31;

  // Toggle pit request
  if (input.togglePit) {
    if (bike.pitState === 'none') bike.pitState = 'requested';
    else if (bike.pitState === 'requested') bike.pitState = 'none';
  }

  // Pit box servicing hold: center bike inside pit box and align yaw to pit lane
  if (bike.pitState === 'servicing') {
    const halfW = spline.width * 0.5;
    const proj = projectToTrack(spline, bike.x, bike.z, bike.trackIdx);
    const boxLat = spline.pitSide * (halfW + 5.0);
    const targetX = proj.sample.x + proj.sample.nx * boxLat;
    const targetZ = proj.sample.z + proj.sample.nz * boxLat;
    const targetYaw = Math.atan2(proj.sample.tx, proj.sample.tz);
    const align = Math.min(1, dt * 8);

    bike.x += (targetX - bike.x) * align;
    bike.z += (targetZ - bike.z) * align;
    let yawDiff = targetYaw - bike.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    bike.yaw += yawDiff * align;
    bike.trackIdx = proj.idx;
    bike.lateralOffset = boxLat;
    bike.progressT = proj.idx / spline.sampleCount;

    bike.pitTimer = Math.max(0, bike.pitTimer - dt);
    bike.speed = 0;
    bike.vx = 0;
    bike.vz = 0;
    bike.leanAngle = 0;
    bike.leanVel = 0;
    bike.pitchAngle = 0;
    bike.stoppie = 0;
    if (bike.pitTimer === 0) {
      bike.x = targetX;
      bike.z = targetZ;
      bike.yaw = targetYaw;
      bike.compoundId = bike.pitTargetCompound || bike.compoundId;
      bike.tireHealth = 100;
      bike.tireTemp = 75;
      bike.fuel = spec.fuelCapacity;
      bike.pitState = 'exiting';
    }
    return;
  }

  // Shift handling
  if (bike.shiftTimer > 0) {
    bike.shiftTimer = Math.max(0, bike.shiftTimer - dt);
  }
  if (input.shiftUp && bike.gear < 6 && bike.shiftTimer <= 0) {
    bike.gear += 1;
    bike.shiftTimer = spec.shiftTime;
  } else if (input.shiftDown && bike.gear > 1 && bike.shiftTimer <= 0) {
    bike.gear -= 1;
    bike.shiftTimer = spec.shiftTime * 0.7;
  }

  if (bike.autoShift && bike.shiftTimer <= 0) {
    if (bike.rpm > spec.redlineRpm * 0.93 && bike.gear < 6 && input.throttle > 0.25) {
      bike.gear += 1;
      bike.shiftTimer = spec.shiftTime;
    } else if (bike.rpm < spec.redlineRpm * 0.44 && bike.gear > 1 && bike.speed > 8) {
      bike.gear -= 1;
      bike.shiftTimer = spec.shiftTime * 0.7;
    }
  }

  const steerSens = bike.isPlayer ? spec.steerSensitivity : 1.0;
  const rawSteer = clamp((input.steer || 0) * steerSens, -1, 1);
  bike.steer = rawSteer;
  bike.throttle = clamp(input.throttle || 0, 0, 1);
  bike.brake = clamp(input.brake || 0, 0, 1);

  // Rider tuck: auto in Assist ON, manual in Pro
  const wantTuck = spec.assistMode
    ? (bike.speed > 32 && Math.abs(bike.leanAngle) < 0.26 && bike.brake < 0.1)
    : Boolean(input.tuck);
  bike.tuck += ((wantTuck ? 1 : 0) - bike.tuck) * Math.min(1, dt * 7);

  // Ride-height / holeshot device on high-speed straights
  bike.rideHeightActive = Boolean(
    spec.hasRideHeight &&
    ((bike.speed > 52 && Math.abs(bike.leanAngle) < 0.18 && bike.brake < 0.1) ||
      (bike.speed < 25 && bike.throttle > 0.8))
  );

  // Tire temp, weather & grip calculation
  const weather = WEATHER_MODES[weatherId] || WEATHER_MODES.dry;
  const isWetTrack = weatherId === 'wet' || weatherId === 'damp';
  const compoundGrip = weatherId === 'wet'
    ? (compound.wetGripMult ?? 0.60)
    : weatherId === 'damp'
      ? (compound.id === 'wet' ? 1.08 : compound.gripMult * 0.84)
      : compound.gripMult;

  const tempDiff = bike.tireTemp < compound.optimalMin
    ? (compound.optimalMin - bike.tireTemp) / 40
    : bike.tireTemp > compound.optimalMax
      ? (bike.tireTemp - compound.optimalMax) / 35
      : 0;
  const tempPenalty = clamp(1 - tempDiff * 0.18, 0.72, 1.0);
  const wearGrip = 0.74 + 0.26 * (bike.tireHealth / 100);
  const kerbFactor = bike.offTrack ? 0.68 * spec.kerbStability : 1.0;
  const totalGrip = spec.baseGrip * compoundGrip * weather.trackGrip * tempPenalty * wearGrip * kerbFactor;

  // Max safe lean cap when Assist ON
  let maxAllowedLean = spec.maxLeanRad;
  if (spec.assistMode) {
    const speedFactor = clamp(bike.speed / 10, 0.65, 1.0);
    const brakeLeanCap = 1 - bike.brake * 0.15;
    maxAllowedLean = spec.maxLeanRad * speedFactor * brakeLeanCap;
  }

  // Lean angle dynamics with counter-steer flick boost for faster left-to-right chicane transitions
  const targetLean = rawSteer * maxAllowedLean;
  const leanDiff = targetLean - bike.leanAngle;
  const reversingLean = targetLean !== 0 && bike.leanAngle !== 0 && Math.sign(targetLean) !== Math.sign(bike.leanAngle);
  const reverseBoost = reversingLean ? (spec.assistMode ? 2.15 : 1.85) : 1.0;
  const flickRate = spec.leanSpeed * (1 - bike.wheelie * 0.35) * reverseBoost;
  const damp = reversingLean ? 12.0 : 9.6;
  bike.leanVel += (leanDiff * flickRate * 8.4 - bike.leanVel * damp) * dt;
  bike.leanAngle = clamp(bike.leanAngle + bike.leanVel * dt, -spec.maxLeanRad, spec.maxLeanRad);

  // Slipstream draft check
  let draftFactor = 1.0;
  bike.inDraft = false;
  const fwdX = Math.sin(bike.yaw);
  const fwdZ = Math.cos(bike.yaw);
  for (let i = 0; i < allBikes.length; i++) {
    const other = allBikes[i];
    if (other.id === bike.id) continue;
    const dx = other.x - bike.x;
    const dz = other.z - bike.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 2.2 && dist < 24 && bike.speed > 26) {
      const align = (dx * fwdX + dz * fwdZ) / dist;
      if (align > 0.93) {
        bike.inDraft = true;
        draftFactor = 1 - 0.22 * spec.draftBonus;
        break;
      }
    }
  }

  // RPM & Drive Force
  const gearRatio = spec.ratios[bike.gear - 1] * spec.finalDrive;
  const wheelRpm = (bike.speed / (2 * Math.PI * wheelRadius)) * 60;
  const targetRpm = clamp(wheelRpm * gearRatio, 2400, spec.redlineRpm * 1.03);
  bike.rpm += (targetRpm - bike.rpm) * Math.min(1, dt * 14);

  let driveForce = 0;
  const fuelEmptyMult = bike.fuel > 0 ? 1.0 : 0.38;
  if (bike.shiftTimer <= 0 && bike.throttle > 0) {
    const engineTorque = getEngineTorque(bike.rpm, spec, map.torqueMult) * fuelEmptyMult;
    driveForce = (engineTorque * gearRatio * 0.92 * bike.throttle) / wheelRadius;
  }

  // Traction control & highside risk at deep lean
  const leanRatio = Math.abs(bike.leanAngle) / spec.maxLeanRad;
  const tcThreshold = 0.45 + (5 - bike.tcLevel) * 0.08;
  if (leanRatio > tcThreshold && bike.throttle > 0.55) {
    if (spec.assistMode || bike.tcLevel >= 3) {
      const tcCut = clamp(1 - (leanRatio - tcThreshold) * (0.5 + bike.tcLevel * 0.14), 0.35, 1.0);
      driveForce *= tcCut;
    } else if (!spec.assistMode && bike.tcLevel <= 2 && leanRatio > 0.84 && bike.throttle > 0.9 && bike.speed > 28) {
      // Pro mode low-TC highside snap
      bike.crashTimer = 1.6;
      bike.crashReason = 'HIGHSIDE (LOW TC)';
      return;
    }
  }

  // Anti-wheelie & pitch dynamics
  const accelRatio = driveForce / (spec.mass * GRAVITY);
  const wheelieTendency = Math.max(0, accelRatio - 0.65) * (bike.gear <= 3 ? 1.0 : 0.4) * (bike.rideHeightActive ? 0.55 : 1.0);
  const awDamp = 1 - (bike.awLevel / 3) * 0.65;
  const targetWheelie = clamp(wheelieTendency * (spec.assistMode ? 0.25 : awDamp) / spec.holeshotBonus, 0, 1);
  bike.wheelie += (targetWheelie - bike.wheelie) * Math.min(1, dt * 6);
  if (bike.wheelie > 0.35 && spec.assistMode) {
    driveForce *= 1 - (bike.wheelie - 0.35) * 0.5;
  }

  // Braking + Pro mode front washout (lowside)
  const brakeForce = spec.brakeForce * bike.brake * (1 + (1 - bike.tuck) * 0.08);
  if (!spec.assistMode && bike.brake > 0.8 && leanRatio > 0.78 && bike.speed > 25) {
    bike.crashTimer = 1.5;
    bike.crashReason = 'FRONT LOWSIDE';
    return;
  }

  // Aerodynamic drag & rolling resistance
  const aeroDownforce = spec.downforce * bike.speed * bike.speed * 0.015;
  const effectiveDrag = spec.dragCoeff * (1 - bike.tuck * spec.tuckDragBonus) * (bike.rideHeightActive ? 0.93 : 1.0) * draftFactor;
  const dragForce = 0.5 * 1.225 * effectiveDrag * 0.62 * bike.speed * bike.speed;
  const engBrakeForce = bike.throttle < 0.05 && bike.speed > 2 ? spec.engineBrake * (1 + bike.ebLevel * 0.22) * 95 : 0;
  const rollingResist = spec.mass * GRAVITY * (bike.offTrack ? 0.085 : 0.015);

  const netForce = driveForce - brakeForce - dragForce - engBrakeForce - rollingResist;
  const accel = netForce / spec.mass;

  // Pit lane speed limiter (60 km/h = 16.7 m/s)
  const maxSpeed = bike.pitState === 'in_lane' || bike.pitState === 'exiting' ? 16.7 : 102;

  // Allow rider walk-back reverse (-4.5 m/s) when stopped/slow and holding brake
  if (bike.speed <= 1.2 && bike.brake > 0.2 && bike.throttle < 0.1) {
    bike.speed = clamp(bike.speed - 6.0 * bike.brake * dt, -4.5, maxSpeed);
  } else {
    bike.speed = clamp(bike.speed + accel * dt, -4.5, maxSpeed);
    if (bike.speed < 0 && bike.brake < 0.1 && bike.throttle < 0.1) {
      bike.speed = Math.min(0, bike.speed + 5.0 * dt);
    }
  }

  // Stoppie dynamics under hard front braking
  const stoppieCond = bike.brake > 0.65 && bike.speed > 12 && Math.abs(bike.leanAngle) < 0.48;
  const targetStoppie = stoppieCond ? clamp((bike.brake - 0.55) * 2.2 * clamp(bike.speed / 28, 0.3, 1), 0, 1) : 0;
  bike.stoppie += (targetStoppie - bike.stoppie) * Math.min(1, dt * (targetStoppie > bike.stoppie ? 7 : 11));

  // Pitch visual angle (wheelie up = positive, brake dive + stoppie = negative)
  const targetPitch = bike.wheelie * 0.28 - (bike.speed > 2 ? bike.brake * 0.12 + bike.stoppie * 0.26 : 0);
  bike.pitchAngle += (targetPitch - bike.pitchAngle) * Math.min(1, dt * 9);

  // Cornering from lean angle: high-grip GP slicks + Assist cornering bite
  const normalLoad = 1 + aeroDownforce / (spec.mass * GRAVITY);
  const assistGripMult = spec.assistMode ? 1.22 : 1.0;
  const maxLatAccel = GRAVITY * totalGrip * 1.85 * assistGripMult * normalLoad * (bike.brake > 0.15 ? 0.92 * spec.trailBrakeBonus : 1.0);
  const desiredLatAccel = GRAVITY * Math.tan(Math.abs(bike.leanAngle)) * 1.82 * (1 + bike.tuck * 0.02);
  const clampedLatAccel = Math.min(desiredLatAccel, maxLatAccel);

  // Assist ON: gentle auto-scrub if entering a corner too hot at full lean
  if (spec.assistMode && desiredLatAccel > maxLatAccel * 1.05 && bike.speed > 18) {
    bike.speed = Math.max(16, bike.speed - (desiredLatAccel - maxLatAccel) * 0.45 * dt);
  }

  const turnSign = bike.leanAngle === 0 ? 0 : -Math.sign(bike.leanAngle);
  let yawRate = 0;
  if (bike.speed > 1.2) {
    yawRate = (turnSign * clampedLatAccel) / Math.max(5.5, bike.speed);
    // Immediate yaw lead during corner-to-corner transitions so steering bites right away
    if (reversingLean && bike.speed > 5) {
      yawRate += -rawSteer * (spec.assistMode ? 0.5 : 0.22);
    }
  } else if (bike.speed < -0.2) {
    // Slow reverse paddle steering
    yawRate = rawSteer * 1.4;
  }

  bike.yaw += yawRate * dt;
  bike.vx = Math.sin(bike.yaw) * bike.speed;
  bike.vz = Math.cos(bike.yaw) * bike.speed;
  bike.x += bike.vx * dt;
  bike.z += bike.vz * dt;
  bike.totalDistance += bike.speed * dt;

  // Slip & tire temp/wear
  const demandRatio = maxLatAccel > 0 ? desiredLatAccel / maxLatAccel : 0;
  bike.lateralSlip = clamp(Math.max(0, demandRatio - 0.82) * 2.2, 0, 1);

  const dryWetHeatMult = !isWetTrack && compound.dryHeatMult ? compound.dryHeatMult : 1.0;
  const dryWetWearMult = !isWetTrack && compound.dryWearMult ? compound.dryWearMult : 1.0;

  const heatGen = (leanRatio * 8.5 + bike.brake * 6.0 + bike.lateralSlip * 14) * compound.heatRate * dryWetHeatMult;
  const cooling = (bike.tireTemp - 58) * 0.065 * spec.coolingRate * weather.coolMult * (0.4 + bike.speed / 80);
  bike.tireTemp = clamp(bike.tireTemp + (heatGen - cooling) * dt, 45, 138);

  const wearPerSec = (0.045 + leanRatio * 0.14 + bike.lateralSlip * 0.35 + bike.brake * 0.08) *
    compound.wearRate * dryWetWearMult * spec.tireWearMult;
  bike.tireHealth = clamp(bike.tireHealth - wearPerSec * dt, 5, 100);

  // Fuel consumption (no pit refuel in MotoGP)
  const fuelBurn = (0.012 + bike.throttle * 0.042 * (bike.rpm / spec.redlineRpm)) * map.fuelMult;
  bike.fuel = Math.max(0, bike.fuel - fuelBurn * dt);

  // Track projection, off-track limits, & lap counting
  const prevT = bike.progressT;
  const proj = projectToTrack(spline, bike.x, bike.z, bike.trackIdx);
  bike.trackIdx = proj.idx;
  bike.lateralOffset = proj.lateral;
  bike.progressT = proj.idx / spline.sampleCount;

  const halfW = spline.width * 0.5;
  const inPitSpan = bike.progressT >= spline.pitStartT && bike.progressT <= spline.pitEndT;
  const inPitEntryMouth = bike.progressT >= spline.pitStartT && bike.progressT <= spline.pitStartT + 0.04;
  const inPitWallSpan = bike.progressT >= spline.pitStartT + 0.028 && bike.progressT <= spline.pitEndT - 0.028;
  const pitBoxT = (spline.pitStartT + spline.pitEndT) * 0.5;
  const onPitSide = proj.lateral * spline.pitSide > halfW + 0.8;

  // Pit lane state transitions (auto-accept clean entry at pit mouth even if P was not pressed)
  if ((bike.pitState === 'requested' && inPitSpan && onPitSide) || (bike.pitState === 'none' && inPitEntryMouth && onPitSide)) {
    bike.pitState = 'in_lane';
  }
  if (bike.pitState === 'in_lane' && Math.abs(bike.progressT - pitBoxT) < 0.015) {
    bike.pitState = 'servicing';
    bike.pitTimer = 2.6;
  }
  if (bike.pitState === 'exiting' && !inPitSpan) {
    bike.pitState = 'none';
  }

  // Smooth pit wall separator collision between race track and pit lane
  if (inPitWallSpan) {
    const wallTrackEdge = spline.pitSide * (halfW + 0.95);
    const wallPitEdge = spline.pitSide * (halfW + 1.65);
    const inPitLaneNow = bike.pitState === 'in_lane' || bike.pitState === 'exiting';
    const trackYaw = Math.atan2(proj.sample.tx, proj.sample.tz);
    if (!inPitLaneNow && proj.lateral * spline.pitSide > halfW + 0.95) {
      bike.x = proj.sample.x + proj.sample.nx * wallTrackEdge;
      bike.z = proj.sample.z + proj.sample.nz * wallTrackEdge;
      bike.yaw = trackYaw;
      bike.speed *= 0.92;
    } else if (inPitLaneNow && proj.lateral * spline.pitSide < halfW + 1.65) {
      bike.x = proj.sample.x + proj.sample.nx * wallPitEdge;
      bike.z = proj.sample.z + proj.sample.nz * wallPitEdge;
      bike.yaw = trackYaw;
      bike.speed *= 0.94;
    }
  }

  bike.offTrack = Math.abs(proj.lateral) > halfW + 0.6 && bike.pitState !== 'in_lane' && bike.pitState !== 'exiting';
  if (bike.warningCooldown > 0) bike.warningCooldown = Math.max(0, bike.warningCooldown - dt);

  if (bike.offTrack && bike.speed > 12) {
    bike.offTrackTimer += dt;
    if (bike.offTrackTimer > 0.55 && bike.warningCooldown <= 0) {
      bike.trackLimitWarnings += 1;
      bike.warningCooldown = 3.0;
      bike.offTrackTimer = 0;
      if (bike.trackLimitWarnings >= 3) {
        bike.penaltyTime += 2.5;
        bike.trackLimitWarnings = 0;
      }
    }
  } else {
    bike.offTrackTimer = 0;
  }

  // Hard barrier clamp outside runoff with smooth merge taper after pit exit
  const inPitExitMerge = bike.progressT > spline.pitEndT && bike.progressT <= spline.pitEndT + 0.025;
  let outerMax = halfW + 7.5;
  if (proj.lateral * spline.pitSide > 0) {
    if (inPitSpan) {
      outerMax = halfW + 8.8;
    } else if (inPitExitMerge) {
      const mergeT = (bike.progressT - spline.pitEndT) / 0.025;
      outerMax = halfW + 8.8 - 1.3 * mergeT;
    }
  }
  if (Math.abs(proj.lateral) > outerMax) {
    const sign = Math.sign(proj.lateral);
    bike.x = proj.sample.x + proj.sample.nx * sign * outerMax;
    bike.z = proj.sample.z + proj.sample.nz * sign * outerMax;
    bike.speed *= 0.62;
  }

  // Lap crossing
  if (prevT > 0.85 && bike.progressT < 0.15 && bike.totalDistance > spline.totalLength * 0.5) {
    const lapTime = raceTime - bike.lapStartTime;
    if (lapTime > 8) {
      bike.lastLapTime = lapTime;
      if (bike.bestLapTime === null || lapTime < bike.bestLapTime) {
        bike.bestLapTime = lapTime;
      }
    }
    bike.lapStartTime = raceTime;
    bike.lap += 1;
    if (bike.lap > totalLaps) {
      bike.finished = true;
      bike.finishTime = raceTime + bike.penaltyTime;
    }
  }
}

export function resolveBikeCollisions(bikes) {
  const minDist = 1.65;
  for (let i = 0; i < bikes.length; i++) {
    for (let j = i + 1; j < bikes.length; j++) {
      const a = bikes[i];
      const b = bikes[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < minDist) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const dvx = b.vx - a.vx;
        const dvz = b.vz - a.vz;
        const relVel = dvx * nx + dvz * nz;
        if (relVel < 0) {
          const impulse = -relVel * 0.55;
          a.vx -= nx * impulse;
          a.vz -= nz * impulse;
          b.vx += nx * impulse;
          b.vz += nz * impulse;
          a.speed = Math.max(0, a.speed * 0.96);
          b.speed = Math.max(0, b.speed * 0.96);
        }
      }
    }
  }
}
