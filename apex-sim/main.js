import {
  TRACKS,
  PARTS_CATALOG,
  SKILLS_CATALOG,
  AI_PROFILES,
  TIRE_COMPOUNDS,
  WEATHER_STATES,
  BASE_GEAR_RATIOS,
  BASE_FINAL_DRIVE,
  buildTrackSpline
} from './data.js';
import { computeCarSpec, createCarState, stepCarPhysics, resolveCarCollisions } from './physics.js';
import { computeAiInput } from './ai.js';
import {
  loadProfile,
  saveProfile,
  xpForNextLevel,
  buyPart,
  equipPart,
  upgradeSkill,
  awardRaceRewards
} from './progression.js';
import { RaceRenderer } from './renderer.js';
import { RaceAudio } from './audio.js';

const FIXED_DT = 1 / 60;

const profile = loadProfile();
let selectedTrackId = TRACKS[0].id;
let startCompound = 'medium';
let weatherMode = 'dynamic';
let gameState = 'MENU'; // MENU | COUNTDOWN | RACING | PAUSED | FINISHED
let touchEnabled = window.matchMedia('(pointer: coarse)').matches;

const canvas = document.getElementById('race-canvas');
const renderer = new RaceRenderer(canvas);
const audio = new RaceAudio();

// Dialogs
const menuDialog = document.getElementById('menu-dialog');
const garageDialog = document.getElementById('garage-dialog');
const skillsDialog = document.getElementById('skills-dialog');
const resultsDialog = document.getElementById('results-dialog');
const pauseDialog = document.getElementById('pause-dialog');
const onboardingDialog = document.getElementById('onboarding-dialog');
const hudEl = document.getElementById('hud');
const touchEl = document.getElementById('touch-controls');

function openDialog(dlg) {
  if (dlg && !dlg.open) dlg.showModal();
}

function closeDialog(dlg) {
  if (dlg && dlg.open) dlg.close();
}

// Race runtime state
let activeSpline = buildTrackSpline(TRACKS[0]);
let cars = [];
let playerCar = null;
let raceTime = 0;
let weatherSchedule = [{ at: 0, state: WEATHER_STATES.dry }];
let weather = { stateId: 'dry', label: 'SUNNY', wetness: 0, ambientTemp: 28, rainRate: 0, nextLabel: null, nextIn: 0 };
let countdownTimer = 0;
let lastCountdownBeep = 4;
let accumulator = 0;
let lastFrameTime = performance.now();

// Input state
const keys = new Set();
const touchState = { left: false, right: false, gas: false, brake: false };
let pendingShiftUp = false;
let pendingShiftDown = false;
let pendingPitToggle = false;

function formatTime(sec) {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

function getSelectedTrack() {
  return TRACKS.find((t) => t.id === selectedTrackId) || TRACKS[0];
}

function refreshMenuUI() {
  const spec = computeCarSpec(profile);
  document.getElementById('ui-level').textContent = profile.level;
  document.getElementById('ui-cash').textContent = `$${profile.cash.toLocaleString()}`;
  document.getElementById('ui-pi').textContent = spec.pi;

  const neededXp = xpForNextLevel(profile.level);
  document.getElementById('ui-xp-label').textContent = `XP ${profile.xp} / ${neededXp}`;
  document.getElementById('ui-xp-bar').style.width = `${Math.min(100, (profile.xp / neededXp) * 100)}%`;

  const spBadge = document.getElementById('ui-sp-badge');
  if (profile.skillPoints > 0) {
    spBadge.textContent = profile.skillPoints;
    spBadge.classList.remove('hidden');
  } else {
    spBadge.classList.add('hidden');
  }

  const trackList = document.getElementById('track-list');
  trackList.innerHTML = '';
  for (const track of TRACKS) {
    const locked = profile.level < track.levelReq;
    const rec = profile.trackRecords[track.id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `track-card${track.id === selectedTrackId ? ' selected' : ''}`;
    btn.disabled = locked;
    btn.innerHTML = `
      <div class="track-name">${track.name}</div>
      <div class="track-meta">
        <span>${locked ? `Unlocks at Level ${track.levelReq}` : `${track.laps} Laps | Purse: $${track.basePurse}`}</span>
        <span>Best Lap: ${rec ? formatTime(rec.bestLap) : '--:--.-'}</span>
      </div>
    `;
    btn.addEventListener('click', () => {
      selectedTrackId = track.id;
      activeSpline = buildTrackSpline(track);
      renderer.buildTrack(activeSpline);
      refreshMenuUI();
    });
    trackList.appendChild(btn);
  }
}

function refreshGarageUI() {
  const spec = computeCarSpec(profile);
  document.getElementById('garage-cash').textContent = `$${profile.cash.toLocaleString()}`;
  document.getElementById('garage-pi').textContent = spec.pi;

  const autoShiftToggle = document.getElementById('auto-shift-toggle');
  autoShiftToggle.checked = Boolean(profile.autoShift);

  const sens = profile.steerSensitivity ?? 0.65;
  document.getElementById('garage-steer-sens').value = sens;
  document.getElementById('garage-steer-val').textContent = Number(sens).toFixed(2);

  document.querySelectorAll('[data-start-comp]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.startComp === startCompound);
  });

  const partsList = document.getElementById('parts-list');
  partsList.innerHTML = '';
  for (const [category, items] of Object.entries(PARTS_CATALOG)) {
    const group = document.createElement('div');
    group.className = 'part-cat-group';
    group.innerHTML = `<div class="part-cat-title">${category}</div>`;

    for (const part of items) {
      const owned = profile.ownedParts.includes(part.id);
      const equipped = profile.equippedParts[category] === part.id;
      const levelOk = profile.level >= part.levelReq;
      const canAfford = profile.cash >= part.cost;

      const row = document.createElement('div');
      row.className = 'part-row';

      let btnLabel = `BUY $${part.cost}`;
      let btnClass = 'part-btn buy';
      let disabled = !levelOk || !canAfford;

      if (equipped) {
        btnLabel = 'EQUIPPED';
        btnClass = 'part-btn equipped';
        disabled = true;
      } else if (owned) {
        btnLabel = 'EQUIP';
        btnClass = 'part-btn';
        disabled = false;
      } else if (!levelOk) {
        btnLabel = `LVL ${part.levelReq}`;
      }

      row.innerHTML = `
        <div class="part-info">
          <strong>${part.name}</strong>
          <span>Tier ${part.tier} | Req Lvl ${part.levelReq}</span>
        </div>
      `;

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = btnClass;
      actionBtn.textContent = btnLabel;
      actionBtn.disabled = disabled;
      actionBtn.addEventListener('click', () => {
        if (owned) {
          equipPart(profile, category, part.id);
        } else {
          buyPart(profile, category, part.id);
        }
        saveProfile(profile);
        refreshGarageUI();
        refreshMenuUI();
      });

      row.appendChild(actionBtn);
      group.appendChild(row);
    }
    partsList.appendChild(group);
  }

  // Aero & Brake Bias tuning
  const aeroBox = document.getElementById('aero-tuning-box');
  const wing = profile.aeroTuning?.wingAngle ?? 0.5;
  const bias = profile.aeroTuning?.brakeBias ?? 0.55;
  aeroBox.innerHTML = `
    <div class="gear-slider-row">
      <span>Wing Angle</span>
      <input id="wing-angle-slider" type="range" min="0" max="1" step="0.05" value="${wing}">
      <span id="wing-angle-val" class="mono">${Math.round(wing * 100)}%</span>
    </div>
    <div class="gear-slider-row">
      <span>Brake Bias</span>
      <input id="brake-bias-slider" type="range" min="0.35" max="0.75" step="0.02" value="${bias}">
      <span id="brake-bias-val" class="mono">${Math.round(bias * 100)}%F</span>
    </div>
  `;
  document.getElementById('wing-angle-slider').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    profile.aeroTuning.wingAngle = v;
    document.getElementById('wing-angle-val').textContent = `${Math.round(v * 100)}%`;
    saveProfile(profile);
    refreshMenuUI();
  });
  document.getElementById('brake-bias-slider').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    profile.aeroTuning.brakeBias = v;
    document.getElementById('brake-bias-val').textContent = `${Math.round(v * 100)}%F`;
    saveProfile(profile);
  });

  // Gear ratio tuning
  const gearBox = document.getElementById('gear-tuning-box');
  gearBox.innerHTML = '';
  if (!spec.tunableGears) {
    gearBox.innerHTML = `<p style="color: var(--muted);">Equip <strong>Close-Ratio 6-Speed</strong> or higher in Transmission to unlock custom gear ratios and final drive tuning.</p>`;
    return;
  }

  const fdRow = document.createElement('div');
  fdRow.className = 'gear-slider-row';
  fdRow.innerHTML = `<span>Final Drive</span><input type="range" min="2.8" max="4.8" step="0.05" value="${profile.gearTuning.finalDrive}"><span class="mono">${profile.gearTuning.finalDrive.toFixed(2)}</span>`;
  const fdInput = fdRow.querySelector('input');
  const fdVal = fdRow.querySelector('span.mono');
  fdInput.addEventListener('input', () => {
    profile.gearTuning.finalDrive = Number(fdInput.value);
    fdVal.textContent = profile.gearTuning.finalDrive.toFixed(2);
    saveProfile(profile);
  });
  gearBox.appendChild(fdRow);

  profile.gearTuning.ratios.forEach((ratio, idx) => {
    const row = document.createElement('div');
    row.className = 'gear-slider-row';
    row.innerHTML = `<span>Gear ${idx + 1}</span><input type="range" min="0.55" max="4.2" step="0.02" value="${ratio}"><span class="mono">${ratio.toFixed(2)}</span>`;
    const input = row.querySelector('input');
    const valEl = row.querySelector('span.mono');
    input.addEventListener('input', () => {
      profile.gearTuning.ratios[idx] = Number(input.value);
      valEl.textContent = profile.gearTuning.ratios[idx].toFixed(2);
      saveProfile(profile);
    });
    gearBox.appendChild(row);
  });

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn secondary';
  resetBtn.textContent = 'RESET RATIOS';
  resetBtn.addEventListener('click', () => {
    profile.gearTuning = { finalDrive: BASE_FINAL_DRIVE, ratios: [...BASE_GEAR_RATIOS] };
    saveProfile(profile);
    refreshGarageUI();
  });
  gearBox.appendChild(resetBtn);
}

function refreshSkillsUI() {
  document.getElementById('skills-sp').textContent = profile.skillPoints;
  const list = document.getElementById('skills-list');
  list.innerHTML = '';

  for (const skill of SKILLS_CATALOG) {
    const rank = profile.skills[skill.id] || 0;
    const card = document.createElement('div');
    card.className = 'skill-card';

    const pips = Array.from({ length: skill.maxRank }, (_, i) => `<span class="pip${i < rank ? ' filled' : ''}"></span>`).join('');
    card.innerHTML = `
      <div>
        <strong>${skill.name} (${rank}/${skill.maxRank})</strong>
        <div class="skill-desc">${skill.desc}</div>
        <div class="skill-pips">${pips}</div>
      </div>
    `;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn primary';
    btn.textContent = rank >= skill.maxRank ? 'MAXED' : 'UPGRADE (-1 SP)';
    btn.disabled = rank >= skill.maxRank || profile.skillPoints < 1;
    btn.addEventListener('click', () => {
      upgradeSkill(profile, skill.id);
      saveProfile(profile);
      refreshSkillsUI();
      refreshMenuUI();
    });

    card.appendChild(btn);
    list.appendChild(card);
  }
}

function startRace() {
  audio.init();
  const track = getSelectedTrack();
  activeSpline = buildTrackSpline(track);
  renderer.buildTrack(activeSpline);

  const playerSpec = computeCarSpec(profile);
  const n = activeSpline.sampleCount;

  cars = [];
  // Spawn 5 AI ahead in staggered grid + player in P6
  AI_PROFILES.forEach((ai, i) => {
    const aiSpec = computeCarSpec({
      ...profile,
      equippedParts: { ...profile.equippedParts },
      skills: {}
    });
    aiSpec.peakTorque *= 0.92 + ai.skill * 0.1;
    const startIdx = (n - 4 - i * 3 + n) % n;
    const lat = i % 2 === 0 ? -2.6 : 2.6;
    const aiCar = createCarState({
      id: ai.id,
      name: ai.name,
      color: ai.color,
      spec: aiSpec,
      compoundId: 'medium',
      spline: activeSpline,
      startIdx,
      lateralOffset: lat,
      isPlayer: false,
      autoShift: true
    });
    aiCar.aiProfile = ai;
    cars.push(aiCar);
  });

  playerCar = createCarState({
    id: 'player',
    name: 'YOU',
    color: '#f43f5e',
    spec: playerSpec,
    compoundId: startCompound,
    spline: activeSpline,
    startIdx: (n - 19 + n) % n,
    lateralOffset: 2.6,
    isPlayer: true,
    autoShift: Boolean(profile.autoShift),
    steerSensitivity: profile.steerSensitivity ?? 0.65
  });
  cars.push(playerCar);

  renderer.syncCars(cars);

  raceTime = 0;
  countdownTimer = 3.2;
  lastCountdownBeep = 4;
  gameState = 'COUNTDOWN';

  if (weatherMode === 'dynamic') {
    weatherSchedule = [
      { at: 0, state: WEATHER_STATES.dry },
      { at: 28, state: WEATHER_STATES.overcast },
      { at: 48, state: WEATHER_STATES.rain },
      { at: 105, state: WEATHER_STATES.heavy_rain },
      { at: 155, state: WEATHER_STATES.overcast },
      { at: 195, state: WEATHER_STATES.dry }
    ];
  } else {
    const fixedState = WEATHER_STATES[weatherMode] || WEATHER_STATES.dry;
    weatherSchedule = [{ at: 0, state: fixedState }];
  }
  const initState = weatherSchedule[0].state;
  weather = {
    stateId: initState.id,
    label: initState.label,
    wetness: initState.targetWetness,
    ambientTemp: initState.ambientTemp,
    rainRate: initState.rainRate,
    nextLabel: null,
    nextIn: 0
  };

  closeDialog(menuDialog);
  closeDialog(resultsDialog);
  closeDialog(pauseDialog);
  hudEl.classList.remove('hidden');
  touchEl.classList.toggle('hidden', !touchEnabled);
  updatePitCompoundButtons();
}

function updatePitCompoundButtons() {
  if (!playerCar) return;
  document.querySelectorAll('#pit-selector .comp-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.compound === playerCar.pitTargetCompound);
  });
}

function getSortedStandings() {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
}

function finishRace() {
  gameState = 'FINISHED';
  audio.update(null, false);

  const standings = getSortedStandings();
  const pos = standings.findIndex((c) => c.isPlayer) + 1;

  let fastestOverall = Infinity;
  let fastestId = null;
  for (const c of cars) {
    if (c.bestLapTime !== null && c.bestLapTime < fastestOverall) {
      fastestOverall = c.bestLapTime;
      fastestId = c.id;
    }
  }

  const rewards = awardRaceRewards(profile, {
    track: getSelectedTrack(),
    position: pos,
    gotFastestLap: fastestId === playerCar.id,
    wallHits: playerCar.wallHits,
    bestLapTime: playerCar.bestLapTime
  });
  saveProfile(profile);

  document.getElementById('results-title').textContent = `FINISH: P${pos} / ${cars.length}`;
  document.getElementById('results-breakdown').innerHTML = `
    <div>Position Purse: <strong>+$${rewards.purse}</strong></div>
    <div>Fastest Lap: <strong>+$${rewards.fastestBonus}</strong></div>
    <div>Clean Driving: <strong>+$${rewards.cleanBonus}</strong></div>
    <div>XP Earned: <strong>+${rewards.xpEarned} XP ${rewards.levelsGained > 0 ? `(LVL +${rewards.levelsGained}!)` : ''}</strong></div>
  `;

  const list = document.getElementById('standings-list');
  list.innerHTML = standings
    .map(
      (c, i) => `
      <div class="standing-row${c.isPlayer ? ' player' : ''}">
        <span>P${i + 1} ${c.name}</span>
        <span class="mono">Best: ${formatTime(c.bestLapTime)}</span>
      </div>
    `
    )
    .join('');

  hudEl.classList.add('hidden');
  openDialog(resultsDialog);
}

function readPlayerInput() {
  const throttle = keys.has('KeyW') || keys.has('ArrowUp') || touchState.gas ? 1 : 0;
  const brake = keys.has('KeyS') || keys.has('ArrowDown') || touchState.brake ? 1 : 0;
  const handbrake = keys.has('Space') ? 1 : 0;
  let steer = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft') || touchState.left) steer += 1;
  if (keys.has('KeyD') || keys.has('ArrowRight') || touchState.right) steer -= 1;

  const input = {
    throttle,
    brake,
    handbrake,
    steer,
    shiftUp: pendingShiftUp,
    shiftDown: pendingShiftDown,
    togglePit: pendingPitToggle
  };
  if (pendingShiftUp || pendingShiftDown) {
    audio.playShift();
  }
  pendingShiftUp = false;
  pendingShiftDown = false;
  pendingPitToggle = false;
  return input;
}

function updateHUD() {
  if (!playerCar) return;
  const standings = getSortedStandings();
  const pos = standings.findIndex((c) => c.isPlayer) + 1;
  const track = getSelectedTrack();

  document.getElementById('hud-pos').textContent = `P${pos} / ${cars.length}`;
  document.getElementById('hud-lap').textContent = `${Math.min(playerCar.lap, track.laps)} / ${track.laps}`;
  document.getElementById('hud-time').textContent = formatTime(raceTime - playerCar.lapStartTime);
  document.getElementById('hud-best').textContent = formatTime(playerCar.bestLapTime);

  const deltaEl = document.getElementById('hud-delta');
  if (playerCar.currentDelta === null) {
    deltaEl.textContent = '--';
    deltaEl.className = 'hud-value mono';
  } else {
    const sign = playerCar.currentDelta >= 0 ? '+' : '';
    deltaEl.textContent = `${sign}${playerCar.currentDelta.toFixed(2)}s`;
    deltaEl.className = `hud-value mono ${playerCar.currentDelta <= 0 ? 'delta-fast' : 'delta-slow'}`;
  }

  document.getElementById('hud-speed').textContent = Math.round(playerCar.speed * 3.6);
  document.getElementById('hud-gear').textContent = playerCar.gear;
  document.getElementById('hud-rpm-text').textContent = `${Math.round(playerCar.rpm)} RPM`;
  document.getElementById('hud-rpm-bar').style.width = `${Math.min(100, (playerCar.rpm / playerCar.spec.redlineRpm) * 100)}%`;

  const comp = TIRE_COMPOUNDS[playerCar.compoundId] || TIRE_COMPOUNDS.medium;
  document.getElementById('hud-compound').textContent = comp.name.slice(0, 5).toUpperCase();

  const wetPct = Math.round(weather.wetness * 100);
  const nextHint = weather.nextLabel && weather.nextIn > 0 && weather.nextIn <= 25 ? ` -> ${weather.nextLabel} ${Math.ceil(weather.nextIn)}s` : '';
  document.getElementById('hud-weather').textContent = `${weather.label} ${wetPct}%${nextHint}`;
  document.getElementById('hud-tire-text').textContent = `${Math.round(playerCar.tireHealth)}% | ${Math.round(playerCar.tireTemp)}°C`;

  const tireBar = document.getElementById('hud-tire-bar');
  tireBar.style.width = `${playerCar.tireHealth}%`;
  tireBar.className = `bar-fill ${playerCar.tireHealth > 50 ? 'ok' : playerCar.tireHealth > 25 ? 'warn' : 'danger'}`;

  document.getElementById('hud-fuel-text').textContent = `${playerCar.fuel.toFixed(1)}L`;
  document.getElementById('hud-fuel-bar').style.width = `${(playerCar.fuel / playerCar.spec.fuelCapacity) * 100}%`;

  const dmgPct = Math.round(playerCar.damage || 0);
  document.getElementById('hud-dmg-text').textContent = `${dmgPct}%`;
  const dmgBar = document.getElementById('hud-dmg-bar');
  dmgBar.style.width = `${dmgPct}%`;
  dmgBar.className = `bar-fill ${dmgPct < 25 ? 'ok' : dmgPct < 55 ? 'warn' : 'danger'}`;

  drawMinimap();

  document.getElementById('hud-draft').classList.toggle('hidden', !playerCar.inSlipstream);

  const pitBadge = document.getElementById('hud-pit-badge');
  const pitSelector = document.getElementById('pit-selector');
  if (playerCar.pitState === 'requested' || playerCar.pitState === 'in_lane' || playerCar.pitState === 'servicing') {
    pitBadge.classList.remove('hidden');
    pitBadge.textContent =
      playerCar.pitState === 'servicing'
        ? `PIT SERVICE ${playerCar.pitTimer.toFixed(1)}S`
        : playerCar.pitState === 'in_lane'
        ? 'PIT LANE (80 KM/H)'
        : `PIT ENTRY IN ${playerCar.distToPit || 0}M (KEEP LEFT)`;
    pitSelector.classList.remove('hidden');
  } else {
    pitBadge.classList.add('hidden');
    pitSelector.classList.add('hidden');
  }
}

function drawMinimap() {
  const mm = document.getElementById('minimap-canvas');
  if (!mm || !activeSpline) return;
  const ctx = mm.getContext('2d');
  const w = mm.width;
  const h = mm.height;
  ctx.clearRect(0, 0, w, h);

  const samples = activeSpline.samples;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < samples.length; i += 4) {
    const s = samples[i];
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
  }
  const pad = 16;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const ox = (w - spanX * scale) * 0.5;
  const oz = (h - spanZ * scale) * 0.5;
  const toX = (x) => ox + (x - minX) * scale;
  const toY = (z) => oz + (z - minZ) * scale;

  // Main track loop
  ctx.beginPath();
  for (let i = 0; i < samples.length; i += 3) {
    const px = toX(samples[i].x);
    const py = toY(samples[i].z);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Outer pit lane highlight
  ctx.beginPath();
  let startedPit = false;
  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i];
    if (s.t >= activeSpline.pitStartT && s.t <= activeSpline.pitEndT) {
      const px = toX(s.x + s.nx * activeSpline.pitSide * (activeSpline.width * 0.5 + 7));
      const py = toY(s.z + s.nz * activeSpline.pitSide * (activeSpline.width * 0.5 + 7));
      if (!startedPit) {
        ctx.moveTo(px, py);
        startedPit = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
  }
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Cars
  for (const car of cars) {
    ctx.beginPath();
    ctx.arc(toX(car.x), toY(car.z), car.isPlayer ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = car.isPlayer ? '#f43f5e' : car.color;
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function updateWeather(dt) {
  let activeStage = weatherSchedule[0].state;
  let nextStage = null;
  for (let i = 0; i < weatherSchedule.length; i++) {
    if (raceTime >= weatherSchedule[i].at) {
      activeStage = weatherSchedule[i].state;
      nextStage = weatherSchedule[i + 1] || null;
    }
  }
  weather.stateId = activeStage.id;
  weather.label = activeStage.label;
  weather.nextLabel = nextStage ? nextStage.state.label : null;
  weather.nextIn = nextStage ? Math.max(0, nextStage.at - raceTime) : 0;

  const wetRate = activeStage.targetWetness > weather.wetness ? 0.032 : 0.018;
  weather.wetness += (activeStage.targetWetness - weather.wetness) * Math.min(1, dt * wetRate * 2.5);
  weather.ambientTemp += (activeStage.ambientTemp - weather.ambientTemp) * Math.min(1, dt * 0.25);
  weather.rainRate += (activeStage.rainRate - weather.rainRate) * Math.min(1, dt * 0.5);
}

function loop(now) {
  requestAnimationFrame(loop);
  const frameDt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  const banner = document.getElementById('race-banner');

  if (gameState === 'COUNTDOWN') {
    countdownTimer -= frameDt;
    const sec = Math.ceil(countdownTimer);
    if (sec < lastCountdownBeep && sec >= 1) {
      lastCountdownBeep = sec;
      audio.playBeep(false);
    }
    banner.classList.remove('hidden');
    banner.textContent = sec > 0 ? String(sec) : 'GO!';
    if (countdownTimer <= 0) {
      audio.playBeep(true);
      gameState = 'RACING';
      setTimeout(() => banner.classList.add('hidden'), 550);
    }
    renderer.render(cars, playerCar, frameDt, weather);
    updateHUD();
    return;
  }

  if (gameState === 'RACING') {
    accumulator += frameDt;
    while (accumulator >= FIXED_DT) {
      raceTime += FIXED_DT;
      updateWeather(FIXED_DT);
      for (const car of cars) {
        if (car.finished) continue;
        const input = car.isPlayer
          ? readPlayerInput()
          : computeAiInput(car, car.aiProfile, activeSpline, cars, weather);
        stepCarPhysics(car, input, activeSpline, cars, FIXED_DT, raceTime, weather);
      }
      resolveCarCollisions(cars);
      accumulator -= FIXED_DT;
    }

    audio.update(playerCar, true);
    updateHUD();
    renderer.render(cars, playerCar, frameDt, weather);

    if (playerCar.finished) {
      finishRace();
    }
    return;
  }

  renderer.render(cars, playerCar, frameDt);
}

function pauseRace() {
  if (gameState !== 'RACING' && gameState !== 'COUNTDOWN') return;
  window._prePauseState = gameState;
  gameState = 'PAUSED';
  keys.clear();
  audio.update(null, false);
  const sens = profile.steerSensitivity ?? 0.65;
  document.getElementById('pause-steer-sens').value = sens;
  document.getElementById('pause-steer-val').textContent = Number(sens).toFixed(2);
  openDialog(pauseDialog);
}

function resumeRace() {
  if (gameState !== 'PAUSED') return;
  closeDialog(pauseDialog);
  lastFrameTime = performance.now();
  gameState = window._prePauseState || 'RACING';
}

// Keyboard listeners
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space' && (gameState === 'RACING' || gameState === 'COUNTDOWN')) {
    e.preventDefault();
  }
  if (e.code === 'Escape' && (gameState === 'RACING' || gameState === 'COUNTDOWN')) {
    e.preventDefault();
    pauseRace();
    return;
  }
  if (gameState !== 'RACING') return;

  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
    pendingShiftUp = true;
  } else if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyQ') {
    pendingShiftDown = true;
  } else if (e.code === 'KeyP') {
    pendingPitToggle = true;
  } else if (e.code === 'KeyC') {
    renderer.toggleCamera();
  } else if (e.code === 'KeyM') {
    audio.setMuted(!audio.muted);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Touch button bindings
function bindHold(el, prop) {
  const on = (e) => {
    e.preventDefault();
    touchState[prop] = true;
  };
  const off = (e) => {
    e.preventDefault();
    touchState[prop] = false;
  };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
}

bindHold(document.getElementById('t-left'), 'left');
bindHold(document.getElementById('t-right'), 'right');
bindHold(document.getElementById('t-throttle'), 'gas');
bindHold(document.getElementById('t-brake'), 'brake');

document.getElementById('t-shift-up').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  pendingShiftUp = true;
});
document.getElementById('t-shift-down').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  pendingShiftDown = true;
});

// HUD & Dialog Button Wiring
document.getElementById('btn-pit').addEventListener('click', () => {
  pendingPitToggle = true;
});
document.getElementById('btn-cam').addEventListener('click', () => {
  renderer.toggleCamera();
});
document.getElementById('btn-touch-toggle').addEventListener('click', () => {
  touchEnabled = !touchEnabled;
  touchEl.classList.toggle('hidden', !touchEnabled);
});
document.getElementById('btn-mute').addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  document.getElementById('btn-mute').textContent = audio.muted ? 'MUTED' : 'AUDIO';
});
document.getElementById('btn-pause').addEventListener('click', pauseRace);

document.getElementById('resume-race-btn').addEventListener('click', resumeRace);
document.getElementById('restart-race-btn').addEventListener('click', startRace);
document.getElementById('quit-to-menu-btn').addEventListener('click', () => {
  closeDialog(pauseDialog);
  gameState = 'MENU';
  audio.update(null, false);
  hudEl.classList.add('hidden');
  document.getElementById('race-banner').classList.add('hidden');
  refreshMenuUI();
  openDialog(menuDialog);
});

pauseDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  resumeRace();
});

menuDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
});

document.querySelectorAll('#pit-selector .comp-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!playerCar) return;
    playerCar.pitTargetCompound = btn.dataset.compound;
    updatePitCompoundButtons();
  });
});

document.querySelectorAll('[data-start-comp]').forEach((btn) => {
  btn.addEventListener('click', () => {
    startCompound = btn.dataset.startComp;
    refreshGarageUI();
  });
});

document.querySelectorAll('[data-weather-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    weatherMode = btn.dataset.weatherMode;
    document.querySelectorAll('[data-weather-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.weatherMode === weatherMode);
    });
  });
});

document.getElementById('auto-shift-toggle').addEventListener('change', (e) => {
  profile.autoShift = e.target.checked;
  saveProfile(profile);
});

function setSteerSensitivity(val) {
  const clamped = Math.max(0.3, Math.min(1.5, Number(val) || 0.65));
  profile.steerSensitivity = clamped;
  saveProfile(profile);
  if (playerCar) playerCar.steerSensitivity = clamped;
  document.getElementById('garage-steer-sens').value = clamped;
  document.getElementById('garage-steer-val').textContent = clamped.toFixed(2);
  document.getElementById('pause-steer-sens').value = clamped;
  document.getElementById('pause-steer-val').textContent = clamped.toFixed(2);
}

document.getElementById('garage-steer-sens').addEventListener('input', (e) => setSteerSensitivity(e.target.value));
document.getElementById('pause-steer-sens').addEventListener('input', (e) => setSteerSensitivity(e.target.value));

document.getElementById('start-race-btn').addEventListener('click', startRace);
document.getElementById('open-garage-btn').addEventListener('click', () => {
  closeDialog(menuDialog);
  refreshGarageUI();
  openDialog(garageDialog);
});
document.getElementById('close-garage-btn').addEventListener('click', () => {
  closeDialog(garageDialog);
  refreshMenuUI();
  openDialog(menuDialog);
});
document.getElementById('open-skills-btn').addEventListener('click', () => {
  closeDialog(menuDialog);
  refreshSkillsUI();
  openDialog(skillsDialog);
});
document.getElementById('close-skills-btn').addEventListener('click', () => {
  closeDialog(skillsDialog);
  refreshMenuUI();
  openDialog(menuDialog);
});
document.getElementById('results-menu-btn').addEventListener('click', () => {
  closeDialog(resultsDialog);
  refreshMenuUI();
  openDialog(menuDialog);
});
document.getElementById('results-garage-btn').addEventListener('click', () => {
  closeDialog(resultsDialog);
  refreshGarageUI();
  openDialog(garageDialog);
});

const ONBOARDING_STEPS = [
  {
    title: 'CONTROLS & DRIVING',
    html: `
      <p>Drive against 5 AI rivals with real torque curves, tire grip, and car-to-car contact.</p>
      <div class="onboarding-grid">
        <div class="onboarding-card">
          <div class="onboarding-card-title">THROTTLE &amp; STEER</div>
          <div><strong>W / ↑</strong> Gas &nbsp;|&nbsp; <strong>S / ↓</strong> Brake</div>
          <div><strong>A / D</strong> or <strong>← / →</strong> Steer</div>
          <div><strong>Space</strong> Handbrake / Drift</div>
        </div>
        <div class="onboarding-card">
          <div class="onboarding-card-title">GEARBOX &amp; VIEWS</div>
          <div><strong>Shift / E</strong> Upshift &nbsp;|&nbsp; <strong>Ctrl / Q</strong> Downshift</div>
          <div><strong>C</strong> Chase / Hood Cam &nbsp;|&nbsp; <strong>Esc</strong> Pause</div>
          <div>Toggle <strong>Auto-Clutch</strong> or <strong>Steering Sensitivity</strong> in Garage or Pause.</div>
        </div>
      </div>
    `
  },
  {
    title: 'TIRE STRATEGY & WEATHER',
    html: `
      <p>Track conditions shift from <strong>SUNNY</strong> to <strong>OVERCAST</strong>, <strong>RAIN</strong>, and <strong>STORM</strong>. Match your compound to track wetness:</p>
      <div class="onboarding-grid">
        <div class="onboarding-card">
          <div class="onboarding-card-title">DRY SLICKS (SOFT / MED / HARD)</div>
          <div>Fastest on dry asphalt (70-105°C optimal window). Lose up to 58% grip in heavy rain.</div>
        </div>
        <div class="onboarding-card">
          <div class="onboarding-card-title">WET TIRES (INTER / WET)</div>
          <div><strong>INTER</strong> handles damp &amp; rain. <strong>WET</strong> handles storms. Both wear fast on dry track.</div>
        </div>
      </div>
    `
  },
  {
    title: 'OUTER F1 PIT LANE & DAMAGE',
    html: `
      <p>Hard wall impacts or heavy shunts add mechanical <strong>DMG</strong>, cutting engine power and grip.</p>
      <div class="onboarding-grid">
        <div class="onboarding-card">
          <div class="onboarding-card-title">HOW TO PIT</div>
          <div>Press <strong>P</strong> anytime to see distance to Pit Entry and pick your next tire compound.</div>
        </div>
        <div class="onboarding-card">
          <div class="onboarding-card-title">PIT ENTRY (OUTER LEFT)</div>
          <div>On the main straight, steer left through the green pit arch outside the red pit wall to refuel, change tires, and repair damage.</div>
        </div>
      </div>
    `
  },
  {
    title: 'UPGRADES, TUNING & SKILLS',
    html: `
      <p>Earn <strong>Cash</strong> and <strong>XP</strong> from race finishes, fastest laps, and clean driving.</p>
      <div class="onboarding-grid">
        <div class="onboarding-card">
          <div class="onboarding-card-title">GARAGE &amp; TUNING</div>
          <div>Buy level-gated Engine, Transmission, Tire, Aero, and Fuel upgrades. Tune <strong>Wing Angle</strong>, <strong>Brake Bias</strong>, and <strong>Gear Ratios</strong>.</div>
        </div>
        <div class="onboarding-card">
          <div class="onboarding-card-title">DRIVER SKILLS</div>
          <div>Each level up grants <strong>1 Skill Point</strong> for Tire Whisperer, Fuel Saver, Quick Shift, Trail-Braking, and Slipstream Mastery.</div>
        </div>
      </div>
    `
  }
];

let onboardingIdx = 0;

function renderOnboardingStep() {
  const step = ONBOARDING_STEPS[onboardingIdx];
  document.getElementById('onboarding-step-label').textContent = `DRIVER BRIEFING ${onboardingIdx + 1} / ${ONBOARDING_STEPS.length}`;
  document.getElementById('onboarding-title').textContent = step.title;
  document.getElementById('onboarding-body').innerHTML = step.html;

  const dots = document.getElementById('onboarding-dots');
  dots.innerHTML = ONBOARDING_STEPS.map((_, i) => `<span class="onboarding-dot${i === onboardingIdx ? ' active' : ''}"></span>`).join('');

  document.getElementById('onboarding-prev-btn').disabled = onboardingIdx === 0;
  document.getElementById('onboarding-next-btn').textContent =
    onboardingIdx === ONBOARDING_STEPS.length - 1 ? "LET'S RACE" : 'NEXT';
}

function openOnboarding() {
  onboardingIdx = 0;
  renderOnboardingStep();
  closeDialog(menuDialog);
  openDialog(onboardingDialog);
}

function finishOnboarding() {
  profile.hasSeenOnboarding = true;
  saveProfile(profile);
  closeDialog(onboardingDialog);
  refreshMenuUI();
  openDialog(menuDialog);
}

document.getElementById('open-help-btn').addEventListener('click', openOnboarding);
document.getElementById('onboarding-skip-btn').addEventListener('click', finishOnboarding);
document.getElementById('onboarding-prev-btn').addEventListener('click', () => {
  if (onboardingIdx > 0) {
    onboardingIdx -= 1;
    renderOnboardingStep();
  }
});
document.getElementById('onboarding-next-btn').addEventListener('click', () => {
  if (onboardingIdx < ONBOARDING_STEPS.length - 1) {
    onboardingIdx += 1;
    renderOnboardingStep();
  } else {
    finishOnboarding();
  }
});
onboardingDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  finishOnboarding();
});

// Boot
renderer.buildTrack(activeSpline);
refreshMenuUI();
if (!profile.hasSeenOnboarding) {
  openOnboarding();
} else {
  openDialog(menuDialog);
}
requestAnimationFrame(loop);
