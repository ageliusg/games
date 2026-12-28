import assert from 'node:assert/strict';
import {
  buildShiftSchedule,
  createEndlessTrain,
  getGentaBeats,
  evaluateTerobosResponse,
  isBecakInTrainPath,
  isSemboyan3DarkMode,
  computeActionSpeedMultiplier,
  computeWhistleRange,
  computeCollisionScore,
  computeGrade,
} from './sim-rules.js';

// Shift presets cover all approved events & anomalies
const pagi = buildShiftSchedule('pagi');
assert.equal(pagi.length, 5);
assert.ok(pagi.some((t) => t.event === 'terobos'));
assert.ok(pagi.some((t) => t.cancelled));
assert.ok(pagi.some((t) => t.anomaly === 'as_panas'));

const sore = buildShiftSchedule('sore');
assert.equal(sore.length, 6);
assert.ok(sore.some((t) => t.event === 'truck_snap'));
assert.ok(sore.some((t) => t.event === 'ambulance'));

const malam = buildShiftSchedule('malam');
assert.equal(malam.length, 6);
const becakTrain = malam.find((t) => t.event === 'becak');
assert.ok(becakTrain && becakTrain.leadSec >= 34);
assert.ok(malam.some((t) => t.anomaly === 'no_s21'));

// Semboyan 55 Genta beat codes
assert.equal(getGentaBeats({ dir: 1 }), 1);
assert.equal(getGentaBeats({ dir: -1 }), 2);
assert.equal(getGentaBeats({ dir: 1, cancelled: true }), 4);
assert.equal(getGentaBeats({ dir: -1, klb: true }), 8);

// Stubborn terobos escalation (1x, 2x, 3x whistle -> ready_shout, shout -> retreat)
assert.equal(evaluateTerobosResponse(1, false), 'warn1');
assert.equal(evaluateTerobosResponse(2, false), 'warn2');
assert.equal(evaluateTerobosResponse(3, false), 'ready_shout');
assert.equal(evaluateTerobosResponse(3, true), 'retreat');
assert.equal(evaluateTerobosResponse(0, true), 'retreat');

// Live becak Z collision check (prevents phantom hits once pushed clear)
assert.equal(isBecakInTrainPath(2.2, 2.2), true);
assert.equal(isBecakInTrainPath(4.5, 2.2), false);

// Dark-mode Semboyan 3 red lantern auto-switch
assert.equal(isSemboyan3DarkMode('pagi', false), false);
assert.equal(isSemboyan3DarkMode('sore', true), true);
assert.equal(isSemboyan3DarkMode('malam', false), true);

// Gear, fatigue, collision (-50 clamped), and grades
assert.equal(computeActionSpeedMultiplier(true, true, false, 0), 0.7);
assert.equal(computeActionSpeedMultiplier(false, true, false, 0.7), 0.85);
assert.equal(computeWhistleRange(true), 16);
assert.equal(computeCollisionScore(100), 50);
assert.equal(computeCollisionScore(25), 0);
assert.equal(computeGrade(92), 'Petugas Teladan');

// Endless generator scales and emits KLB / cancelled trains
assert.equal(createEndlessTrain(5, 360).klb, true);
assert.equal(createEndlessTrain(7, 360).cancelled, true);

console.log('ALL_SIM_TESTS_PASSED');
