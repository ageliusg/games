import {
  AI_DIFFICULTIES,
  AI_PROFILES,
  BASE_FINAL_DRIVE,
  BASE_GEAR_RATIOS,
  PARTS_CATALOG,
  POWER_MAPS,
  RACE_MODES,
  SKILLS_CATALOG,
  TRACKS,
  WEATHER_MODES,
  buildTrackSpline
} from './data.js';
import {
  computeBikeSpec,
  createBikeState,
  resolveBikeCollisions,
  stepBikePhysics
} from './physics.js';
import { computeAiInput } from './ai.js';
import { MotoRenderer } from './renderer.js';
import { MotoAudio } from './audio.js';
import {
  awardRaceRewards,
  buyPart,
  equipPart,
  loadProfile,
  saveProfile,
  upgradeSkill,
  xpForNextLevel
} from './progression.js';

const canvas = document.getElementById('race-canvas');
const minimap = document.getElementById('minimap-canvas');
const minimapCtx = minimap.getContext('2d');

const renderer = new MotoRenderer(canvas);
const audio = new MotoAudio();

const profile = loadProfile();
let selectedTrackId = TRACKS[0].id;
let activeSpline = buildTrackSpline(TRACKS[0]);
let bikes = [];
let player = null;
let raceState = 'menu'; // menu | countdown | racing | paused | finished
let countdownTimer = 0;
let raceTime = 0;
let totalLaps = 5;
let currentWeather = 'dry';
let weatherSchedule = ['dry', 'damp', 'wet'];
let weatherAlertTimer = 0;
let weatherAlertText = '';
let lastFrameTime = performance.now();

const keys = new Set();
const touchState = { left: false, right: false, throttle: false, brake: false, tuck: false };
let pendingShiftUp = false;
let pendingShiftDown = false;
let pendingTogglePit = false;

// DOM refs
const hud = document.getElementById('hud');
const raceBanner = document.getElementById('race-banner');
const touchControls = document.getElementById('touch-controls');

const menuDialog = document.getElementById('menu-dialog');
const garageDialog = document.getElementById('garage-dialog');
const skillsDialog = document.getElementById('skills-dialog');
const resultsDialog = document.getElementById('results-dialog');
const pauseDialog = document.getElementById('pause-dialog');
const guideDialog = document.getElementById('guide-dialog');

const GUIDE_STEPS = [
  {
    title: 'CONTROLS & RIDING',
    html: `
      <p><strong>Desktop Keyboard:</strong></p>
      <ul class="guide-list">
        <li><strong>W / Up:</strong> Throttle &nbsp;|&nbsp; <strong>S / Down / Space:</strong> Brake (hold while stopped to reverse)</li>
        <li><strong>A / D or Left / Right:</strong> Lean bike into corners</li>
        <li><strong>E / Q</strong> (or Shift / Ctrl): Manual gear shift &nbsp;|&nbsp; <strong>C:</strong> Chase / Helmet Cam</li>
        <li><strong>1 / 2 / 3:</strong> Power Map (Quali / Race / Eco) &nbsp;|&nbsp; <strong>Esc:</strong> Pause / Resume</li>
      </ul>
      <p style="color:#94a3b8;font-size:0.8rem;">Mobile touch pads appear automatically on touch screens, or toggle anytime via the HUD TOUCH button.</p>
    `
  },
  {
    title: 'RIDING ASSIST VS. PRO SIM',
    html: `
      <ul class="guide-list">
        <li><strong>Riding Assist ON (Recommended):</strong> Automatically tucks on straights, caps lean angle to match speed, and softens corner entry so you can push cleanly on keyboard or touch.</li>
        <li><strong>Pro Sim OFF:</strong> Full 64-degree lean freedom and manual Tuck (<strong>T</strong>). Over-braking while leaned triggers a front lowside, and full throttle at deep lean with low TC (1-2) causes a highside.</li>
      </ul>
      <p style="color:#94a3b8;font-size:0.8rem;">You can toggle Riding Assist anytime in the Main Menu, Paddock Garage, or Pause menu.</p>
    `
  },
  {
    title: 'WEATHER & TIRE STRATEGY',
    html: `
      <ul class="guide-list">
        <li><strong>Dry Slicks (Soft / Med / Hard):</strong> Soft gives peak grip with faster wear; Hard lasts longest for Grand Prix distance.</li>
        <li><strong>Wet Tires:</strong> Essential when the track is <strong>WET RAIN</strong>. Slicks lose grip severely in rain, while Wet tires overheat and wear 2.3x faster on dry asphalt.</li>
        <li><strong>Dynamic Weather:</strong> Races can shift mid-race (dry to storm or wet to drying). Watch the HUD <strong>TRACK</strong> indicator and banners.</li>
      </ul>
    `
  },
  {
    title: 'PIT STOPS, UPGRADES & PENALTIES',
    html: `
      <ul class="guide-list">
        <li><strong>Pit Lane (Left Side):</strong> Press <strong>P</strong> (or steer into the pit entry mouth before the final straight) to pick your next tire compound, respect the 60 km/h limiter, and service at the yellow pit box.</li>
        <li><strong>Track Limits:</strong> Leaving the track 3 times triggers a <strong>+2.5s Long Lap penalty</strong>.</li>
        <li><strong>Paddock Garage & Skills:</strong> Spend race cash on Engine, Seamless Gearbox, Chassis, Ride-Height Aero, and Carbon Brakes, plus TC/AW/EB electronics.</li>
      </ul>
    `
  }
];
let guideStepIdx = 0;

function renderGuideStep() {
  const step = GUIDE_STEPS[guideStepIdx];
  document.getElementById('guide-step-pill').textContent = `${guideStepIdx + 1} / ${GUIDE_STEPS.length}`;
  document.getElementById('guide-title').textContent = step.title;
  document.getElementById('guide-body').innerHTML = step.html;

  const dots = document.getElementById('guide-dots');
  dots.innerHTML = '';
  GUIDE_STEPS.forEach((_, idx) => {
    const dot = document.createElement('span');
    dot.className = `guide-dot${idx === guideStepIdx ? ' active' : ''}`;
    dots.appendChild(dot);
  });

  document.getElementById('guide-prev-btn').disabled = guideStepIdx === 0;
  document.getElementById('guide-next-btn').textContent =
    guideStepIdx === GUIDE_STEPS.length - 1 ? "LET'S RACE" : 'NEXT';
}

function openGuide(step = 0) {
  guideStepIdx = step;
  renderGuideStep();
  if (menuDialog.open) menuDialog.close();
  if (!guideDialog.open) guideDialog.showModal();
}

function closeGuideToMenu() {
  profile.hasSeenGuide = true;
  saveProfile(profile);
  if (guideDialog.open) guideDialog.close();
  updateMenuUI();
  if (!menuDialog.open) menuDialog.showModal();
}

function formatTime(sec) {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const t = Math.floor((sec * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`;
}

function getRaceOrder() {
  return [...bikes].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    const progA = a.lap + a.progressT;
    const progB = b.lap + b.progressT;
    return progB - progA;
  });
}

function updateMenuUI() {
  const spec = computeBikeSpec(profile);
  document.getElementById('ui-level').textContent = profile.level;
  document.getElementById('ui-cash').textContent = `$${profile.cash.toLocaleString()}`;
  document.getElementById('ui-pi').textContent = spec.pi;

  const needXp = xpForNextLevel(profile.level);
  document.getElementById('ui-xp-label').textContent = `XP ${profile.xp} / ${needXp}`;
  document.getElementById('ui-xp-bar').style.width = `${Math.min(100, (profile.xp / needXp) * 100)}%`;

  const spBadge = document.getElementById('ui-sp-badge');
  spBadge.textContent = profile.skillPoints;
  spBadge.classList.toggle('hidden', profile.skillPoints <= 0);

  document.getElementById('menu-assist-toggle').checked = profile.assistMode !== false;

  document.querySelectorAll('[data-race-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.raceMode === profile.raceMode);
  });
  document.querySelectorAll('[data-ai-difficulty]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.aiDifficulty === (profile.aiDifficulty || 'pro'));
  });
  document.querySelectorAll('[data-weather-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.weatherMode === (profile.weatherMode || 'dry'));
  });

  const trackList = document.getElementById('track-list');
  trackList.innerHTML = '';
  const mode = RACE_MODES[profile.raceMode] || RACE_MODES.sprint;
  const diff = AI_DIFFICULTIES[profile.aiDifficulty] || AI_DIFFICULTIES.pro;

  for (const t of TRACKS) {
    const locked = profile.level < t.levelReq;
    const laps = Math.max(3, Math.round(t.laps * mode.lapMult));
    const best = profile.trackRecords[t.id];

    const card = document.createElement('button');
    card.type = 'button';
    card.className = `track-card${t.id === selectedTrackId ? ' selected' : ''}${locked ? ' locked' : ''}`;
    card.disabled = locked;
    card.innerHTML = `
      <strong>${t.name}</strong>
      <span class="mono" style="font-size:0.78rem;color:#94a3b8">
        ${locked ? `Requires Level ${t.levelReq}` : `${laps} Laps | Purse $${Math.round(t.basePurse * mode.rewardMult * diff.rewardMult)}`}
      </span>
      <span class="mono" style="font-size:0.74rem;color:#38bdf8">
        Best Lap: ${formatTime(best)}
      </span>
    `;
    card.addEventListener('click', () => {
      selectedTrackId = t.id;
      updateMenuUI();
    });
    trackList.appendChild(card);
  }
}

function updateGarageUI() {
  const spec = computeBikeSpec(profile);
  document.getElementById('garage-cash').textContent = `$${profile.cash.toLocaleString()}`;
  document.getElementById('garage-pi').textContent = spec.pi;

  document.getElementById('garage-assist-toggle').checked = profile.assistMode !== false;
  document.getElementById('auto-shift-toggle').checked = profile.autoShift !== false;
  document.getElementById('garage-steer-sens').value = profile.steerSensitivity;
  document.getElementById('garage-steer-val').textContent = Number(profile.steerSensitivity).toFixed(2);

  document.querySelectorAll('[data-start-comp]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.startComp === profile.startCompound);
  });

  const partsList = document.getElementById('parts-list');
  partsList.innerHTML = '';
  const categories = [
    ['engine', 'ENGINE (1000cc V4)'],
    ['transmission', 'SEAMLESS GEARBOX'],
    ['chassis', 'CHASSIS & SUSPENSION'],
    ['aero', 'AERO & RIDE-HEIGHT'],
    ['brakes', 'CARBON BRAKES & TIRES']
  ];

  for (const [cat, label] of categories) {
    const box = document.createElement('div');
    box.className = 'part-cat';
    box.innerHTML = `<div class="part-cat-title">${label}</div>`;

    for (const part of PARTS_CATALOG[cat]) {
      const owned = profile.ownedParts.includes(part.id);
      const equipped = profile.equippedParts[cat] === part.id;
      const locked = profile.level < part.levelReq;

      const row = document.createElement('div');
      row.className = 'part-row';
      row.innerHTML = `<span>${part.name} <small style="color:#94a3b8">(Lvl ${part.levelReq})</small></span>`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-btn${equipped ? ' equipped' : ''}`;
      if (equipped) {
        btn.textContent = 'EQUIPPED';
        btn.disabled = true;
      } else if (owned) {
        btn.textContent = 'EQUIP';
        btn.addEventListener('click', () => {
          equipPart(profile, cat, part.id);
          saveProfile(profile);
          updateGarageUI();
          updateMenuUI();
        });
      } else if (locked) {
        btn.textContent = `LVL ${part.levelReq}`;
        btn.disabled = true;
      } else {
        btn.textContent = `BUY $${part.cost}`;
        btn.disabled = profile.cash < part.cost;
        btn.addEventListener('click', () => {
          const res = buyPart(profile, cat, part.id);
          if (res.ok) {
            saveProfile(profile);
            updateGarageUI();
            updateMenuUI();
          }
        });
      }
      row.appendChild(btn);
      box.appendChild(row);
    }
    partsList.appendChild(box);
  }

  // Electronics box
  const elecBox = document.getElementById('electronics-tuning-box');
  const e = profile.electronics;
  elecBox.innerHTML = `
    <div class="gear-row">
      <span>Traction Control (TC)</span>
      <input id="tc-slider" type="range" min="1" max="5" step="1" value="${e.tcLevel}">
      <strong class="mono">${e.tcLevel}/5</strong>
    </div>
    <div class="gear-row">
      <span>Anti-Wheelie (AW)</span>
      <input id="aw-slider" type="range" min="1" max="3" step="1" value="${e.awLevel}">
      <strong class="mono">${e.awLevel}/3</strong>
    </div>
    <div class="gear-row">
      <span>Engine Braking (EB)</span>
      <input id="eb-slider" type="range" min="1" max="3" step="1" value="${e.ebLevel}">
      <strong class="mono">${e.ebLevel}/3</strong>
    </div>
  `;
  elecBox.querySelector('#tc-slider').addEventListener('input', (ev) => {
    profile.electronics.tcLevel = Number(ev.target.value);
    saveProfile(profile);
    updateGarageUI();
  });
  elecBox.querySelector('#aw-slider').addEventListener('input', (ev) => {
    profile.electronics.awLevel = Number(ev.target.value);
    saveProfile(profile);
    updateGarageUI();
  });
  elecBox.querySelector('#eb-slider').addEventListener('input', (ev) => {
    profile.electronics.ebLevel = Number(ev.target.value);
    saveProfile(profile);
    updateGarageUI();
  });

  // Gearbox ratios box
  const gearBox = document.getElementById('gear-tuning-box');
  if (!spec.tunableGears) {
    gearBox.innerHTML = `<p style="font-size:0.78rem;color:#94a3b8">Upgrade to Cassette Close-Ratio Gearbox to unlock custom ratios.</p>`;
  } else {
    gearBox.innerHTML = '';
    const fdRow = document.createElement('div');
    fdRow.className = 'gear-row';
    fdRow.innerHTML = `
      <span>Final Drive</span>
      <input type="range" min="2.20" max="3.20" step="0.02" value="${profile.gearTuning.finalDrive}">
      <strong class="mono">${profile.gearTuning.finalDrive.toFixed(2)}</strong>
    `;
    fdRow.querySelector('input').addEventListener('input', (ev) => {
      profile.gearTuning.finalDrive = Number(ev.target.value);
      saveProfile(profile);
      fdRow.querySelector('strong').textContent = profile.gearTuning.finalDrive.toFixed(2);
    });
    gearBox.appendChild(fdRow);

    profile.gearTuning.ratios.forEach((ratio, idx) => {
      const row = document.createElement('div');
      row.className = 'gear-row';
      row.innerHTML = `
        <span>Gear ${idx + 1}</span>
        <input type="range" min="0.85" max="3.10" step="0.02" value="${ratio}">
        <strong class="mono">${ratio.toFixed(2)}</strong>
      `;
      row.querySelector('input').addEventListener('input', (ev) => {
        profile.gearTuning.ratios[idx] = Number(ev.target.value);
        saveProfile(profile);
        row.querySelector('strong').textContent = Number(ev.target.value).toFixed(2);
      });
      gearBox.appendChild(row);
    });

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'mini-btn';
    resetBtn.textContent = 'RESET RATIOS';
    resetBtn.addEventListener('click', () => {
      profile.gearTuning.finalDrive = BASE_FINAL_DRIVE;
      profile.gearTuning.ratios = [...BASE_GEAR_RATIOS];
      saveProfile(profile);
      updateGarageUI();
    });
    gearBox.appendChild(resetBtn);
  }
}

function updateSkillsUI() {
  document.getElementById('skills-sp').textContent = profile.skillPoints;
  const list = document.getElementById('skills-list');
  list.innerHTML = '';

  for (const skill of SKILLS_CATALOG) {
    const rank = profile.skills[skill.id] || 0;
    const card = document.createElement('div');
    card.className = 'skill-card';
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
        <strong>${skill.name}</strong>
        <span class="mono" style="color:#38bdf8">${rank} / ${skill.maxRank}</span>
      </div>
      <p style="font-size:0.78rem;color:#94a3b8;margin-bottom:8px;">${skill.desc}</p>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mini-btn';
    btn.textContent = rank >= skill.maxRank ? 'MAXED' : 'UPGRADE (1 SP)';
    btn.disabled = rank >= skill.maxRank || profile.skillPoints < 1;
    btn.addEventListener('click', () => {
      const res = upgradeSkill(profile, skill.id);
      if (res.ok) {
        saveProfile(profile);
        updateSkillsUI();
        updateMenuUI();
      }
    });
    card.appendChild(btn);
    list.appendChild(card);
  }
}

function startRace() {
  audio.init();
  const track = TRACKS.find((t) => t.id === selectedTrackId) || TRACKS[0];
  const mode = RACE_MODES[profile.raceMode] || RACE_MODES.sprint;
  totalLaps = Math.max(3, Math.round(track.laps * mode.lapMult));

  activeSpline = buildTrackSpline(track);
  renderer.loadTrack(activeSpline);

  const dynamicPatterns = [
    ['dry', 'damp', 'wet'],
    ['wet', 'damp', 'dry'],
    ['dry', 'damp', 'dry'],
    ['damp', 'wet', 'damp']
  ];
  weatherSchedule = dynamicPatterns[Math.floor(Math.random() * dynamicPatterns.length)];
  currentWeather = profile.weatherMode === 'wet'
    ? 'wet'
    : profile.weatherMode === 'dynamic'
      ? weatherSchedule[0]
      : 'dry';
  weatherAlertTimer = 0;
  weatherAlertText = '';
  renderer.setWeather(currentWeather);

  const playerSpec = computeBikeSpec(profile);
  const diff = AI_DIFFICULTIES[profile.aiDifficulty] || AI_DIFFICULTIES.pro;
  const startGridBase = Math.floor(activeSpline.sampleCount * 0.96);

  bikes = [];
  for (let i = 0; i < AI_PROFILES.length; i++) {
    const ai = AI_PROFILES[i];
    const aiSpec = {
      ...playerSpec,
      peakTorque: playerSpec.peakTorque * (0.94 + ai.skill * 0.08) * diff.paceMult,
      baseGrip: playerSpec.baseGrip * (0.94 + ai.skill * 0.08) * Math.sqrt(diff.cornerMult),
      assistMode: true
    };
    const gridIdx = (startGridBase - i * 3 + activeSpline.sampleCount) % activeSpline.sampleCount;
    const lat = i % 2 === 0 ? -3.2 : 3.2;
    bikes.push(createBikeState({
      id: ai.id,
      name: ai.name,
      color: ai.color,
      spec: aiSpec,
      compoundId: currentWeather === 'wet' ? 'wet' : 'medium',
      spline: activeSpline,
      startIdx: gridIdx,
      lateralOffset: lat,
      isPlayer: false,
      autoShift: true
    }));
  }

  const playerGridIdx = (startGridBase - AI_PROFILES.length * 3 + activeSpline.sampleCount) % activeSpline.sampleCount;
  player = createBikeState({
    id: 'player',
    name: 'YOU (GP26)',
    color: '#ef4444',
    spec: playerSpec,
    compoundId: profile.startCompound || 'medium',
    spline: activeSpline,
    startIdx: playerGridIdx,
    lateralOffset: -3.2,
    isPlayer: true,
    autoShift: profile.autoShift !== false
  });
  bikes.push(player);

  raceTime = 0;
  countdownTimer = 3.2;
  raceState = 'countdown';

  menuDialog.close();
  garageDialog.close();
  resultsDialog.close();
  pauseDialog.close();
  hud.classList.remove('hidden');

  if (window.matchMedia('(pointer: coarse)').matches) {
    touchControls.classList.remove('hidden');
  }
  updateMapButton();
}

function updateMapButton() {
  if (!player) return;
  const map = POWER_MAPS[player.powerMap] || POWER_MAPS.race;
  const btn = document.getElementById('btn-map');
  btn.textContent = map.name.replace('MAP ', 'M');
  btn.style.borderColor = map.color;
}

function cyclePowerMap(forceId = null) {
  if (!player) return;
  const order = ['quali', 'race', 'eco'];
  if (forceId && order.includes(forceId)) {
    player.powerMap = forceId;
  } else {
    const idx = order.indexOf(player.powerMap);
    player.powerMap = order[(idx + 1) % order.length];
  }
  profile.electronics.powerMap = player.powerMap;
  saveProfile(profile);
  updateMapButton();
}

function finishRace() {
  raceState = 'finished';
  audio.update(player, false);

  const track = TRACKS.find((t) => t.id === selectedTrackId) || TRACKS[0];
  const order = getRaceOrder();
  const pos = order.findIndex((b) => b.id === 'player') + 1;

  let fastestOverall = Infinity;
  let fastestId = null;
  for (const b of bikes) {
    if (b.bestLapTime && b.bestLapTime < fastestOverall) {
      fastestOverall = b.bestLapTime;
      fastestId = b.id;
    }
  }
  const gotFastest = fastestId === 'player';

  const reward = awardRaceRewards(profile, {
    track,
    raceMode: profile.raceMode,
    aiDifficulty: profile.aiDifficulty || 'pro',
    position: pos,
    gotFastestLap: gotFastest,
    penaltyTime: player.penaltyTime,
    bestLapTime: player.bestLapTime
  });
  saveProfile(profile);

  document.getElementById('results-title').textContent = `FINISH: P${pos} / ${bikes.length}`;
  document.getElementById('results-breakdown').innerHTML = `
    <div><strong>Race Purse:</strong> $${reward.baseCash.toLocaleString()}</div>
    <div><strong>Fastest Lap Bonus:</strong> $${reward.fastestBonus.toLocaleString()}</div>
    <div><strong>Clean Riding Bonus:</strong> $${reward.cleanBonus.toLocaleString()} ${player.penaltyTime > 0 ? `(-${player.penaltyTime.toFixed(1)}s Long Lap Penalty)` : ''}</div>
    <div><strong>Total Earned:</strong> <span style="color:#22c55e">$${reward.totalCash.toLocaleString()}</span> &amp; <span style="color:#38bdf8">+${reward.totalXp} XP</span></div>
    ${reward.levelsGained > 0 ? `<div style="color:#eab308"><strong>LEVEL UP!</strong> +${reward.levelsGained} Skill Point(s)</div>` : ''}
  `;

  const standings = document.getElementById('standings-list');
  standings.innerHTML = '';
  order.forEach((b, idx) => {
    const row = document.createElement('div');
    row.className = `standing-row${b.id === 'player' ? ' player' : ''}`;
    row.innerHTML = `
      <span>P${idx + 1} ${b.name}</span>
      <span class="mono">Best: ${formatTime(b.bestLapTime)} ${b.penaltyTime > 0 ? `(+${b.penaltyTime.toFixed(1)}s)` : ''}</span>
    `;
    standings.appendChild(row);
  });

  hud.classList.add('hidden');
  resultsDialog.showModal();
}

function drawMinimap() {
  const ctx = minimapCtx;
  const w = minimap.width;
  const h = minimap.height;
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

  const pad = 14;
  const scale = Math.min((w - pad * 2) / (maxX - minX || 1), (h - pad * 2) / (maxZ - minZ || 1));
  const mapX = (x) => pad + (x - minX) * scale;
  const mapY = (z) => pad + (z - minZ) * scale;

  ctx.strokeStyle = 'rgba(148,163,184,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < samples.length; i += 3) {
    const sx = mapX(samples[i].x);
    const sy = mapY(samples[i].z);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.stroke();

  for (const b of bikes) {
    ctx.fillStyle = b.id === 'player' ? '#ef4444' : b.color;
    ctx.beginPath();
    ctx.arc(mapX(b.x), mapY(b.z), b.id === 'player' ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function updateHUD() {
  if (!player) return;
  const order = getRaceOrder();
  const pos = order.findIndex((b) => b.id === 'player') + 1;

  document.getElementById('hud-pos').textContent = `P${pos} / ${bikes.length}`;
  document.getElementById('hud-lap').textContent = `${Math.min(totalLaps, player.lap)} / ${totalLaps}`;
  document.getElementById('hud-time').textContent = formatTime(raceTime - player.lapStartTime);
  document.getElementById('hud-best').textContent = formatTime(player.bestLapTime);

  const leanDeg = Math.round(Math.abs((player.leanAngle * 180) / Math.PI));
  document.getElementById('hud-lean').textContent = `${leanDeg}°`;
  const wInfo = WEATHER_MODES[currentWeather] || WEATHER_MODES.dry;
  const wEl = document.getElementById('hud-weather');
  wEl.textContent = wInfo.name;
  wEl.style.color = currentWeather === 'wet' ? '#38bdf8' : currentWeather === 'damp' ? '#eab308' : '#22c55e';

  document.getElementById('hud-draft').classList.toggle('hidden', !player.inDraft);
  document.getElementById('hud-rhd').classList.toggle('hidden', !player.rideHeightActive);

  const pitBadge = document.getElementById('hud-pit-badge');
  const showPit = player.pitState !== 'none';
  pitBadge.classList.toggle('hidden', !showPit);
  if (player.pitState === 'requested') pitBadge.textContent = 'PIT REQUESTED (LEFT)';
  else if (player.pitState === 'in_lane') pitBadge.textContent = 'PIT LIMITER 60 KM/H';
  else if (player.pitState === 'servicing') pitBadge.textContent = `SERVICING ${player.pitTimer.toFixed(1)}s`;
  else if (player.pitState === 'exiting') pitBadge.textContent = 'PIT EXIT';

  document.getElementById('pit-selector').classList.toggle('hidden', player.pitState !== 'requested');

  const warnBadge = document.getElementById('hud-warn');
  const showWarn = player.trackLimitWarnings > 0 || player.penaltyTime > 0;
  warnBadge.classList.toggle('hidden', !showWarn);
  warnBadge.textContent = player.penaltyTime > 0
    ? `PEN +${player.penaltyTime.toFixed(1)}s (${player.trackLimitWarnings}/3)`
    : `LIMITS ${player.trackLimitWarnings}/3`;

  document.getElementById('hud-compound').textContent = player.compoundId.slice(0, 3).toUpperCase();
  document.getElementById('hud-tire-text').textContent = `${Math.round(player.tireHealth)}% | ${Math.round(player.tireTemp)}°C`;
  const tireBar = document.getElementById('hud-tire-bar');
  tireBar.style.width = `${player.tireHealth}%`;
  tireBar.className = `bar-fill ${player.tireHealth > 55 ? 'ok' : player.tireHealth > 28 ? 'warn' : 'crit'}`;

  document.getElementById('hud-fuel-text').textContent = `${player.fuel.toFixed(1)}L`;
  document.getElementById('hud-fuel-bar').style.width = `${(player.fuel / player.spec.fuelCapacity) * 100}%`;

  document.getElementById('hud-assist-text').textContent =
    `${player.spec.assistMode ? 'ASSIST ON' : 'PRO SIM'} | TC ${player.tcLevel}`;

  document.getElementById('hud-gear').textContent = player.gear;
  document.getElementById('hud-speed').textContent = Math.round(player.speed * 3.6);

  const rpmPct = Math.min(100, (player.rpm / player.spec.redlineRpm) * 100);
  document.getElementById('hud-rpm-bar').style.width = `${rpmPct}%`;
  document.getElementById('hud-rpm-text').textContent = `${Math.round(player.rpm)} RPM`;

  if (player.crashTimer > 0) {
    raceBanner.textContent = player.crashReason || 'CRASH RECOVERY';
    raceBanner.classList.remove('hidden');
  } else if (weatherAlertTimer > 0) {
    raceBanner.textContent = weatherAlertText;
    raceBanner.classList.remove('hidden');
  } else if (raceState === 'racing') {
    raceBanner.classList.add('hidden');
  }

  drawMinimap();
}

function getPlayerInput() {
  const up = keys.has('KeyW') || keys.has('ArrowUp') || touchState.throttle;
  const down = keys.has('KeyS') || keys.has('ArrowDown') || keys.has('Space') || touchState.brake;
  const left = keys.has('KeyA') || keys.has('ArrowLeft') || touchState.left;
  const right = keys.has('KeyD') || keys.has('ArrowRight') || touchState.right;
  const tuck = keys.has('KeyT') || touchState.tuck;

  const input = {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    tuck,
    shiftUp: pendingShiftUp,
    shiftDown: pendingShiftDown,
    togglePit: pendingTogglePit
  };
  pendingShiftUp = false;
  pendingShiftDown = false;
  pendingTogglePit = false;
  return input;
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (raceState === 'countdown') {
    countdownTimer -= dt;
    raceBanner.classList.remove('hidden');
    if (countdownTimer > 2.2) raceBanner.textContent = '3';
    else if (countdownTimer > 1.2) raceBanner.textContent = '2';
    else if (countdownTimer > 0.2) raceBanner.textContent = '1';
    else {
      raceBanner.textContent = 'LIGHTS OUT!';
      raceState = 'racing';
      setTimeout(() => {
        if (raceState === 'racing' && player?.crashTimer <= 0) {
          raceBanner.classList.add('hidden');
        }
      }, 700);
    }
    renderer.syncBikes(bikes, 'player', dt);
    updateHUD();
  } else if (raceState === 'racing') {
    raceTime += dt;
    if (weatherAlertTimer > 0) weatherAlertTimer = Math.max(0, weatherAlertTimer - dt);

    // Dynamic weather progression using randomized race pattern
    if (profile.weatherMode === 'dynamic') {
      const raceProg = (player.lap - 1 + player.progressT) / Math.max(1, totalLaps);
      let nextWeather = weatherSchedule[0];
      if (raceProg > 0.55) nextWeather = weatherSchedule[2];
      else if (raceProg > 0.25) nextWeather = weatherSchedule[1];
      if (nextWeather !== currentWeather) {
        currentWeather = nextWeather;
        renderer.setWeather(currentWeather);
        weatherAlertTimer = 3.2;
        weatherAlertText = currentWeather === 'wet'
          ? 'HEAVY RAIN! PIT FOR WET TIRES [P]'
          : currentWeather === 'dry'
            ? 'TRACK DRYING OUT - PIT FOR SLICKS [P]'
            : 'WEATHER SHIFTING - TRACK DAMP';
      }
    }

    const prevGear = player.gear;

    for (const b of bikes) {
      const input = b.isPlayer
        ? getPlayerInput()
        : computeAiInput(b, AI_PROFILES.find((a) => a.id === b.id), activeSpline, bikes, currentWeather, profile.aiDifficulty || 'pro');
      stepBikePhysics(b, input, activeSpline, bikes, dt, raceTime, totalLaps, currentWeather);
    }

    resolveBikeCollisions(bikes);

    if (player.gear !== prevGear) {
      audio.playShift();
    }
    audio.update(player, true);
    renderer.syncBikes(bikes, 'player', dt);
    updateHUD();

    if (player.finished) {
      finishRace();
    }
  } else if (raceState === 'menu') {
    renderer.syncBikes(bikes, 'player', dt);
  }

  requestAnimationFrame(loop);
}

// Input & UI Event Listeners
window.addEventListener('resize', () => renderer.resize());

function togglePause() {
  if (raceState === 'racing') {
    raceState = 'paused';
    audio.update(player, false);
    document.getElementById('pause-assist-toggle').checked = profile.assistMode !== false;
    document.getElementById('pause-steer-sens').value = profile.steerSensitivity;
    document.getElementById('pause-steer-val').textContent = Number(profile.steerSensitivity).toFixed(2);
    if (!pauseDialog.open) pauseDialog.showModal();
  } else if (raceState === 'paused') {
    if (pauseDialog.open) pauseDialog.close();
    lastFrameTime = performance.now();
    raceState = 'racing';
  }
}

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') pendingShiftUp = true;
  if (e.code === 'KeyQ' || e.code === 'ControlLeft') pendingShiftDown = true;
  if (e.code === 'KeyC' && raceState === 'racing') {
    const mode = renderer.toggleCamera();
    document.getElementById('btn-cam').textContent = mode === 'helmet' ? 'CAM: HELMET' : 'CAM [C]';
  }
  if (e.code === 'Digit1' && raceState === 'racing') cyclePowerMap('quali');
  if (e.code === 'Digit2' && raceState === 'racing') cyclePowerMap('race');
  if (e.code === 'Digit3' && raceState === 'racing') cyclePowerMap('eco');
  if (e.code === 'KeyP' && raceState === 'racing') {
    pendingTogglePit = true;
  }
  if (e.code === 'KeyM') {
    audio.setMuted(!audio.muted);
    document.getElementById('btn-mute').textContent = audio.muted ? 'MUTED' : 'AUDIO';
  }
  if (e.code === 'Escape' && (raceState === 'racing' || raceState === 'paused')) {
    e.preventDefault();
    togglePause();
  }
});

// Prevent native dialog Escape cancel from desyncing raceState
pauseDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  if (raceState === 'paused') togglePause();
});
menuDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

function bindTouchBtn(id, key) {
  const el = document.getElementById(id);
  const on = (ev) => { ev.preventDefault(); touchState[key] = true; el.classList.add('active'); };
  const off = (ev) => { ev.preventDefault(); touchState[key] = false; el.classList.remove('active'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
}

bindTouchBtn('t-left', 'left');
bindTouchBtn('t-right', 'right');
bindTouchBtn('t-throttle', 'throttle');
bindTouchBtn('t-brake', 'brake');
bindTouchBtn('t-tuck', 'tuck');

document.getElementById('t-shift-up').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  pendingShiftUp = true;
});
document.getElementById('t-shift-down').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  pendingShiftDown = true;
});

document.getElementById('btn-pit').addEventListener('click', () => {
  if (raceState === 'racing') pendingTogglePit = true;
});
document.querySelectorAll('[data-pit-comp]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!player) return;
    player.pitTargetCompound = btn.dataset.pitComp;
    document.querySelectorAll('[data-pit-comp]').forEach((b) => b.classList.toggle('active', b === btn));
  });
});
document.getElementById('btn-map').addEventListener('click', () => cyclePowerMap());
document.getElementById('btn-cam').addEventListener('click', () => {
  const mode = renderer.toggleCamera();
  document.getElementById('btn-cam').textContent = mode === 'helmet' ? 'CAM: HELMET' : 'CAM [C]';
});
document.getElementById('btn-touch-toggle').addEventListener('click', () => {
  touchControls.classList.toggle('hidden');
});
document.getElementById('btn-mute').addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  document.getElementById('btn-mute').textContent = audio.muted ? 'MUTED' : 'AUDIO';
});
document.getElementById('btn-pause').addEventListener('click', () => {
  if (raceState === 'racing' || raceState === 'paused') togglePause();
});

// Menu & Dialog Buttons
document.querySelectorAll('[data-race-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    profile.raceMode = btn.dataset.raceMode;
    saveProfile(profile);
    updateMenuUI();
  });
});

document.querySelectorAll('[data-ai-difficulty]').forEach((btn) => {
  btn.addEventListener('click', () => {
    profile.aiDifficulty = btn.dataset.aiDifficulty;
    saveProfile(profile);
    updateMenuUI();
  });
});

document.querySelectorAll('[data-weather-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    profile.weatherMode = btn.dataset.weatherMode;
    saveProfile(profile);
    updateMenuUI();
  });
});

document.getElementById('menu-assist-toggle').addEventListener('change', (e) => {
  profile.assistMode = e.target.checked;
  saveProfile(profile);
});

document.getElementById('garage-assist-toggle').addEventListener('change', (e) => {
  profile.assistMode = e.target.checked;
  saveProfile(profile);
  updateMenuUI();
});

document.getElementById('auto-shift-toggle').addEventListener('change', (e) => {
  profile.autoShift = e.target.checked;
  saveProfile(profile);
});

document.getElementById('garage-steer-sens').addEventListener('input', (e) => {
  profile.steerSensitivity = Number(e.target.value);
  document.getElementById('garage-steer-val').textContent = profile.steerSensitivity.toFixed(2);
  saveProfile(profile);
});

document.querySelectorAll('[data-start-comp]').forEach((btn) => {
  btn.addEventListener('click', () => {
    profile.startCompound = btn.dataset.startComp;
    saveProfile(profile);
    updateGarageUI();
  });
});

document.getElementById('pause-assist-toggle').addEventListener('change', (e) => {
  profile.assistMode = e.target.checked;
  if (player) player.spec.assistMode = profile.assistMode;
  saveProfile(profile);
});

document.getElementById('pause-steer-sens').addEventListener('input', (e) => {
  profile.steerSensitivity = Number(e.target.value);
  document.getElementById('pause-steer-val').textContent = profile.steerSensitivity.toFixed(2);
  if (player) player.spec.steerSensitivity = profile.steerSensitivity;
  saveProfile(profile);
});

document.getElementById('open-guide-btn').addEventListener('click', () => openGuide(0));
document.getElementById('guide-prev-btn').addEventListener('click', () => {
  if (guideStepIdx > 0) {
    guideStepIdx -= 1;
    renderGuideStep();
  }
});
document.getElementById('guide-next-btn').addEventListener('click', () => {
  if (guideStepIdx < GUIDE_STEPS.length - 1) {
    guideStepIdx += 1;
    renderGuideStep();
  } else {
    closeGuideToMenu();
  }
});
document.getElementById('guide-skip-btn').addEventListener('click', closeGuideToMenu);
guideDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeGuideToMenu();
});

document.getElementById('open-garage-btn').addEventListener('click', () => {
  updateGarageUI();
  garageDialog.showModal();
});
document.getElementById('close-garage-btn').addEventListener('click', () => {
  garageDialog.close();
  updateMenuUI();
});

document.getElementById('open-skills-btn').addEventListener('click', () => {
  updateSkillsUI();
  skillsDialog.showModal();
});
document.getElementById('close-skills-btn').addEventListener('click', () => {
  skillsDialog.close();
  updateMenuUI();
});

document.getElementById('start-race-btn').addEventListener('click', startRace);

document.getElementById('resume-race-btn').addEventListener('click', () => {
  if (raceState === 'paused') togglePause();
});
document.getElementById('restart-race-btn').addEventListener('click', startRace);
document.getElementById('quit-to-menu-btn').addEventListener('click', () => {
  pauseDialog.close();
  hud.classList.add('hidden');
  raceState = 'menu';
  updateMenuUI();
  menuDialog.showModal();
});

document.getElementById('results-garage-btn').addEventListener('click', () => {
  resultsDialog.close();
  updateMenuUI();
  menuDialog.showModal();
  updateGarageUI();
  garageDialog.showModal();
});
document.getElementById('results-menu-btn').addEventListener('click', () => {
  resultsDialog.close();
  updateMenuUI();
  menuDialog.showModal();
});

// Boot
renderer.loadTrack(activeSpline);
updateMenuUI();
if (!profile.hasSeenGuide) {
  openGuide(0);
} else {
  menuDialog.showModal();
}
requestAnimationFrame(loop);
