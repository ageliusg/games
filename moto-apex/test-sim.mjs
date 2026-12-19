import assert from 'node:assert/strict';
import { TRACKS, buildTrackSpline } from './data.js';
import { computeBikeSpec, createBikeState, stepBikePhysics, resolveBikeCollisions } from './physics.js';
import { computeAiInput } from './ai.js';
import {
  createDefaultProfile,
  buyPart,
  upgradeSkill,
  awardRaceRewards
} from './progression.js';

const spline = buildTrackSpline(TRACKS[0]);
assert.ok(spline.totalLength > 900, 'Track spline totalLength should be > 900m');

const profile = createDefaultProfile();
const spec = computeBikeSpec(profile);
const player = createBikeState({
  id: 'player',
  name: 'Player',
  color: '#ef4444',
  spec,
  compoundId: 'soft',
  spline,
  startIdx: Math.floor(spline.sampleCount * 0.90),
  lateralOffset: 0,
  isPlayer: true
});

// 1. Accelerate through gears over 6 seconds
for (let i = 0; i < 360; i++) {
  const shiftUp = player.rpm > spec.redlineRpm * 0.91 && player.gear < 4;
  stepBikePhysics(
    player,
    { throttle: 1, brake: 0, steer: 0, tuck: true, shiftUp, shiftDown: false },
    spline,
    [player],
    1 / 60,
    i / 60,
    5
  );
}
assert.ok(player.speed > 35, `Bike should accelerate past 35 m/s in 6s, got ${player.speed.toFixed(2)}`);
assert.ok(player.gear >= 2, `Bike should have shifted up, current gear: ${player.gear}`);
assert.ok(player.fuel < spec.fuelCapacity, 'Fuel should burn under full throttle');

// 2. Lean cornering should build leanAngle, heat tire, and degrade tire health
const tempBefore = player.tireTemp;
const healthBefore = player.tireHealth;
for (let i = 0; i < 45; i++) {
  stepBikePhysics(
    player,
    { throttle: 0.75, brake: 0, steer: 1.0, tuck: false, shiftUp: false, shiftDown: false },
    spline,
    [player],
    1 / 60,
    6 + i / 60,
    5
  );
}
assert.ok(Math.abs(player.leanAngle) > 0.4, `Bike should lean into corner under steering input, got ${player.leanAngle.toFixed(3)}`);
assert.ok(player.tireTemp > tempBefore, 'Tire temp should rise under sustained lean');
assert.ok(player.tireHealth < healthBefore, 'Tire health should degrade under lean load');

// 2b. Hard braking from high speed on straight should trigger stoppie pitch
player.x = spline.samples[0].x;
player.z = spline.samples[0].z;
player.yaw = Math.atan2(spline.samples[0].tx, spline.samples[0].tz);
player.speed = 38;
player.leanAngle = 0;
for (let i = 0; i < 30; i++) {
  stepBikePhysics(
    player,
    { throttle: 0, brake: 1.0, steer: 0, tuck: false, shiftUp: false, shiftDown: false },
    spline,
    [player],
    1 / 60,
    7 + i / 60,
    5
  );
}
assert.ok(player.stoppie > 0.3 && player.pitchAngle < -0.15, `Hard braking should trigger stoppie, got stoppie=${player.stoppie.toFixed(2)}, pitch=${player.pitchAngle.toFixed(2)}`);

// 3. Pro mode (assist OFF) heavy braking at deep lean should trigger front lowside
const proProfile = { ...createDefaultProfile(), assistMode: false };
const proSpec = computeBikeSpec(proProfile);
const proBike = createBikeState({
  id: 'pro',
  name: 'Pro',
  color: '#fff',
  spec: proSpec,
  spline,
  startIdx: 10,
  lateralOffset: 0,
  isPlayer: true
});
proBike.speed = 45;
proBike.leanAngle = 0.95; // ~54 deg
stepBikePhysics(
  proBike,
  { throttle: 0, brake: 1.0, steer: -1, tuck: false, shiftUp: false, shiftDown: false },
  spline,
  [proBike],
  1 / 60,
  1,
  5
);
assert.ok(proBike.crashTimer > 0 && proBike.crashReason === 'FRONT LOWSIDE', 'Pro mode over-braking at deep lean should trigger lowside');

// 4. AI input check
const aiBike = createBikeState({
  id: 'ai_1',
  name: 'AI',
  color: '#38bdf8',
  spec,
  compoundId: 'medium',
  spline,
  startIdx: 10,
  lateralOffset: 2,
  isPlayer: false,
  autoShift: true
});
const aiInput = computeAiInput(aiBike, { skill: 0.95, aggression: 0.8 }, spline, [player, aiBike]);
assert.ok(aiInput.throttle >= 0 && aiInput.throttle <= 1);
assert.ok(aiInput.steer >= -1 && aiInput.steer <= 1);

// 4b. AI should navigate Turn 1 & track cleanly over 20s without hitting runoff wall
for (let i = 0; i < 1200; i++) {
  const input = computeAiInput(aiBike, { skill: 0.95, aggression: 0.8 }, spline, [aiBike]);
  stepBikePhysics(aiBike, input, spline, [aiBike], 1 / 60, i / 60, 5);
  assert.ok(
    Math.abs(aiBike.lateralOffset) < spline.width * 0.5 + 5.5,
    `AI drifted into wall at step ${i}: lateral=${aiBike.lateralOffset.toFixed(2)}`
  );
}
assert.ok(aiBike.totalDistance > 250, `AI should cover > 250m in 20s, got ${aiBike.totalDistance.toFixed(1)}`);

// 5. Progression checks
const lockedRes = buyPart(profile, 'engine', 'eng_2');
assert.equal(lockedRes.ok, false, 'Should reject level 3 part at level 1');

const reward = awardRaceRewards(profile, {
  track: TRACKS[0],
  raceMode: 'gp',
  position: 1,
  gotFastestLap: true,
  penaltyTime: 0,
  bestLapTime: 38.2
});
assert.ok(reward.totalCash > 1800, 'P1 + bonuses should exceed base purse');
assert.ok(profile.level >= 2, 'XP reward should level up rider from level 1');
assert.ok(profile.skillPoints >= 1, 'Level up should grant skill point');

const skillRes = upgradeSkill(profile, 'lean_mastery');
assert.equal(skillRes.ok, true, 'Should spend skill point on Lean Mastery');

const eng1Res = buyPart(profile, 'engine', 'eng_1');
assert.equal(eng1Res.ok, true, 'Should afford and buy eng_1 after race');

// 6. Bike collision separation
const bA = createBikeState({ id: 'bA', name: 'A', color: '#fff', spec, spline, startIdx: 0, lateralOffset: 0 });
const bB = createBikeState({ id: 'bB', name: 'B', color: '#fff', spec, spline, startIdx: 0, lateralOffset: 0 });
bA.x = 0; bA.z = 0; bA.vx = 10; bA.vz = 0;
bB.x = 0.8; bB.z = 0; bB.vx = 0; bB.vz = 0;
resolveBikeCollisions([bA, bB]);
assert.ok(Math.hypot(bB.x - bA.x, bB.z - bA.z) > 1.2, 'Overlapping bikes must be pushed apart');

// 7. Weather & tire strategy: AI on slicks in wet weather should request pit for wet tires
const wetAi = createBikeState({
  id: 'ai_wet',
  name: 'AI Wet',
  color: '#38bdf8',
  spec,
  compoundId: 'medium',
  spline,
  startIdx: 10,
  lateralOffset: 0,
  isPlayer: false,
  autoShift: true
});
wetAi.lap = 2;
computeAiInput(wetAi, { skill: 0.95, aggression: 0.8 }, spline, [wetAi], 'wet');
assert.equal(wetAi.pitState, 'requested', 'AI on slicks should request pit stop in wet weather');
assert.equal(wetAi.pitTargetCompound, 'wet', 'AI should target wet tires in heavy rain');

// 8. Pit servicing should align bike to pit box center and track yaw
const pitBoxIdx = Math.floor(spline.sampleCount * ((spline.pitStartT + spline.pitEndT) * 0.5));
const pitBike = createBikeState({
  id: 'pit_test',
  name: 'Pit Test',
  color: '#ef4444',
  spec,
  spline,
  startIdx: pitBoxIdx,
  lateralOffset: spline.pitSide * (spline.width * 0.5 + 2.5),
  isPlayer: true
});
pitBike.yaw += 0.5;
pitBike.pitState = 'servicing';
pitBike.pitTimer = 0.2;
for (let i = 0; i < 15; i++) {
  stepBikePhysics(pitBike, { throttle: 0, brake: 0, steer: 0 }, spline, [pitBike], 1 / 60, i / 60, 5);
}
const expectedBoxLat = spline.pitSide * (spline.width * 0.5 + 5.0);
const pitSample = spline.samples[pitBoxIdx];
assert.equal(pitBike.pitState, 'exiting', 'Pit bike should transition to exiting after servicing');
assert.ok(Math.abs(pitBike.lateralOffset - expectedBoxLat) < 0.2, `Pit bike should be centered in pit box, got ${pitBike.lateralOffset.toFixed(2)}`);
assert.ok(Math.abs(pitBike.yaw - Math.atan2(pitSample.tx, pitSample.tz)) < 0.05, 'Pit bike yaw should align to pit lane tangent');

// 9. Faster left-to-right lean reversal
const chicaneBike = createBikeState({ id: 'chic', name: 'Chic', color: '#fff', spec, spline, startIdx: 0, lateralOffset: 0, isPlayer: true });
chicaneBike.speed = 35;
chicaneBike.leanAngle = -0.8;
for (let i = 0; i < 21; i++) {
  stepBikePhysics(chicaneBike, { throttle: 0.6, brake: 0, steer: 1.0 }, spline, [chicaneBike], 1 / 60, i / 60, 5);
}
assert.ok(chicaneBike.leanAngle > 0.25, `Left-to-right flick should reverse quickly, got ${chicaneBike.leanAngle.toFixed(3)}`);

// 10. AI Difficulty reward multipliers & pace scaling
const pRookie = createDefaultProfile();
const pAlien = createDefaultProfile();
const rRookie = awardRaceRewards(pRookie, { track: TRACKS[0], raceMode: 'gp', aiDifficulty: 'rookie', position: 1, gotFastestLap: false, penaltyTime: 0, bestLapTime: 40 });
const rAlien = awardRaceRewards(pAlien, { track: TRACKS[0], raceMode: 'gp', aiDifficulty: 'alien', position: 1, gotFastestLap: false, penaltyTime: 0, bestLapTime: 40 });
assert.ok(rAlien.totalCash > rRookie.totalCash, 'Alien difficulty should pay more than Rookie');

console.log('ALL MOTO APEX TESTS PASSED:', {
  speedMs: Number(player.speed.toFixed(2)),
  leanDeg: Number(((Math.abs(player.leanAngle) * 180) / Math.PI).toFixed(1)),
  gear: player.gear,
  tireTemp: Number(player.tireTemp.toFixed(1)),
  level: profile.level,
  cash: profile.cash
});
