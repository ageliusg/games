import {
  TIRE_COMPOUNDS,
  BASE_GEAR_RATIOS,
  BASE_FINAL_DRIVE,
  PARTS_CATALOG,
  SKILLS_CATALOG,
  projectToTrack
} from './data.js';

const WHEEL_RADIUS = 0.33;
const AIR_DENSITY = 1.225;
const FRONTAL_AREA = 2.05;
const GRAVITY = 9.81;

export function computeCarSpec(profile) {
  const eq = profile.equippedParts;
  const eng = PARTS_CATALOG.engine.find((p) => p.id === eq.engine) || PARTS_CATALOG.engine[0];
  const trn = PARTS_CATALOG.transmission.find((p) => p.id === eq.transmission) || PARTS_CATALOG.transmission[0];
  const tir = PARTS_CATALOG.tires.find((p) => p.id === eq.tires) || PARTS_CATALOG.tires[0];
  const aer = PARTS_CATALOG.aero.find((p) => p.id === eq.aero) || PARTS_CATALOG.aero[0];
  const fue = PARTS_CATALOG.fuel.find((p) => p.id === eq.fuel) || PARTS_CATALOG.fuel[0];

  const skills = profile.skills || {};
  const tireWhisperer = skills.tire_whisperer || 0;
  const fuelSaver = skills.fuel_saver || 0;
  const quickShift = skills.quick_shift || 0;
  const trailBraking = skills.trail_braking || 0;
  const slipstreamMaster = skills.slipstream_master || 0;

  const customRatios = profile.gearTuning?.ratios || BASE_GEAR_RATIOS;
  const finalDrive = profile.gearTuning?.finalDrive || BASE_FINAL_DRIVE;
  const wingAngle = profile.aeroTuning?.wingAngle ?? 0.5;
  const brakeBias = profile.aeroTuning?.brakeBias ?? 0.55;

  const spec = {
    peakTorque: eng.peakTorque,
    redlineRpm: eng.redlineRpm,
    idleRpm: 1100,
    shiftTime: Math.max(0.03, trn.shiftTime - quickShift * 0.025),
    tunableGears: trn.tunableGears,
    gearRatios: trn.tunableGears ? [...customRatios] : [...BASE_GEAR_RATIOS],
    finalDrive: trn.tunableGears ? finalDrive : BASE_FINAL_DRIVE,
    baseGrip: tir.baseGrip,
    brakeForce: tir.brakeForce * (1 + (brakeBias - 0.55) * 0.25),
    brakeBias,
    coolingRate: tir.coolingRate,
    mass: aer.mass,
    downforce: aer.downforce * (0.7 + wingAngle * 0.6),
    dragCoeff: aer.dragCoeff * (0.88 + wingAngle * 0.24),
    fuelCapacity: fue.fuelCapacity,
    refuelRate: fue.refuelRate,
    wearMult: 1 - tireWhisperer * 0.1,
    fuelMult: 1 - fuelSaver * 0.08,
    trailBrakeBonus: trailBraking * 0.08,
    slipstreamBonus: slipstreamMaster * 0.15
  };

  spec.pi = Math.round(
    (spec.peakTorque / 260) * 180 +
      (spec.baseGrip / 1.15) * 140 +
      (1280 / spec.mass) * 90 +
      spec.downforce * 45
  );

  return spec;
}

export function createCarState({
  id,
  name,
  color,
  spec,
  compoundId = 'medium',
  spline,
  startIdx = 0,
  lateralOffset = 0,
  isPlayer = false,
  autoShift = false,
  steerSensitivity = 0.65
}) {
  const s = spline.samples[startIdx];
  const yaw = Math.atan2(s.tx, s.tz);
  const x = s.x + s.nx * lateralOffset;
  const z = s.z + s.nz * lateralOffset;

  return {
    id,
    name,
    color,
    spec,
    isPlayer,
    autoShift,
    steerSensitivity,
    x,
    z,
    vx: 0,
    vz: 0,
    yaw,
    yawRate: 0,
    steerAngle: 0,
    speed: 0,
    rpm: spec.idleRpm,
    gear: 1,
    shiftTimer: 0,
    throttle: 0,
    brake: 0,
    lateralSlip: 0,
    inSlipstream: false,
    compoundId,
    tireTemp: 68,
    tireHealth: 100,
    damage: 0,
    fuel: spec.fuelCapacity,
    pitState: 'none',
    pitTimer: 0,
    pitTargetCompound: compoundId,
    lap: 1,
    trackIdx: startIdx,
    progressT: startIdx / spline.sampleCount,
    totalProgress: (startIdx / spline.sampleCount) - 1,
    lapStartTime: 0,
    bestLapTime: null,
    lastLapTime: null,
    lapSplits: new Array(120).fill(null),
    bestLapSplits: null,
    currentDelta: null,
    finished: false,
    finishTime: null,
    wallHits: 0,
    lateralOffset: lateralOffset
  };
}

function getTorqueAtRpm(rpm, peakTorque, redlineRpm) {
  if (rpm >= redlineRpm) return 0;
  const ratio = rpm / redlineRpm;
  if (ratio < 0.25) return peakTorque * (0.55 + ratio * 1.2);
  if (ratio < 0.78) return peakTorque * (0.85 + 0.15 * Math.sin(((ratio - 0.25) / 0.53) * Math.PI));
  return peakTorque * Math.max(0.62, 1 - (ratio - 0.78) * 1.4);
}

function getTempGripFactor(temp, compound) {
  if (temp < compound.optimalMin) {
    return Math.max(0.76, 1 - (compound.optimalMin - temp) * 0.006);
  }
  if (temp > compound.optimalMax) {
    return Math.max(0.68, 1 - (temp - compound.optimalMax) * 0.012);
  }
  return 1.0;
}

function getWeatherFactors(compound, wetness) {
  if (!compound.isWetTire) {
    return {
      grip: Math.max(0.38, 1 - wetness * (compound.wetGripDrop || 0.52)),
      wearMult: 1.0,
      heatMult: 1.0
    };
  }
  if (wetness < compound.idealWetMin) {
    const dryness = (compound.idealWetMin - wetness) / compound.idealWetMin;
    return {
      grip: 0.94 - dryness * 0.08,
      wearMult: 1 + dryness * 1.4,
      heatMult: 1 + dryness * 0.65
    };
  }
  if (wetness > compound.idealWetMax) {
    const excess = (wetness - compound.idealWetMax) / Math.max(0.1, 1 - compound.idealWetMax);
    return {
      grip: 1 - excess * 0.16,
      wearMult: 1.0,
      heatMult: 0.95
    };
  }
  return { grip: 1.0, wearMult: 1.0, heatMult: 1.0 };
}

export function stepCarPhysics(car, input, spline, allCars, dt, raceTime, weather = { wetness: 0, ambientTemp: 28 }) {
  const spec = car.spec;
  const compound = TIRE_COMPOUNDS[car.compoundId] || TIRE_COMPOUNDS.medium;
  const wetness = weather?.wetness ?? 0;
  const ambientTemp = weather?.ambientTemp ?? 28;
  const weatherFx = getWeatherFactors(compound, wetness);

  if (car.pitState === 'servicing') {
    car.vx = 0;
    car.vz = 0;
    car.speed = 0;
    car.rpm = spec.idleRpm + Math.sin(raceTime * 25) * 40;
    car.pitTimer -= dt;
    car.fuel = Math.min(spec.fuelCapacity, car.fuel + spec.refuelRate * dt);

    if (car.pitTimer <= 0) {
      car.compoundId = car.pitTargetCompound || car.compoundId;
      car.tireHealth = 100;
      car.tireTemp = 72;
      car.damage = 0;
      car.fuel = spec.fuelCapacity;
      car.pitState = 'exiting';
    }
    return;
  }

  // Handle shifting
  if (car.shiftTimer > 0) {
    car.shiftTimer = Math.max(0, car.shiftTimer - dt);
  }

  if (car.autoShift && car.shiftTimer <= 0) {
    if (car.rpm > spec.redlineRpm * 0.93 && car.gear < spec.gearRatios.length) {
      car.gear += 1;
      car.shiftTimer = spec.shiftTime;
    } else if (car.rpm < spec.redlineRpm * 0.42 && car.gear > 1) {
      car.gear -= 1;
      car.shiftTimer = spec.shiftTime;
    }
  } else {
    if (input.shiftUp && car.gear < spec.gearRatios.length && car.shiftTimer <= 0) {
      car.gear += 1;
      car.shiftTimer = spec.shiftTime;
    }
    if (input.shiftDown && car.gear > 1 && car.shiftTimer <= 0) {
      car.gear -= 1;
      car.shiftTimer = spec.shiftTime;
    }
  }

  if (input.togglePit && car.pitState === 'none') {
    car.pitState = 'requested';
  } else if (input.togglePit && car.pitState === 'requested') {
    car.pitState = 'none';
  }

  const fwdX = Math.sin(car.yaw);
  const fwdZ = Math.cos(car.yaw);
  const rightX = Math.cos(car.yaw);
  const rightZ = -Math.sin(car.yaw);

  const vForward = car.vx * fwdX + car.vz * fwdZ;
  const vLateral = car.vx * rightX + car.vz * rightZ;
  car.speed = Math.hypot(car.vx, car.vz);

  const throttleInput = Math.max(0, Math.min(1, input.throttle || 0));
  const brakeInput = Math.max(0, Math.min(1, input.brake || 0));
  const handbrakeInput = Math.max(0, Math.min(1, input.handbrake || 0));
  const steerInput = Math.max(-1, Math.min(1, input.steer || 0));

  car.throttle = throttleInput;
  car.brake = Math.max(brakeInput, handbrakeInput);

  // Speed-sensitive steering smoothed by user sensitivity (0.3 .. 1.5)
  const sens = Math.max(0.3, Math.min(1.5, car.steerSensitivity || 0.65));
  const maxSteer = (0.42 * sens) / (1 + Math.abs(vForward) * 0.032);
  const targetSteer = steerInput * maxSteer;
  const steerRate = 5.5 + sens * 3.5;
  car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, dt * steerRate);

  // RPM calculation from wheel speed + clutch slip at launch
  const ratio = spec.gearRatios[car.gear - 1] * spec.finalDrive;
  const wheelOmega = Math.max(0, vForward) / WHEEL_RADIUS;
  const targetRpmFromWheels = (wheelOmega * ratio * 60) / (2 * Math.PI);
  const clutchRpm = spec.idleRpm + throttleInput * 3200;
  const blendedRpm = vForward < 6 ? Math.max(clutchRpm, targetRpmFromWheels) : Math.max(spec.idleRpm, targetRpmFromWheels);
  car.rpm += (Math.min(spec.redlineRpm + 180, blendedRpm) - car.rpm) * Math.min(1, dt * 16);

  // Slipstream detection
  car.inSlipstream = false;
  if (allCars && car.speed > 18) {
    for (let i = 0; i < allCars.length; i++) {
      const other = allCars[i];
      if (other.id === car.id) continue;
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2 && dist < 19) {
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.94) {
          car.inSlipstream = true;
          break;
        }
      }
    }
  }

  // Normal load & tire grip capacity
  const downforceN = 0.5 * AIR_DENSITY * spec.downforce * car.speed * car.speed;
  const normalLoad = spec.mass * GRAVITY + downforceN;
  const tempFactor = getTempGripFactor(car.tireTemp, compound);
  const healthFactor = 0.55 + 0.45 * (car.tireHealth / 100);
  const damageGripFactor = 1 - (car.damage / 100) * 0.22;
  const biasRotBonus = brakeInput > 0.1 && Math.abs(steerInput) > 0.1 ? (0.55 - (spec.brakeBias ?? 0.55)) * 0.45 : 0;
  const trailBonus = brakeInput > 0.1 && Math.abs(steerInput) > 0.1 ? 1 + spec.trailBrakeBonus + biasRotBonus : 1;
  const maxTireForce = normalLoad * spec.baseGrip * compound.gripMult * tempFactor * healthFactor * damageGripFactor * weatherFx.grip * trailBonus;

  // Longitudinal forces
  let driveForce = 0;
  if (car.shiftTimer <= 0 && throttleInput > 0.01) {
    const fuelLimit = car.fuel > 0 ? 1.0 : 0.22;
    const damagePower = 1 - (car.damage / 100) * 0.35;
    const torque = getTorqueAtRpm(car.rpm, spec.peakTorque, spec.redlineRpm);
    driveForce = ((torque * ratio * 0.92) / WHEEL_RADIUS) * throttleInput * fuelLimit * damagePower;
  }

  // Pit lane speed limiter
  if ((car.pitState === 'in_lane' || car.pitState === 'exiting') && vForward > 22) {
    driveForce = Math.min(driveForce, -2500);
  }

  // Engine braking + foot brake + handbrake/drift
  const engineBrake = throttleInput < 0.05 && vForward > 1 ? -180 * (car.gear * 0.6) : 0;
  const effectiveBrake = Math.max(brakeInput, handbrakeInput * 0.85);
  const brakeForce = vForward > 0.3 ? -effectiveBrake * spec.brakeForce : brakeInput > 0.1 ? -2200 * brakeInput : 0;

  // Aero drag + rolling resistance
  const slipstreamDragMult = car.inSlipstream ? Math.max(0.55, 0.78 - spec.slipstreamBonus * 0.15) : 1.0;
  const aeroDrag = -0.5 * AIR_DENSITY * spec.dragCoeff * FRONTAL_AREA * slipstreamDragMult * vForward * Math.abs(vForward);
  const rollingDrag = -0.015 * normalLoad * Math.sign(vForward || 0);

  let longForce = driveForce + brakeForce + engineBrake + aeroDrag + rollingDrag;

  // Track projection & surface penalty
  const proj = projectToTrack(spline, car.x, car.z, car.trackIdx);
  const prevIdx = car.trackIdx;
  car.trackIdx = proj.idx;
  car.lateralOffset = proj.lateral;

  const halfW = spline.width * 0.5;
  const absLat = Math.abs(proj.lateral);
  // Outer wall opens slightly before pitStartT so cars can steer smoothly into the pit entry
  const inPitOpeningT =
    proj.sample.t >= spline.pitStartT - 0.02 && proj.sample.t <= spline.pitEndT + 0.02;
  const inPitZoneT =
    proj.sample.t >= spline.pitStartT && proj.sample.t <= spline.pitEndT;
  const inPitWallT =
    proj.sample.t >= spline.pitStartT + 0.032 && proj.sample.t <= spline.pitEndT - 0.032;
  const inPitCorridor =
    inPitOpeningT &&
    proj.lateral * spline.pitSide > halfW + 1.4 &&
    proj.lateral * spline.pitSide < halfW + 12.2;

  const deltaT = (spline.pitStartT - proj.sample.t + 1) % 1;
  car.distToPit = Math.round(deltaT * spline.totalLength);

  if ((car.pitState === 'requested' || car.pitState === 'none') && inPitCorridor) {
    car.pitState = 'in_lane';
  } else if (car.pitState === 'exiting' && (!inPitOpeningT || Math.abs(proj.lateral) < halfW * 0.7)) {
    car.pitState = 'none';
  }

  if (car.pitState === 'in_lane') {
    const pitBoxT = (spline.pitStartT + spline.pitEndT) * 0.5;
    if (Math.abs(proj.sample.t - pitBoxT) < 0.018) {
      car.pitState = 'servicing';
      car.pitTimer = 3.0 + (car.damage / 100) * 2.5;
      return;
    }
  }

  let offTrackDrag = 1.0;
  if (!inPitCorridor && absLat > halfW + 1.2) {
    offTrackDrag = 0.68;
    longForce -= vForward * 420;
  }

  // Lateral cornering force (handbrake reduces lateral grip for drifting)
  const driftGripMult = handbrakeInput > 0.1 ? 0.62 : 1.0;
  const driftDampMult = handbrakeInput > 0.1 ? 0.42 : 1.0;
  const desiredLatGrip = -vLateral * spec.mass * 7.8 * driftDampMult;
  const clampedLatForce = Math.max(-maxTireForce * offTrackDrag * driftGripMult, Math.min(maxTireForce * offTrackDrag * driftGripMult, desiredLatGrip));

  // Clamp longitudinal force to tire circle
  const clampedLongForce = Math.max(-maxTireForce, Math.min(maxTireForce, longForce));

  const axLocal = clampedLongForce / spec.mass;
  const azLocal = clampedLatForce / spec.mass;

  const axWorld = axLocal * fwdX + azLocal * rightX;
  const azWorld = axLocal * fwdZ + azLocal * rightZ;

  car.vx += axWorld * dt;
  car.vz += azWorld * dt;

  // Yaw dynamics from steering + speed (boosted yaw authority when handbrake drifting)
  const turnAuthority = Math.min(1, car.speed / 5.5) * (handbrakeInput > 0.1 ? 1.32 : 1.0);
  const gripTurnScale = Math.min(1.05, (maxTireForce / (spec.mass * GRAVITY)) * 0.85);
  const targetYawRate = (vForward / 2.65) * Math.sin(car.steerAngle) * gripTurnScale;
  car.yawRate += (targetYawRate * turnAuthority - car.yawRate) * Math.min(1, dt * 10);
  car.yaw += car.yawRate * dt;

  car.x += car.vx * dt;
  car.z += car.vz * dt;

  // Pit wall divider collision (separates raceway from outer pitlane/paddock)
  const newProj = projectToTrack(spline, car.x, car.z, car.trackIdx);
  if (inPitWallT) {
    const pitWallCenter = halfW + 2.2;
    const latOnPitSide = newProj.lateral * spline.pitSide;
    // Check which side of the pit divider wall the car was on before this step
    const prevOnPitSide = proj.lateral * spline.pitSide >= pitWallCenter;
    if (!prevOnPitSide && latOnPitSide > pitWallCenter - 0.5) {
      const excess = latOnPitSide - (pitWallCenter - 0.5);
      car.x -= newProj.sample.nx * spline.pitSide * excess;
      car.z -= newProj.sample.nz * spline.pitSide * excess;
      const vn = car.vx * newProj.sample.nx + car.vz * newProj.sample.nz;
      if (vn * spline.pitSide > 0) {
        car.vx -= newProj.sample.nx * vn * 1.15;
        car.vz -= newProj.sample.nz * vn * 1.15;
      }
    } else if (prevOnPitSide && latOnPitSide < pitWallCenter + 0.5) {
      const excess = (pitWallCenter + 0.5) - latOnPitSide;
      car.x += newProj.sample.nx * spline.pitSide * excess;
      car.z += newProj.sample.nz * spline.pitSide * excess;
      const vn = car.vx * newProj.sample.nx + car.vz * newProj.sample.nz;
      if (vn * spline.pitSide < 0) {
        car.vx -= newProj.sample.nx * vn * 1.15;
        car.vz -= newProj.sample.nz * vn * 1.15;
      }
    }
  }

  // Outer barrier collision (smoothly tapered at pit entry and pit exit)
  let maxWallOffset = halfW + 4.8;
  if (newProj.lateral * spline.pitSide > 0) {
    if (newProj.sample.t >= spline.pitStartT && newProj.sample.t <= spline.pitEndT) {
      maxWallOffset = halfW + 12.0;
    } else if (newProj.sample.t >= spline.pitStartT - 0.03 && newProj.sample.t < spline.pitStartT) {
      const k = (newProj.sample.t - (spline.pitStartT - 0.03)) / 0.03;
      maxWallOffset = halfW + 4.8 + k * 7.2;
    } else if (newProj.sample.t > spline.pitEndT && newProj.sample.t <= spline.pitEndT + 0.03) {
      const k = 1 - (newProj.sample.t - spline.pitEndT) / 0.03;
      maxWallOffset = halfW + 4.8 + k * 7.2;
    }
  }
  if (Math.abs(newProj.lateral) > maxWallOffset) {
    const sign = Math.sign(newProj.lateral);
    const excess = Math.abs(newProj.lateral) - maxWallOffset;
    car.x -= newProj.sample.nx * sign * excess;
    car.z -= newProj.sample.nz * sign * excess;

    const vn = car.vx * newProj.sample.nx + car.vz * newProj.sample.nz;
    if (vn * sign > 0) {
      car.vx -= newProj.sample.nx * vn * 1.25;
      car.vz -= newProj.sample.nz * vn * 1.25;
      car.vx *= 0.82;
      car.vz *= 0.82;
      if (Math.abs(vn) > 4) {
        car.wallHits += 1;
        if (Math.abs(vn) > 6) {
          car.damage = Math.min(100, car.damage + Math.min(28, (Math.abs(vn) - 5) * 1.6));
        }
      }
    }
  }

  // Tire temperature & wear update
  const slipLoad = Math.abs(vLateral) * 0.35 + Math.abs(car.yawRate) * car.speed * 0.04 + brakeInput * car.speed * 0.06;
  car.lateralSlip = Math.min(1, slipLoad / 18);
  const heatGain = slipLoad * 0.95 * compound.heatRate * weatherFx.heatMult * dt;
  const cooling = (car.tireTemp - ambientTemp) * (0.025 + car.speed * 0.0008 + wetness * 0.025) * spec.coolingRate * dt;
  car.tireTemp = Math.max(20, Math.min(145, car.tireTemp + heatGain - cooling));

  const wearLoss = (0.04 + slipLoad * 0.045) * compound.wearRate * weatherFx.wearMult * spec.wearMult * dt;
  car.tireHealth = Math.max(0, car.tireHealth - wearLoss);

  // Fuel consumption
  if (car.fuel > 0) {
    const burnRate = (0.045 + throttleInput * (car.rpm / spec.redlineRpm) * 0.34) * spec.fuelMult;
    car.fuel = Math.max(0, car.fuel - burnRate * dt);
  }

  // Lap progress, live delta & lap completion
  const n = spline.sampleCount;
  car.progressT = car.trackIdx / n;
  const elapsedLap = raceTime - car.lapStartTime;
  const bucket = Math.min(119, Math.max(0, Math.floor(car.progressT * 120)));
  if (car.lapSplits[bucket] === null && elapsedLap > 0.2) {
    car.lapSplits[bucket] = elapsedLap;
  }
  if (car.bestLapSplits && car.bestLapSplits[bucket] !== null) {
    car.currentDelta = elapsedLap - car.bestLapSplits[bucket];
  } else {
    car.currentDelta = null;
  }

  if (prevIdx > n * 0.82 && car.trackIdx < n * 0.18) {
    const lapTime = raceTime - car.lapStartTime;
    if (lapTime > 4) {
      car.lastLapTime = lapTime;
      if (car.bestLapTime === null || lapTime < car.bestLapTime) {
        car.bestLapTime = lapTime;
        car.bestLapSplits = [...car.lapSplits];
      }
      car.lapSplits = new Array(120).fill(null);
      car.lapStartTime = raceTime;
      car.lap += 1;
      if (car.lap > spline.laps && !car.finished) {
        car.finished = true;
        car.finishTime = raceTime;
      }
    }
  } else if (prevIdx < n * 0.18 && car.trackIdx > n * 0.82) {
    car.lap = Math.max(1, car.lap - 1);
  }

  car.totalProgress = (car.lap - 1) + car.progressT;
}

export function resolveCarCollisions(cars) {
  const AXLE_OFFSET = 1.15;
  const RADIUS = 1.02;
  const MIN_DIST = RADIUS * 2;
  const MIN_DIST_SQ = MIN_DIST * MIN_DIST;

  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.pitState === 'servicing') continue;
    const afx = Math.sin(a.yaw) * AXLE_OFFSET;
    const afz = Math.cos(a.yaw) * AXLE_OFFSET;

    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (b.pitState === 'servicing') continue;
      // Quick broadphase check
      if (Math.abs(a.x - b.x) > 5.2 || Math.abs(a.z - b.z) > 5.2) continue;

      const bfx = Math.sin(b.yaw) * AXLE_OFFSET;
      const bfz = Math.cos(b.yaw) * AXLE_OFFSET;

      const aCenters = [
        [a.x + afx, a.z + afz],
        [a.x - afx, a.z - afz]
      ];
      const bCenters = [
        [b.x + bfx, b.z + bfz],
        [b.x - bfx, b.z - bfz]
      ];

      let bestOverlap = 0;
      let nx = 0;
      let nz = 0;

      for (const [ax, az] of aCenters) {
        for (const [bx, bz] of bCenters) {
          const dx = bx - ax;
          const dz = bz - az;
          const dSq = dx * dx + dz * dz;
          if (dSq > 0.0001 && dSq < MIN_DIST_SQ) {
            const dist = Math.sqrt(dSq);
            const overlap = MIN_DIST - dist;
            if (overlap > bestOverlap) {
              bestOverlap = overlap;
              nx = dx / dist;
              nz = dz / dist;
            }
          }
        }
      }

      if (bestOverlap > 0) {
        const push = bestOverlap * 0.5;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;

        if (velAlongNormal < 0) {
          const restitution = 0.25;
          const massA = a.spec.mass;
          const massB = b.spec.mass;
          const jImpulse = (-(1 + restitution) * velAlongNormal) / (1 / massA + 1 / massB);

          a.vx -= (jImpulse / massA) * nx;
          a.vz -= (jImpulse / massA) * nz;
          b.vx += (jImpulse / massB) * nx;
          b.vz += (jImpulse / massB) * nz;

          const impact = Math.abs(velAlongNormal);
          if (impact > 8) {
            const dmg = Math.min(14, (impact - 7) * 1.4);
            a.damage = Math.min(100, (a.damage || 0) + dmg);
            b.damage = Math.min(100, (b.damage || 0) + dmg);
          }
        }
      }
    }
  }
}
