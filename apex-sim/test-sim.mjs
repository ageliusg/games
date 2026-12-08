import assert from 'node:assert/strict';
import { TRACKS, buildTrackSpline } from './data.js';
import { computeCarSpec, createCarState, stepCarPhysics, resolveCarCollisions } from './physics.js';
import { computeAiInput } from './ai.js';
import {
  createDefaultProfile,
  buyPart,
  upgradeSkill,
  awardRaceRewards
} from './progression.js';

const spline = buildTrackSpline(TRACKS[0]);
assert.ok(spline.totalLength > 800, 'Track spline totalLength should be > 800m');

const profile = createDefaultProfile();
const spec = computeCarSpec(profile);
const player = createCarState({
  id: 'player',
  name: 'Player',
  color: '#f43f5e',
  spec,
  compoundId: 'soft',
  spline,
  startIdx: Math.floor(spline.sampleCount * 0.86),
  lateralOffset: 0,
  isPlayer: true
});

// 1. Accelerate in Gear 1 -> 2 -> 3 over 6 seconds
for (let i = 0; i < 360; i++) {
  const shiftUp = player.rpm > spec.redlineRpm * 0.9 && player.gear < 4;
  stepCarPhysics(
    player,
    { throttle: 1, brake: 0, steer: 0, shiftUp, shiftDown: false, togglePit: false },
    spline,
    [player],
    1 / 60,
    i / 60
  );
}
assert.ok(player.speed > 25, `Car should accelerate past 25 m/s in 6s, got ${player.speed.toFixed(2)}`);
assert.ok(player.gear >= 2, `Car should have shifted up, current gear: ${player.gear}`);
assert.ok(player.fuel < spec.fuelCapacity, 'Fuel should burn under full throttle');

// 2. Cornering should increase tire temp and reduce tire health
const tempBefore = player.tireTemp;
const healthBefore = player.tireHealth;
for (let i = 0; i < 180; i++) {
  stepCarPhysics(
    player,
    { throttle: 0.8, brake: 0, steer: 0.8, shiftUp: false, shiftDown: false, togglePit: false },
    spline,
    [player],
    1 / 60,
    3 + i / 60
  );
}
assert.ok(player.tireTemp > tempBefore, 'Tire temp should rise under sustained cornering');
assert.ok(player.tireHealth < healthBefore, 'Tire health should degrade under load');

// 3. AI input should produce valid bounded controls
const aiCar = createCarState({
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
const aiInput = computeAiInput(aiCar, { skill: 0.95, aggression: 0.8 }, spline, [player, aiCar]);
assert.ok(aiInput.throttle >= 0 && aiInput.throttle <= 1);
assert.ok(aiInput.steer >= -1 && aiInput.steer <= 1);

// 4. Progression checks: reject level-gated part, allow level 1 part, level up & spend skill
const lockedRes = buyPart(profile, 'engine', 'eng_2');
assert.equal(lockedRes.ok, false, 'Should reject level 3 part at level 1');

const reward = awardRaceRewards(profile, {
  track: TRACKS[0],
  position: 1,
  gotFastestLap: true,
  wallHits: 0,
  bestLapTime: 34.5
});
assert.ok(reward.totalCash > 1400, 'P1 + bonuses should exceed base purse');
assert.ok(profile.level >= 2, 'XP reward should level up player from level 1');
assert.ok(profile.skillPoints >= 1, 'Level up should grant skill point');

const skillRes = upgradeSkill(profile, 'tire_whisperer');
assert.equal(skillRes.ok, true, 'Should spend skill point on Tire Whisperer');

const eng1Res = buyPart(profile, 'engine', 'eng_1');
assert.equal(eng1Res.ok, true, 'Should afford and buy eng_1 after race');

// 5. Car-to-car collision should separate overlapping cars and transfer momentum
const carA = createCarState({ id: 'cA', name: 'A', color: '#fff', spec, spline, startIdx: 0, lateralOffset: 0 });
const carB = createCarState({ id: 'cB', name: 'B', color: '#fff', spec, spline, startIdx: 0, lateralOffset: 0 });
carA.x = 0; carA.z = 0; carA.vx = 10; carA.vz = 0;
carB.x = 1.0; carB.z = 0; carB.vx = 0; carB.vz = 0;
resolveCarCollisions([carA, carB]);
assert.ok(Math.hypot(carB.x - carA.x, carB.z - carA.z) > 1.5, 'Overlapping cars must be pushed apart');
assert.ok(carB.vx > 0 && carA.vx < 10, 'Momentum should transfer on car-to-car impact');

// 6. AI pit-exit should merge smoothly back to raceway without wall hits
const pitExitAi = createCarState({
  id: 'ai_pit',
  name: 'PitAI',
  color: '#38bdf8',
  spec,
  spline,
  startIdx: Math.floor(spline.sampleCount * 0.91),
  lateralOffset: spline.pitSide * (spline.width * 0.5 + 7.2),
  isPlayer: false,
  autoShift: true
});
pitExitAi.pitState = 'exiting';
pitExitAi.vx = Math.sin(pitExitAi.yaw) * 18;
pitExitAi.vz = Math.cos(pitExitAi.yaw) * 18;
for (let i = 0; i < 300; i++) {
  const inp = computeAiInput(pitExitAi, { skill: 0.95, aggression: 0.8 }, spline, [pitExitAi]);
  stepCarPhysics(pitExitAi, inp, spline, [pitExitAi], 1 / 60, i / 60);
}
assert.equal(pitExitAi.wallHits, 0, `AI pit exit must not hit walls, got ${pitExitAi.wallHits}`);
assert.ok(pitExitAi.speed > 20, `AI pit exit should accelerate back to race speed, got ${pitExitAi.speed.toFixed(2)}`);

// 7. AI should request wet tires in heavy rain when running dry slicks
const rainAi = createCarState({
  id: 'ai_rain',
  name: 'RainAI',
  color: '#38bdf8',
  spec,
  compoundId: 'medium',
  spline,
  startIdx: 20,
  lateralOffset: 0,
  isPlayer: false,
  autoShift: true
});
computeAiInput(rainAi, { skill: 0.95, aggression: 0.8 }, spline, [rainAi], { wetness: 0.72 });
assert.equal(rainAi.pitState, 'requested', 'AI should request pit stop in heavy rain on dry slicks');
assert.equal(rainAi.pitTargetCompound, 'wet', 'AI should select Full Wet tires at 72% wetness');

console.log('ALL SIM TESTS PASSED:', {
  speedMs: Number(player.speed.toFixed(2)),
  gear: player.gear,
  tireTemp: Number(player.tireTemp.toFixed(1)),
  tireHealth: Number(player.tireHealth.toFixed(2)),
  level: profile.level,
  cash: profile.cash
});
