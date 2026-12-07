import assert from 'node:assert/strict';
import { TRACKS, buildTrackSpline } from './data.js';
import { computeCarSpec, createCarState, stepCarPhysics } from './physics.js';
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

console.log('ALL SIM TESTS PASSED:', {
  speedMs: Number(player.speed.toFixed(2)),
  gear: player.gear,
  tireTemp: Number(player.tireTemp.toFixed(1)),
  tireHealth: Number(player.tireHealth.toFixed(2)),
  level: profile.level,
  cash: profile.cash
});
