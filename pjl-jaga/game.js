import * as THREE from './vendor/three.module.min.js';
import { buildWorld } from './world.js';
import { SoundEngine } from './audio.js';
import {
  BEST_STORAGE_KEY,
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

const $ = (id) => document.getElementById(id);
const sound = new SoundEngine();

const ui = {
  loading: $('loading-screen'),
  loadingBar: $('loading-bar'),
  error: $('error-screen'),
  errorText: $('error-text'),
  title: $('title-screen'),
  hud: $('hud'),
  wetOverlay: $('wet-overlay'),
  sleepOverlay: $('sleep-overlay'),
  clock: $('hud-clock'),
  trains: $('hud-trains'),
  score: $('hud-score'),
  power: $('hud-power'),
  fatigue: $('hud-fatigue'),
  objective: $('hud-objective'),
  alerts: $('hud-alerts'),
  toast: $('hud-toast'),
  shoutBanner: $('shout-banner'),
  radioBar: $('radio-bar'),
  radioText: $('radio-text'),
  crosshair: $('crosshair'),
  prompt: $('prompt-pill'),
  holdWrap: $('hold-wrap'),
  holdLabel: $('hold-label'),
  holdFill: $('hold-fill'),
  btnShout: $('btn-shout'),
  btnSalute: $('btn-salute'),
  touchLayer: $('touch-layer'),
  touchInteract: $('touch-interact'),
  joyZone: $('joystick-zone'),
  joyKnob: $('joystick-knob'),
  lookZone: $('look-zone'),
  scheduleDialog: $('schedule-dialog'),
  scheduleBody: $('schedule-body'),
  pauseDialog: $('pause-dialog'),
  pauseSummary: $('pause-summary'),
  endShiftBtn: $('end-shift-btn'),
  resultDialog: $('result-dialog'),
  resultHeadline: $('result-headline'),
  resultDetail: $('result-detail'),
  resultKpis: $('result-kpis'),
  resultNotes: $('result-notes'),
};

const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

let renderer;
let scene;
let camera;
let world;
const raycaster = new THREE.Raycaster();
const centerNdc = new THREE.Vector2(0, 0);
let mode = 'loading';
let selectedShift = 'pagi';
let pointerLocked = false;
let toastTimer = null;
let shoutTimer = null;
let radioTimer = null;

const player = {
  pos: new THREE.Vector3(-8.0, 1.62, -9.05),
  yaw: Math.PI,
  pitch: -0.08,
  radius: 0.28,
};

const keys = new Set();
const touchMove = { x: 0, y: 0, id: null };
const touchLook = { id: null, x: 0, y: 0 };

const state = {
  elapsed: 0,
  shiftId: 'pagi',
  atmosphere: 'pagi',
  shiftMinutes: 360,
  score: 100,
  notes: [],
  penalizedIds: new Set(),
  gear: { cap: false, vest: false, raincoat: false, flashlight: false, semboyan: false },
  wetness: 0,
  fatigue: 0,

  // Gate & power equipment
  gateTargetOpen: true,
  gateOpen: 1,
  gateJammed: false,
  northSnapped: false,
  blackout: false,
  batteryOn: false,
  batteryCycles: 2,
  toaCalmTimer: 0,
  idleGateClosedSec: 0,
  totalGateClosedSec: 0,
  gateCloseEvents: 0,
  emergencySaves: 0,
  anomaliesReported: 0,

  // Train & SOP state
  schedule: [],
  activeIndex: 0,
  phase: 'gap',
  phaseTimer: 4,
  cancelTimer: 0,
  phoneRinging: false,
  phoneAnswered: false,
  observedOutside: false,
  salutedTrain: false,
  pendingAnomaly: null, // { code, kind: 'as_panas' | 'no_s21', reported: false }
  activeTrains: [],
  papasanTimer: 0,
  pendingPapasan: null,

  // Street chaos & maintenance
  vehicles: [],
  spawnTimer: 1.5,
  pakOgahActive: false,
  pakOgahCalmTimer: 0,
  becakActive: false,
  becakStartZ: 2.2,
  becakZ: 2.2,
  ambulanceActive: false,
  debrisActive: false,
  debrisClearedBonus: false,

  // Hold interaction state
  nearTarget: null,
  holdingAction: false,
  holdProgress: 0,
  crankAudioTick: 0,
};

function loadBestScores() {
  try {
    return JSON.parse(localStorage.getItem(BEST_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveBestScore(shiftId, score, logged) {
  const best = loadBestScores();
  const prev = best[shiftId];
  const metric = shiftId === 'endless' ? logged : score;
  if (!prev || metric > prev.metric) {
    best[shiftId] = { score, logged, metric };
    try {
      localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(best));
    } catch {}
  }
  renderBestBadges();
}

function renderBestBadges() {
  const best = loadBestScores();
  document.querySelectorAll('[data-best]').forEach((el) => {
    const key = el.getAttribute('data-best');
    const rec = best[key];
    if (!rec) {
      el.textContent = 'Rekor: -';
    } else if (key === 'endless') {
      el.textContent = `Rekor: ${rec.logged} KA (${rec.score} poin)`;
    } else {
      el.textContent = `Rekor: ${rec.score} poin`;
    }
  });
}

const AUDIO_PREFS_KEY = 'pjl_jaga_audio_v1';

function loadAudioPrefs() {
  try {
    return JSON.parse(localStorage.getItem(AUDIO_PREFS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveAudioPrefs() {
  try {
    localStorage.setItem(
      AUDIO_PREFS_KEY,
      JSON.stringify({ volume: Math.round(sound.volume * 100), sirenMode: sound.sirenMode })
    );
  } catch {}
}

function syncAudioControls() {
  const pct = Math.round(sound.volume * 100);
  document.querySelectorAll('[data-vol-range]').forEach((el) => { el.value = String(pct); });
  document.querySelectorAll('[data-vol-out]').forEach((el) => { el.textContent = `${pct}%`; });
  document.querySelectorAll('[data-siren-select]').forEach((el) => { el.value = sound.sirenMode; });
}

function showRadio(text, durationMs = 5200) {
  ui.radioText.textContent = text;
  ui.radioBar.hidden = false;
  sound.playRadioSquelch();
  if (radioTimer) clearTimeout(radioTimer);
  radioTimer = setTimeout(() => {
    ui.radioBar.hidden = true;
  }, durationMs);
}

function showToast(text, kind = '') {
  ui.toast.textContent = text;
  ui.toast.className = kind ? `toast ${kind}` : 'toast';
  ui.toast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    ui.toast.hidden = true;
  }, 3400);
}

function showShoutBanner() {
  ui.shoutBanner.hidden = false;
  if (shoutTimer) clearTimeout(shoutTimer);
  shoutTimer = setTimeout(() => {
    ui.shoutBanner.hidden = true;
  }, 2200);
}

function penalize(key, pts, message) {
  if (state.penalizedIds.has(key)) return;
  state.penalizedIds.add(key);
  state.score = Math.max(0, state.score - pts);
  state.notes.push(`-${pts} poin: ${message}`);
  sound.playError();
  showToast(`-${pts} poin: ${message}`, 'warn');
}

function reward(pts, message) {
  state.score = Math.min(140, state.score + pts);
  state.notes.push(`+${pts} poin: ${message}`);
  sound.playLog();
  showToast(`+${pts} poin: ${message}`, 'good');
}

function formatClock(totalMinutes) {
  const m = Math.floor(totalMinutes) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function currentTrain() {
  return state.schedule[state.activeIndex] || null;
}

function refreshGearVisual() {
  world.setGearVisual(state.gear, isSemboyan3DarkMode(state.atmosphere, state.blackout));
}

function resetState(shiftId) {
  state.elapsed = 0;
  state.shiftId = shiftId;
  state.atmosphere = shiftId === 'sore' ? 'sore' : shiftId === 'malam' ? 'malam' : 'pagi';
  state.shiftMinutes = shiftId === 'sore' ? 990 : shiftId === 'malam' ? 1290 : 360;
  state.score = 100;
  state.notes = [];
  state.penalizedIds = new Set();
  state.gear = { cap: false, vest: false, raincoat: false, flashlight: false, semboyan: false };
  state.wetness = 0;
  state.fatigue = 0;

  state.gateTargetOpen = true;
  state.gateOpen = 1;
  state.gateJammed = false;
  state.northSnapped = false;
  state.blackout = false;
  state.batteryOn = false;
  state.batteryCycles = 2;
  state.toaCalmTimer = 0;
  state.idleGateClosedSec = 0;
  state.totalGateClosedSec = 0;
  state.gateCloseEvents = 0;
  state.emergencySaves = 0;
  state.anomaliesReported = 0;

  state.schedule = buildShiftSchedule(shiftId).map((t) => ({
    ...t,
    answered: false,
    passed: false,
    logged: false,
    revealed: !t.klb,
  }));
  state.activeIndex = 0;
  state.phase = 'gap';
  state.phaseTimer = state.schedule[0].gapSec;
  state.cancelTimer = 0;
  state.phoneRinging = false;
  state.phoneAnswered = false;
  state.observedOutside = false;
  state.salutedTrain = false;
  state.pendingAnomaly = null;
  state.activeTrains = [];
  state.papasanTimer = 0;
  state.pendingPapasan = null;

  for (const rig of world.trainRigs) rig.group.visible = false;
  for (const v of state.vehicles) scene.remove(v.mesh);
  state.vehicles = [];
  state.spawnTimer = 1.2;
  state.pakOgahActive = false;
  state.pakOgahCalmTimer = 0;
  state.becakActive = false;
  state.ambulanceActive = false;
  state.debrisActive = true;
  state.debrisClearedBonus = false;
  state.holdingAction = false;
  state.holdProgress = 0;

  world.pakOgah.visible = false;
  world.becakGroup.visible = false;
  world.debrisGroup.visible = true;
  world.setAtmosphere(state.atmosphere, false);
  refreshGearVisual();
  world.setGateVisual(1, false);
  world.whiteboard.draw(state.schedule);

  player.pos.set(-8.0, 1.62, -9.05);
  player.yaw = Math.PI;
  player.pitch = -0.08;
  camera.position.copy(player.pos);

  sound.stopBell();
  sound.stopSiren();
  sound.stopAmbulance();
  sound.stopTrainAudio();
  sound.setAmbience(state.atmosphere);
  ui.wetOverlay.hidden = true;
  ui.sleepOverlay.hidden = true;
  ui.shoutBanner.hidden = true;
  ui.radioBar.hidden = true;
  ui.endShiftBtn.hidden = shiftId !== 'endless';
  syncGearButtons();
  renderScheduleTable();
  updateHud();
  showRadio('PPKA Stasiun Maguwo: Pos JPL 412, dinas dimulai. Cek alur rel dan siap terima Semboyan 55.');
}

function syncGearButtons() {
  document.querySelectorAll('.gear-btn[data-gear]').forEach((btn) => {
    const key = btn.getAttribute('data-gear');
    btn.setAttribute('aria-pressed', String(Boolean(state.gear[key])));
  });
}

function toggleGear(key) {
  if (mode !== 'playing') return;
  sound.unlock();
  state.gear[key] = !state.gear[key];
  refreshGearVisual();
  sound.playClick();
  syncGearButtons();
  const darkS3 = isSemboyan3DarkMode(state.atmosphere, state.blackout);
  const names = {
    cap: 'Topi Pet',
    vest: 'Rompi Safety',
    raincoat: 'Jas Hujan',
    flashlight: 'Senter',
    semboyan: darkS3 ? 'Semboyan 3 (Lampu Merah)' : 'Semboyan 3 (Bendera Merah)',
  };
  showToast(`${names[key]} ${state.gear[key] ? 'dipakai' : 'dilepas'}.`);
}

function equipRecommendedGear() {
  state.gear.cap = true;
  state.gear.vest = state.atmosphere !== 'pagi' || state.blackout;
  state.gear.raincoat = state.atmosphere === 'sore';
  state.gear.flashlight = state.atmosphere === 'malam' || state.blackout;
  refreshGearVisual();
  syncGearButtons();
  sound.playClick();
  showToast('Atribut dinas sesuai cuaca telah dipakai.', 'good');
}

function renderScheduleTable() {
  ui.scheduleBody.innerHTML = '';
  for (const tr of state.schedule) {
    if (tr.klb && !tr.revealed) continue;
    const row = document.createElement('tr');
    const status = tr.cancelRevealed
      ? 'Batal (S.55b)'
      : tr.logged
        ? 'Tercatat'
        : tr.passed
          ? 'Perlu dicatat'
          : tr.answered
            ? 'Melintas'
            : 'Terjadwal';
    row.innerHTML = `<td>${tr.timeLabel}</td><td>${tr.code} ${tr.name}</td><td>${tr.dir > 0 ? 'Timur' : 'Barat'}</td><td>${status}</td>`;
    ui.scheduleBody.appendChild(row);
  }
}

function hasStubbornTerobos() {
  return state.vehicles.some((v) => v.kind === 'terobos_bike' && !v.retreating);
}

function getObjectiveText() {
  const tr = currentTrain();
  if (!tr) return 'Semua kereta selesai.';
  if (state.becakActive) return 'Becak mogok di rel depan jendela! Dorong keluar (tahan E) atau hentikan KA dengan Semboyan 3 / HT.';
  if (state.northSnapped && state.activeTrains.length > 0) return 'Palang utara patah ditabrak truk! Berdiri di luar dan halau pemotor pakai Peluit (F) / Teriak (G)!';
  if (state.gateJammed) return 'Palang macet! Tekan KUNCI di kotak Palang Darurat atau engkol manual di luar.';
  if (state.blackout && !state.batteryOn && state.gateOpen > 0.2 && state.activeTrains.length > 0) {
    return 'PLN padam! Nyalakan Catu Daya cadangan atau engkol manual di kotak motor luar.';
  }
  if (state.pendingAnomaly && !state.pendingAnomaly.reported) {
    return `Anomali ${state.pendingAnomaly.kind === 'as_panas' ? 'As Panas' : 'Semboyan 21 hilang'} terdeteksi! Laporkan via HT di meja (+15 poin).`;
  }
  if (state.phase === 'gap') {
    return state.debrisActive
      ? 'Masa sepi: bersihkan tumpukan batu di alur rel utara (+5 poin), lalu tunggu Genta.'
      : tr.klb
        ? 'Siaga di pos. Awasi rel dan dengarkan Genta PPKA.'
        : `Siaga. Berikutnya: ${tr.code} ${tr.name} (${tr.dir > 0 ? 'Timur' : 'Barat'}).`;
  }
  if (!state.phoneAnswered) return `Genta berbunyi! Jawab telepon merah PPKA untuk ${tr.code}.`;
  if (state.activeTrains.length > 0 && state.gateOpen > 0.25 && !state.northSnapped) return 'Tutup palang pintu sekarang (atau bunyikan Toa dulu).';
  if (state.activeTrains.length > 0 && !state.observedOutside) return 'Berdiri di luar pos (aman dari rel) dan lakukan Tunjuk Sebut (T).';
  if (state.activeTrains.length > 0 || state.pendingPapasan) return 'Awasi rangkaian (cek Semboyan 21 & percikan roda) hingga kedua jalur aman.';
  if (!state.gateTargetOpen || state.gateOpen < 0.7) return 'Kedua jalur aman. Buka kembali palang pintu.';
  if (!tr.logged) return `Catat ${tr.code} di Buku Dinas atas meja.`;
  return 'Siaga untuk kereta berikutnya.';
}

function updateHud() {
  const loggedCount = state.schedule.filter((t) => t.logged).length;
  ui.clock.textContent = formatClock(state.shiftMinutes);
  ui.trains.textContent =
    state.shiftId === 'endless' ? `${loggedCount} KA tercatat` : `${loggedCount} / ${state.schedule.length} KA`;
  ui.score.textContent = `${state.score} poin`;

  if (state.blackout) {
    ui.power.textContent = state.batteryOn ? `Baterai (${state.batteryCycles}x)` : 'PLN Padam';
    ui.power.className = state.batteryOn ? 'status-tag battery' : 'status-tag warn';
  } else {
    ui.power.textContent = 'PLN Normal';
    ui.power.className = 'status-tag';
  }

  if (state.atmosphere === 'malam') {
    const focusPct = Math.max(0, Math.round((1 - state.fatigue) * 100));
    ui.fatigue.hidden = false;
    ui.fatigue.textContent = `Fokus ${focusPct}%`;
    ui.fatigue.className = focusPct <= 35 ? 'status-tag warn' : 'status-tag';
  } else {
    ui.fatigue.hidden = true;
  }

  ui.objective.textContent = getObjectiveText();

  const stubbornReady = state.vehicles.some((v) => v.kind === 'terobos_bike' && !v.retreating && v.whistleCount >= 3);
  ui.btnShout.classList.toggle('urgent', stubbornReady || (state.pakOgahActive && state.pakOgahCalmTimer <= 0));

  const isOutside = player.pos.x > -5.5 || player.pos.z > -5.85;
  const nearPassing = state.activeTrains.some((at) => Math.abs(at.x) < 95);
  ui.btnSalute.hidden = !(isOutside && nearPassing && !state.salutedTrain);

  const alertMsgs = [];
  if (state.becakActive) alertMsgs.push('BECAK MOGOK DI REL DEPAN JENDELA! Dorong keluar (tahan E) atau Semboyan 3');
  if (stubbornReady) alertMsgs.push('PEMOTOR TEROBOS MASIH NGEYEL! Tekan G (Teriak!) sekarang!');
  else if (hasStubbornTerobos()) alertMsgs.push('Pemotor mencoba menerobos palang! Tiup Peluit (F) atau Teriak (G)');
  if (state.northSnapped) alertMsgs.push('PALANG UTARA PATAH DITABRAK TRUK! Jaga jalur secara manual');
  if (state.pendingPapasan || state.activeTrains.length > 1) alertMsgs.push('PERHATIAN: KERETA PAPASAN DARI ARAH BERLAWANAN');
  if (state.pakOgahActive && state.pakOgahCalmTimer <= 0) alertMsgs.push('Pak Ogah meloloskan motor - tiup Peluit (F) atau Teriak (G)');
  if (state.ambulanceActive) alertMsgs.push('Ambulans darurat mendekat - pertimbangkan waktu aman');
  if (state.fatigue >= 0.65) alertMsgs.push('Ngantuk berat! Minum Kopi Panas di meja pos');
  if (state.wetness > 0.35) alertMsgs.push('Kehujanan tanpa jas hujan: gerak melambat 30%');

  if (alertMsgs.length > 0) {
    ui.alerts.textContent = alertMsgs[0];
    ui.alerts.hidden = false;
  } else {
    ui.alerts.hidden = true;
  }
}

function spawnTrainRig(data, rigIndex) {
  const rig = world.trainRigs[rigIndex];
  const startX = data.dir > 0 ? -data.speed * data.leadSec : data.speed * data.leadSec;
  rig.group.position.set(startX, 0.2, data.trackZ);
  rig.group.rotation.y = data.dir > 0 ? 0 : Math.PI;
  rig.s21Group.visible = data.anomaly !== 'no_s21';
  rig.sparkGroup.visible = data.anomaly === 'as_panas';
  rig.group.visible = true;
  state.activeTrains.push({
    rig,
    data,
    x: startX,
    stopped: false,
    passed: false,
    warnedHorn: false,
    emergencyHandled: false,
  });
}

function spawnTerobosBike() {
  const mesh = world.createVehicleMesh('terobos_bike');
  mesh.position.set(-2.1, 0.08, -32);
  mesh.rotation.y = Math.PI;
  state.vehicles.push({
    mesh,
    dir: 1,
    z: -32,
    laneX: -2.1,
    kind: 'terobos_bike',
    speed: 9.2,
    whistleCount: 0,
    retreating: false,
    resolved: false,
  });
  sound.playEngineRev();
  showToast('Pemotor ngeyel nekat menerobos palang! Halau dengan Peluit (F) atau Teriak (G)!', 'warn');
}

function triggerEventForTrain(tr) {
  if (tr.event === 'blackout') {
    state.blackout = true;
    world.setAtmosphere(state.atmosphere, true);
    refreshGearVisual();
    sound.playPowerDown();
    showToast('PLN padam! Pakai Catu Daya cadangan atau engkol manual di luar.', 'warn');
    showRadio('JPL 412: Lapor PPKA, listrik PLN di perlintasan padam. Beralih ke Catu Daya/manual.');
  } else if (tr.event === 'pak_ogah') {
    state.pakOgahActive = true;
    state.pakOgahCalmTimer = 0;
    world.pakOgah.visible = true;
    showToast('Pak Ogah muncul di dekat palang! Halau dengan Peluit (F) atau Teriak (G).', 'warn');
  } else if (tr.event === 'terobos') {
    spawnTerobosBike();
  } else if (tr.event === 'becak') {
    state.becakActive = true;
    state.becakStartZ = tr.trackZ;
    state.becakZ = tr.trackZ;
    // Place Becak at x = -1.6 directly in line of sight out the guard post window
    world.becakGroup.position.set(-1.6, 0.14, state.becakZ);
    world.becakGroup.visible = true;
    sound.playBecakAlert();
    showToast('Becak mogok tepat di atas rel depan jendela! Dorong keluar (tahan E) atau Semboyan 3!', 'warn');
    showRadio('Warga: Pak PJL! Becak nyangkut di rel! Tolong bantu dorong atau stop keretanya!');
  } else if (tr.event === 'ambulance') {
    state.ambulanceActive = true;
    const mesh = world.createVehicleMesh('ambulance');
    mesh.position.set(-2.1, 0.08, -42);
    mesh.rotation.y = Math.PI;
    state.vehicles.push({
      mesh,
      dir: 1,
      z: -42,
      laneX: -2.1,
      kind: 'ambulance',
      speed: 11.5,
      waitedSec: 0,
      scored: false,
    });
    sound.startAmbulance();
    showToast('Ambulans darurat mendekat dari utara!', 'warn');
  } else if (tr.event === 'truck_snap') {
    const mesh = world.createVehicleMesh('truck');
    mesh.position.set(-2.1, 0.08, -36);
    mesh.rotation.y = Math.PI;
    state.vehicles.push({
      mesh,
      dir: 1,
      z: -36,
      laneX: -2.1,
      kind: 'truck',
      speed: 8.8,
      snappedGate: false,
    });
    showToast('Truk bermuatan tinggi melaju kencang mendekati palang utara!', 'warn');
  }
}

function triggerEmergencyStop(sourceLabel) {
  let stoppedAny = false;
  const realDanger = state.becakActive || state.gateJammed || state.northSnapped || state.gateOpen > 0.35 || state.ambulanceActive;
  for (const at of state.activeTrains) {
    if (!at.stopped && Math.abs(at.x) < 120 && Math.abs(at.x) > 8) {
      at.stopped = true;
      stoppedAny = true;
      sound.playBrakeScreech();
      showRadio(`Masinis ${at.data.code}: ${sourceLabel} terlihat jelas! Melakukan pengereman darurat!`);
      if (realDanger && !at.emergencyHandled) {
        at.emergencyHandled = true;
        state.emergencySaves += 1;
        reward(10, `Berhenti darurat via ${sourceLabel} mencegah kecelakaan!`);
      } else if (!realDanger && !at.emergencyHandled) {
        at.emergencyHandled = true;
        penalize(`false-stop-${at.data.id}`, 10, `Henti darurat palsu saat jalur aman (${sourceLabel}).`);
      }
      setTimeout(() => {
        if (at.stopped) {
          at.stopped = false;
          showRadio(`Masinis ${at.data.code}: Jalur dipantau kembali, melanjutkan perjalanan perlahan.`);
        }
      }, 7000);
    }
  }
  if (!stoppedAny) {
    showToast(`Tidak ada kereta dalam jarak pengereman (${sourceLabel}).`);
  }
}

function blowWhistle() {
  sound.unlock();
  sound.playWhistle();
  const range = computeWhistleRange(state.gear.cap);
  let handled = false;

  for (const v of state.vehicles) {
    if (v.kind === 'terobos_bike' && !v.retreating && player.pos.distanceTo(v.mesh.position) <= range + 4) {
      v.whistleCount += 1;
      const resp = evaluateTerobosResponse(v.whistleCount, false);
      handled = true;
      sound.playEngineRev();
      if (resp === 'warn1') {
        showToast('Peluit 1x: Pemotor melambat sebentar tapi masih maju!');
      } else if (resp === 'warn2') {
        showToast('Peluit 2x: Masih nekat nerobos! Tiup lagi atau tekan G (Teriak!)!', 'warn');
      } else {
        showToast('Peluit 3x tidak mempan! Tekan G (Teriak!) untuk membentak pemotor!', 'warn');
      }
    }
  }

  if (state.pakOgahActive && player.pos.distanceTo(world.pakOgah.position) <= range) {
    state.pakOgahCalmTimer = 14;
    handled = true;
    showToast(
      state.gear.cap
        ? 'Pak Ogah mundur melihat Topi Pet dan peluit Anda!'
        : 'Pak Ogah mundur sementara. Pakai Topi Pet atau tekan G (Teriak!).',
      'good'
    );
  }

  if (!handled) showToast('Peluit ditiup.');
}

function performShout() {
  if (mode !== 'playing') return;
  sound.unlock();
  sound.playShoutImpact();
  showShoutBanner();
  const range = computeWhistleRange(state.gear.cap) + 6;
  let affected = 0;

  for (const v of state.vehicles) {
    if (v.kind === 'terobos_bike' && !v.retreating && player.pos.distanceTo(v.mesh.position) <= range) {
      const resp = evaluateTerobosResponse(v.whistleCount, true);
      if (resp === 'retreat') {
        v.retreating = true;
        affected += 1;
        if (!v.resolved) {
          v.resolved = true;
          reward(10, 'Pemotor ngeyel kaget dan mundur di belakang garis!');
        }
      }
    }
  }

  if (state.pakOgahActive && player.pos.distanceTo(world.pakOgah.position) <= range) {
    state.pakOgahCalmTimer = 24;
    affected += 1;
    showToast('Pak Ogah langsung minggir ketakutan!', 'good');
  }

  if (affected === 0) {
    showToast('Teriakan terdengar sampai seberang jalan.');
  }
}

function performTunjukSebut() {
  if (mode !== 'playing') return;
  const isOutside = player.pos.x > -5.5 || player.pos.z > -5.85;
  if (!isOutside || state.activeTrains.length === 0 || state.salutedTrain) return;
  state.salutedTrain = true;
  state.observedOutside = true;
  const at = state.activeTrains[0];
  reward(5, `Tunjuk Sebut ke ${at.data.code} (${state.gear.cap ? 'dengan Topi Pet' : 'tanpa Topi Pet'}).`);
  if (at.data.anomaly === 'as_panas') {
    state.pendingAnomaly = { code: at.data.code, kind: 'as_panas', reported: false };
    showToast(`PERHATIAN! Terlihat percikan api (As Panas) di roda ${at.data.code}! Laporkan via HT!`, 'warn');
  } else if (at.data.anomaly === 'no_s21') {
    state.pendingAnomaly = { code: at.data.code, kind: 'no_s21', reported: false };
    showToast(`PERHATIAN! Lampu merah Semboyan 21 belakang ${at.data.code} TIDAK ADA! Laporkan via HT!`, 'warn');
  } else {
    showRadio(`JPL 412: ${at.data.code} melintas aman, Semboyan 21 lengkap!`);
  }
}

function getInteractLabel(item) {
  const tr = currentTrain();
  switch (item.id) {
    case 'coffee':
      return state.atmosphere === 'malam' ? 'Minum Kopi Panas (pulihkan fokus)' : 'Kopi Panas di meja';
    case 'phone':
      return state.phoneRinging ? 'Jawab telepon PPKA' : 'Telepon PPKA (siaga)';
    case 'toa':
      return 'Bunyikan Toa (peringatkan pengguna jalan)';
    case 'gate':
      if (state.northSnapped) return 'Palang utara patah! Jaga jalur secara manual';
      if (state.gateJammed) return 'Palang macet! Reset di Palang Darurat';
      if (state.blackout && !state.batteryOn) return 'PLN padam! Nyalakan Catu Daya / Engkol luar';
      return state.gateTargetOpen ? 'Tutup palang pintu' : 'Buka palang pintu';
    case 'book':
      return tr && tr.passed && !tr.logged ? `Catat ${tr.code} di Buku Dinas` : 'Lihat Jadwal / Buku Dinas';
    case 'ht':
      if (state.pendingAnomaly && !state.pendingAnomaly.reported) {
        return `Tahan E: Lapor Anomali ${state.pendingAnomaly.code} ke PPKA (+15 poin)`;
      }
      return 'Tahan E: Minta Henti Darurat via HT';
    case 'battery':
      if (!state.blackout) return 'Catu Daya Palang (PLN Normal)';
      return state.batteryOn
        ? `Catu Daya aktif (sisa ${state.batteryCycles} siklus)`
        : state.batteryCycles > 0
          ? `Aktifkan Catu Daya cadangan (${state.batteryCycles} siklus)`
          : 'Baterai habis! Gunakan engkol luar';
    case 'jam_reset':
      return state.gateJammed ? 'Tekan KUNCI: Reset Palang Macet' : 'Kotak Palang Darurat (Normal)';
    case 'gear_rack':
      return 'Pakai atribut dinas sesuai cuaca';
    case 'crank':
      return state.gateOpen > 0.5 ? 'Tahan E: Engkol darurat TUTUP palang' : 'Tahan E: Engkol darurat BUKA palang';
    case 'becak':
      return 'Tahan E: Dorong becak keluar rel';
    case 'debris':
      return 'Bersihkan batu di alur rel (+5 poin)';
    default:
      return '';
  }
}

function interactTap(id) {
  sound.unlock();
  const tr = currentTrain();
  if (id === 'coffee') {
    state.fatigue = 0;
    ui.sleepOverlay.hidden = true;
    sound.playCoffeeSip();
    showToast('Sruput kopi panas! Mata kembali segar (Fokus 100%).', 'good');
    return;
  }

  if (id === 'toa') {
    state.toaCalmTimer = 18;
    sound.playToaAnnouncement();
    showRadio('Toa Pos JPL 412: "Perhatian, kereta api segera melintas! Mohon berhenti di belakang palang!"');
    for (const v of state.vehicles) {
      if (v.kind === 'terobos_bike' && !v.retreating) v.speed = Math.min(v.speed, 4.5);
    }
    return;
  }

  if (id === 'debris' && state.debrisActive) {
    state.debrisActive = false;
    state.debrisClearedBonus = true;
    world.debrisGroup.visible = false;
    reward(5, 'Alur rel (dwang rel) bersih dari batu dan kerikil!');
    return;
  }

  if (id === 'phone') {
    if (!state.phoneRinging || !tr) {
      sound.playClick();
      showToast('Tidak ada panggilan PPKA.');
      return;
    }
    state.phoneRinging = false;
    state.phoneAnswered = true;
    tr.answered = true;
    tr.revealed = true;
    sound.stopBell();
    sound.playClick();
    world.whiteboard.draw(state.schedule);
    renderScheduleTable();
    if (tr.cancelled) {
      showRadio(`PPKA: JPL 412, ${tr.code} dibatalkan (Semboyan 55b). Jangan tutup palang.`);
      showToast(`${tr.code} dibatalkan! Pastikan palang tetap terbuka.`, 'good');
    } else {
      showRadio(`PPKA: JPL 412, ${tr.code} ${tr.name} berangkat arah ${tr.dir > 0 ? 'Timur' : 'Barat'}${tr.klb ? ' (KLB darurat)' : ''}.`);
      showToast(`PPKA konfirmasi: ${tr.code} ${tr.name} arah ${tr.dir > 0 ? 'Timur' : 'Barat'}.`, 'good');
    }
    return;
  }

  if (id === 'gate') {
    if (state.northSnapped) {
      sound.playError();
      showToast('Palang utara patah! Keluar pos dan jaga jalur secara manual!', 'warn');
      return;
    }
    if (state.gateJammed) {
      sound.playError();
      showToast('Palang macet! Tekan KUNCI di kotak Palang Darurat (dinding kiri).', 'warn');
      return;
    }
    if (state.blackout && !state.batteryOn) {
      sound.playError();
      showToast('PLN padam! Nyalakan Catu Daya cadangan atau engkol manual di luar.', 'warn');
      return;
    }
    if (state.blackout && state.batteryOn) {
      if (state.batteryCycles <= 0) {
        state.batteryOn = false;
        sound.playError();
        showToast('Baterai Catu Daya habis! Gunakan engkol manual di luar.', 'warn');
        return;
      }
      state.batteryCycles -= 1;
      if (state.batteryCycles === 0) state.batteryOn = false;
    }

    if (state.gateTargetOpen && tr && tr.event === 'gate_jam' && !tr.jamTriggered) {
      tr.jamTriggered = true;
      state.gateTargetOpen = false;
      state.gateJammed = true;
      sound.playError();
      sound.startSiren();
      showToast('Palang macet di tengah! Tekan KUNCI di kotak Palang Darurat!', 'warn');
      return;
    }

    state.gateTargetOpen = !state.gateTargetOpen;
    sound.playClick();
    if (!state.gateTargetOpen) {
      state.gateCloseEvents += 1;
      sound.startSiren();
      showToast('Palang menutup. Sirine aktif.');
    } else {
      sound.stopSiren();
      if (state.activeTrains.length > 0 || state.pendingPapasan) {
        penalize(`early-open-${tr ? tr.id : state.elapsed}`, 20, 'Membuka palang sebelum jalur kereta aman.');
      } else {
        showToast('Palang dibuka. Lalu lintas berjalan.');
      }
    }
    return;
  }

  if (id === 'battery') {
    if (!state.blackout) {
      showToast('PLN sedang normal. Catu Daya tidak diperlukan.');
      return;
    }
    if (state.batteryCycles <= 0) {
      sound.playError();
      showToast('Baterai cadangan sudah habis. Gunakan engkol manual di luar.', 'warn');
      return;
    }
    state.batteryOn = !state.batteryOn;
    sound.playClick();
    showToast(state.batteryOn ? `Catu Daya aktif (sisa ${state.batteryCycles} siklus).` : 'Catu Daya dimatikan.', 'good');
    return;
  }

  if (id === 'jam_reset') {
    if (!state.gateJammed) {
      showToast('Palang Darurat dalam kondisi normal.');
      return;
    }
    state.gateJammed = false;
    sound.playLog();
    showToast('Palang macet berhasil direset! Palang kembali bergerak.', 'good');
    return;
  }

  if (id === 'gear_rack') {
    equipRecommendedGear();
    return;
  }

  if (id === 'book') {
    if (tr && tr.passed && !tr.logged) {
      tr.logged = true;
      sound.playLog();
      world.whiteboard.draw(state.schedule);
      renderScheduleTable();
      showToast(`${tr.code} ${tr.name} dicatat di Buku Dinas.`, 'good');
      advanceTrainOrEnd();
    } else {
      openScheduleDialog();
    }
  }
}

function advanceTrainOrEnd() {
  state.activeIndex += 1;
  state.phoneRinging = false;
  state.phoneAnswered = false;
  state.observedOutside = false;
  state.salutedTrain = false;
  state.pendingAnomaly = null;

  if (state.blackout) {
    state.blackout = false;
    state.batteryOn = false;
    world.setAtmosphere(state.atmosphere, false);
    refreshGearVisual();
    showToast('Aliran listrik PLN kembali normal.', 'good');
  }
  if (state.northSnapped) {
    state.northSnapped = false;
    world.setGateVisual(state.gateOpen, false);
    showRadio('Tim Sintel KAI: Palang utara JPL 412 selesai diperbaiki dan kembali normal.');
  }
  if (state.pakOgahActive) {
    state.pakOgahActive = false;
    world.pakOgah.visible = false;
  }

  // Periodically spawn Alur Rel debris during quiet gaps
  if (state.activeIndex % 2 === 0 && !state.debrisActive) {
    state.debrisActive = true;
    world.debrisGroup.visible = true;
  }

  if (state.shiftId === 'endless' && state.activeIndex >= state.schedule.length) {
    const nextTrain = createEndlessTrain(state.activeIndex + 1, state.shiftMinutes);
    state.schedule.push({ ...nextTrain, answered: false, passed: false, logged: false, revealed: !nextTrain.klb });
    const cycle = ['pagi', 'sore', 'malam'][Math.floor(state.activeIndex / 3) % 3];
    if (cycle !== state.atmosphere) {
      state.atmosphere = cycle;
      world.setAtmosphere(state.atmosphere, false);
      refreshGearVisual();
      sound.setAmbience(state.atmosphere);
      showToast(`Cuaca berubah: ${cycle === 'sore' ? 'Hujan Deras' : cycle === 'malam' ? 'Malam Hari' : 'Pagi Cerah'}.`);
    }
    world.whiteboard.draw(state.schedule);
  }

  const next = currentTrain();
  if (!next) {
    finishShift();
    return;
  }
  state.phase = 'gap';
  state.phaseTimer = next.gapSec;
}

function finishShift() {
  mode = 'ended';
  sound.stopBell();
  sound.stopSiren();
  sound.stopAmbulance();
  sound.stopTrainAudio();
  sound.setAmbience('none');
  if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
  ui.touchLayer.hidden = true;

  const logged = state.schedule.filter((t) => t.logged).length;
  const avgClose = state.gateCloseEvents > 0 ? (state.totalGateClosedSec / state.gateCloseEvents).toFixed(1) : '0.0';
  saveBestScore(state.shiftId, state.score, logged);

  const grade = computeGrade(state.score);
  ui.resultHeadline.textContent = `${state.score} poin (${grade})`;
  ui.resultDetail.textContent =
    state.score >= 75
      ? 'Pengamanan perlintasan berjalan baik sesuai prosedur dinas PT KAI.'
      : 'Terdapat pelanggaran SOP atau insiden selama dinas.';

  ui.resultKpis.innerHTML = `
    <div class="kpi-item"><dt>Kereta Tercatat</dt><dd>${logged} KA</dd></div>
    <div class="kpi-item"><dt>Penyelamatan &amp; Laporan</dt><dd>${state.emergencySaves + state.anomaliesReported} kali</dd></div>
    <div class="kpi-item"><dt>Rata-rata Tutup Palang</dt><dd>${avgClose} dtk</dd></div>
    <div class="kpi-item"><dt>Predikat</dt><dd>${grade}</dd></div>
  `;

  ui.resultNotes.innerHTML = '';
  if (state.notes.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'Tidak ada catatan pelanggaran.';
    ui.resultNotes.appendChild(li);
  } else {
    for (const note of state.notes.slice(-10)) {
      const li = document.createElement('li');
      li.textContent = note;
      ui.resultNotes.appendChild(li);
    }
  }
  if (!ui.resultDialog.open) ui.resultDialog.showModal();
}

function openScheduleDialog() {
  if (mode !== 'playing') return;
  mode = 'paused';
  if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
  renderScheduleTable();
  if (!ui.scheduleDialog.open) ui.scheduleDialog.showModal();
}

function closeScheduleDialog() {
  if (ui.scheduleDialog.open) ui.scheduleDialog.close();
  if (mode === 'paused' && !ui.pauseDialog.open) mode = 'playing';
}

function togglePause() {
  if (mode === 'playing') {
    mode = 'paused';
    if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    ui.pauseSummary.textContent = `Skor: ${state.score} poin. Palang dan lalu lintas berhenti sementara.`;
    if (!ui.pauseDialog.open) ui.pauseDialog.showModal();
  } else if (mode === 'paused') {
    if (ui.pauseDialog.open) ui.pauseDialog.close();
    if (ui.scheduleDialog.open) ui.scheduleDialog.close();
    mode = 'playing';
  }
}

function returnToMenu() {
  mode = 'title';
  sound.stopBell();
  sound.stopSiren();
  sound.stopAmbulance();
  sound.stopTrainAudio();
  sound.setAmbience('none');
  if (ui.pauseDialog.open) ui.pauseDialog.close();
  if (ui.resultDialog.open) ui.resultDialog.close();
  if (ui.scheduleDialog.open) ui.scheduleDialog.close();
  ui.hud.hidden = true;
  ui.touchLayer.hidden = true;
  ui.title.hidden = false;
  renderBestBadges();
}

function collides(x, z) {
  if (Math.abs(x) > 28 || Math.abs(z) > 24) return true;
  const r = player.radius;
  return world.colliders.some(
    (b) => x > b.xMin - r && x < b.xMax + r && z > b.zMin - r && z < b.zMax + r
  );
}

function updatePlayerAndInteract(dt) {
  const isOutside = player.pos.x > -5.5 || player.pos.z > -5.85;
  const isRaining = state.atmosphere === 'sore';

  if (isRaining && isOutside && !state.gear.raincoat) {
    state.wetness = Math.min(1, state.wetness + dt * 0.28);
  } else {
    state.wetness = Math.max(0, state.wetness - dt * 0.4);
  }
  ui.wetOverlay.hidden = state.wetness < 0.25;

  // Night shift fatigue builds slowly during Dinas Malam; drinking Kopi resets it
  if (state.atmosphere === 'malam') {
    state.fatigue = Math.min(1, state.fatigue + dt * 0.0085);
    ui.sleepOverlay.hidden = state.fatigue < 0.55;
    ui.sleepOverlay.style.opacity = String(Math.max(0, (state.fatigue - 0.5) * 1.4));
  } else {
    state.fatigue = 0;
    ui.sleepOverlay.hidden = true;
  }

  const speedMult = computeActionSpeedMultiplier(isRaining, isOutside, state.gear.raincoat, state.fatigue);

  let forward = 0;
  let strafe = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
  forward -= touchMove.y;
  strafe += touchMove.x;

  const mag = Math.hypot(forward, strafe);
  if (mag > 0.05) {
    const scale = Math.min(1, mag) / mag;
    forward *= scale;
    strafe *= scale;
    const speed = 4.4 * speedMult * dt;
    const sinY = Math.sin(player.yaw);
    const cosY = Math.cos(player.yaw);
    const dx = (-sinY * forward + cosY * strafe) * speed;
    const dz = (-cosY * forward - sinY * strafe) * speed;
    if (!collides(player.pos.x + dx, player.pos.z)) player.pos.x += dx;
    if (!collides(player.pos.x, player.pos.z + dz)) player.pos.z += dz;
  }

  camera.position.copy(player.pos);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  const tr = currentTrain();
  if (isOutside && Math.abs(player.pos.z) > 3.5 && state.activeTrains.length > 0) {
    state.observedOutside = true;
    if (tr && (state.atmosphere === 'malam' || isRaining) && !state.gear.vest) {
      penalize(`no-vest-${tr.id}`, 10, 'Keluar pos saat hujan/malam tanpa Rompi Safety.');
    }
    if (tr && !state.gear.cap) {
      penalize(`no-cap-${tr.id}`, 5, 'Mengawasi kereta tanpa memakai Topi Pet.');
    }
  }

  // Semboyan 3 active emergency wave outside
  if (state.gear.semboyan && isOutside && state.activeTrains.length > 0) {
    const nearTrain = state.activeTrains.find((at) => !at.stopped && Math.abs(at.x) < 105 && Math.abs(at.x) > 10);
    if (nearTrain && (state.becakActive || state.gateJammed || state.northSnapped || state.gateOpen > 0.35)) {
      triggerEmergencyStop(isSemboyan3DarkMode(state.atmosphere, state.blackout) ? 'Semboyan 3 (Lampu Merah)' : 'Semboyan 3 (Bendera)');
    }
  }

  // Candidate interactables including live Becak and Alur Rel debris
  const candidates = [...world.interactables];
  if (state.becakActive) {
    candidates.push({
      id: 'becak',
      position: new THREE.Vector3(world.becakGroup.position.x, 1.0, state.becakZ),
      radius: 3.3,
      hold: true,
      group: world.becakGroup,
    });
  }
  if (state.debrisActive) {
    candidates.push({
      id: 'debris',
      position: world.debrisGroup.position.clone().add(new THREE.Vector3(0, 0.3, 0)),
      radius: 2.8,
      hold: false,
      group: world.debrisGroup,
    });
  }

  // Precise center-screen Raycaster first, then tight 15-degree crosshair-center tiebreaker
  let best = null;
  const candidateById = new Map(candidates.map((c) => [c.id, c]));
  const rayTargets = candidates.filter((c) => c.group && c.group.visible).map((c) => c.group);
  raycaster.setFromCamera(centerNdc, camera);
  raycaster.far = 3.5;
  const hits = raycaster.intersectObjects(rayTargets, true);
  for (const hit of hits) {
    const id = hit.object.userData?.interactId;
    const item = id ? candidateById.get(id) : null;
    if (item && hit.distance <= item.radius) {
      best = item;
      break;
    }
  }

  if (!best) {
    let bestDot = 0.965;
    const lookDir = new THREE.Vector3();
    camera.getWorldDirection(lookDir);
    for (const item of candidates) {
      const toItem = item.position.clone().sub(player.pos);
      const dist = toItem.length();
      if (dist <= item.radius) {
        const dot = toItem.normalize().dot(lookDir);
        if (dot > bestDot) {
          bestDot = dot;
          best = item;
        }
      }
    }
  }
  state.nearTarget = best;
  world.setHoverTarget(best);

  if (best) {
    const label = getInteractLabel(best);
    ui.crosshair.classList.add('active');
    ui.prompt.textContent = isTouchDevice ? label : best.hold ? label : `E / Klik: ${label}`;
    ui.prompt.hidden = false;
    ui.touchInteract.hidden = false;
    ui.touchInteract.textContent = best.hold ? 'Tahan' : 'Pakai';
  } else {
    ui.crosshair.classList.remove('active');
    ui.prompt.hidden = true;
    ui.touchInteract.hidden = true;
    state.holdingAction = false;
  }

  if (state.holdingAction && best && best.hold) {
    const rate = best.id === 'ht' ? 0.95 : best.id === 'becak' ? 0.38 * speedMult : 0.46 * speedMult;
    state.holdProgress = Math.min(1, state.holdProgress + rate * dt);
    ui.holdWrap.hidden = false;
    ui.holdWrap.setAttribute('aria-valuenow', String(Math.round(state.holdProgress * 100)));
    ui.holdFill.style.width = `${Math.round(state.holdProgress * 100)}%`;

    if (best.id === 'crank') {
      ui.holdLabel.textContent = 'Mengengkol palang darurat...';
      world.crankHandle.rotation.z += dt * 7;
      state.crankAudioTick -= dt;
      if (state.crankAudioTick <= 0) {
        sound.playCrank();
        state.crankAudioTick = 0.25;
      }
      if (state.holdProgress >= 1) {
        state.holdingAction = false;
        state.holdProgress = 0;
        state.gateJammed = false;
        state.gateTargetOpen = state.gateOpen < 0.5;
        state.gateOpen = state.gateTargetOpen ? 1 : 0;
        world.setGateVisual(state.gateOpen, state.northSnapped);
        if (!state.gateTargetOpen) sound.startSiren();
        else sound.stopSiren();
        showToast(state.gateTargetOpen ? 'Palang dibuka secara manual.' : 'Palang ditutup secara manual!', 'good');
      }
    } else if (best.id === 'becak') {
      ui.holdLabel.textContent = 'Mendorong becak keluar rel...';
      // Move becak smoothly away from track and sync live state.becakZ to prevent phantom hits
      const pushDir = Math.sign(state.becakStartZ || 1);
      const nextZ = state.becakStartZ + pushDir * state.holdProgress * 5.6;
      world.becakGroup.position.z = nextZ;
      state.becakZ = nextZ;
      if (state.holdProgress >= 1) {
        state.holdingAction = false;
        state.holdProgress = 0;
        state.becakActive = false;
        world.becakGroup.visible = false;
        state.emergencySaves += 1;
        reward(10, 'Becak berhasil didorong aman keluar dari rel!');
      }
    } else if (best.id === 'ht') {
      ui.holdLabel.textContent =
        state.pendingAnomaly && !state.pendingAnomaly.reported
          ? 'Melaporkan anomali rangkaian ke PPKA...'
          : 'Mengirim sinyal henti darurat lewat HT...';
      if (state.holdProgress >= 1) {
        state.holdingAction = false;
        state.holdProgress = 0;
        if (state.pendingAnomaly && !state.pendingAnomaly.reported) {
          const kind = state.pendingAnomaly.kind;
          state.pendingAnomaly.reported = true;
          state.anomaliesReported += 1;
          sound.playHtReport(kind);
          const desc = kind === 'as_panas' ? 'As Panas / percikan roda' : 'Semboyan 21 hilang';
          showRadio(`PPKA: Laporan diterima! ${state.pendingAnomaly.code} (${desc}) akan diperiksa di stasiun depan.`);
          reward(15, `Laporan anomali ${desc} pada ${state.pendingAnomaly.code}!`);
        } else {
          sound.playHtReport('darurat');
          triggerEmergencyStop('Radio HT');
        }
      }
    }
  } else {
    state.holdProgress = Math.max(0, state.holdProgress - dt * 1.6);
    ui.holdWrap.hidden = true;
  }
}

function updateTraffic(dt) {
  if (state.toaCalmTimer > 0) state.toaCalmTimer -= dt;

  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0 && state.vehicles.length < 8) {
    state.spawnTimer = 3.0 + Math.random() * 2.5;
    const dir = Math.random() > 0.5 ? 1 : -1;
    const laneX = dir > 0 ? -2.1 : 2.1;
    const startZ = dir > 0 ? -48 : 48;
    const tooClose = state.vehicles.some((v) => v.dir === dir && Math.abs(v.z - startZ) < 12);
    if (!tooClose) {
      const kind = Math.random() > 0.45 ? 'car' : 'bike';
      const mesh = world.createVehicleMesh(kind);
      mesh.position.set(laneX, 0.08, startZ);
      mesh.rotation.y = dir > 0 ? Math.PI : 0;
      state.vehicles.push({ mesh, dir, z: startZ, laneX, kind, speed: kind === 'car' ? 8.5 : 10.5 });
    }
  }

  const gateClosed = state.gateOpen < 0.72;
  const pakReckless = state.pakOgahActive && state.pakOgahCalmTimer <= 0;

  for (let i = state.vehicles.length - 1; i >= 0; i--) {
    const v = state.vehicles[i];
    if (v.kind === 'ambulance' && v.mesh.userData.beacons) {
      const fl = Math.floor(state.elapsed * 7) % 2 === 0;
      v.mesh.userData.beacons[0].color.set(fl ? '#ff2626' : '#3a1111');
      v.mesh.userData.beacons[1].color.set(fl ? '#112244' : '#267dff');
    }

    // Retreating terobos rider backs off behind stop line
    if (v.kind === 'terobos_bike' && v.retreating) {
      if (v.z > -11.5) {
        v.z -= 7.5 * dt;
        v.mesh.position.z = v.z;
      }
      continue;
    }

    // Overheight truck clips the North barrier when gate is lowering/closed
    if (v.kind === 'truck' && !v.snappedGate && gateClosed && Math.abs(v.z + 5.8) < 1.8) {
      v.snappedGate = true;
      state.northSnapped = true;
      sound.playGateSnap();
      world.setGateVisual(state.gateOpen, true);
      showToast('BRAK! Truk muatan tinggi mematahkan palang utara! Halau motor di luar!', 'warn');
      showRadio('JPL 412: Lapor PPKA, palang utara patah tersangkut truk! Penjagaan manual di lapangan.');
      spawnTerobosBike();
    }

    const stopZ = v.dir > 0 ? -7.8 : 7.8;
    let shouldStop = false;

    const ignoresGate =
      (v.kind === 'terobos_bike' && !v.retreating) ||
      (v.kind === 'truck' && !v.snappedGate) ||
      (state.northSnapped && v.dir > 0) ||
      (pakReckless && v.kind === 'bike' && state.gateOpen > 0.2);

    if (gateClosed && !ignoresGate) {
      const distToStop = (stopZ - v.z) * v.dir;
      if (distToStop > 0 && distToStop < 4.5) shouldStop = true;
    }

    const playerOnRoad = Math.abs(player.pos.x - v.laneX) < 1.3;
    const safeDist = state.gear.vest ? 6.5 : 3.0;
    if (playerOnRoad) {
      const distToPlayer = (player.pos.z - v.z) * v.dir;
      if (distToPlayer > 0 && distToPlayer < safeDist) shouldStop = true;
    }

    for (const other of state.vehicles) {
      if (other === v || other.dir !== v.dir) continue;
      const gap = (other.z - v.z) * v.dir;
      if (gap > 0 && gap < 6.4) {
        shouldStop = true;
        break;
      }
    }

    if (v.kind === 'ambulance') {
      if (shouldStop) {
        v.waitedSec += dt;
        if (v.waitedSec > 12 && !v.scored) {
          v.scored = true;
          penalize(`amb-wait-${state.activeIndex}`, 5, 'Ambulans tertahan terlalu lama di depan palang.');
        }
      } else if (v.z > 9 && !v.scored) {
        v.scored = true;
        state.ambulanceActive = false;
        sound.stopAmbulance();
        reward(10, 'Ambulans melintas aman sebelum kereta tiba!');
      }
    }

    // Slow down stubborn terobos bike near the gate so player has fair reaction window for 3x whistle + G Teriak
    let moveSpeed = shouldStop ? 0 : v.speed;
    if (v.kind === 'terobos_bike' && !shouldStop && v.z > -14 && v.z < 3) {
      moveSpeed = state.toaCalmTimer > 0 ? 1.4 : v.whistleCount > 0 ? 1.6 : 2.5;
    }

    v.z += v.dir * moveSpeed * dt;
    v.mesh.position.z = v.z;

    if (Math.abs(v.z) > 54) {
      if (v.kind === 'ambulance') {
        state.ambulanceActive = false;
        sound.stopAmbulance();
      }
      scene.remove(v.mesh);
      state.vehicles.splice(i, 1);
    }
  }
}

function updateTrainsAndSop(dt) {
  const tr = currentTrain();
  if (!tr) return;

  if (state.phase === 'gap') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      const beats = getGentaBeats(tr);
      sound.playGentaCode(beats);
      state.phoneRinging = true;
      sound.startBell(Boolean(tr.klb));

      if (tr.cancelled) {
        tr.cancelRevealed = true;
        world.whiteboard.draw(state.schedule);
        renderScheduleTable();
        state.phase = 'cancelled';
        state.cancelTimer = 9;
        showToast('Semboyan 55b (4x Genta): Kereta dibatalkan! Jawab PPKA & pastikan palang terbuka.', 'good');
        showRadio(`Genta 4x (Semboyan 55b): ${tr.code} dibatalkan dari stasiun sebelah.`);
        return;
      }

      state.phase = 'approaching';
      spawnTrainRig(tr, tr.klb ? 2 : 0);
      triggerEventForTrain(tr);
      if (tr.papasan) {
        state.pendingPapasan = tr.papasan;
        state.papasanTimer = tr.papasan.delaySec;
      }
      const gentaNote =
        beats === 8
          ? 'Genta 8x (Bahaya/KLB)! Kereta Luar Biasa tidak terjadwal!'
          : `Genta ${beats}x (${beats === 1 ? 'Timur/Hilir' : 'Barat/Hulu'}): Telepon PPKA berdering.`;
      showToast(gentaNote, beats === 8 ? 'warn' : '');
      showRadio(`Semboyan 55 (${beats}x ketukan): ${tr.klb ? 'KLB darurat mendekat!' : `${tr.code} ${tr.name} masuk petak jalan.`}`);
    }
    return;
  }

  if (state.phase === 'cancelled') {
    state.cancelTimer -= dt;
    if (state.cancelTimer <= 0) {
      if (!state.gateTargetOpen) {
        penalize(`closed-cancelled-${tr.id}`, 10, `Palang ditutup saat ${tr.code} sudah dibatalkan (4x Genta).`);
      }
      tr.passed = true;
      tr.logged = true;
      tr.revealed = true;
      sound.stopBell();
      world.whiteboard.draw(state.schedule);
      renderScheduleTable();
      advanceTrainOrEnd();
    }
    return;
  }

  if (state.pendingPapasan) {
    state.papasanTimer -= dt;
    if (state.papasanTimer <= 0) {
      const p = state.pendingPapasan;
      state.pendingPapasan = null;
      sound.playGentaCode(p.dir > 0 ? 1 : 2);
      spawnTrainRig({ ...p, id: `${tr.id}-p`, leadSec: 20 }, 1);
      sound.playHorn(false);
      showToast(`AWAS! Kereta Papasan ${p.code} ${p.name} dari arah ${p.dir > 0 ? 'Timur' : 'Barat'}!`, 'warn');
      showRadio(`PPKA: Awas papasan! ${p.code} ${p.name} masuk jalur berlawanan!`);
    }
  }

  for (let i = state.activeTrains.length - 1; i >= 0; i--) {
    const at = state.activeTrains[i];
    if (!at.stopped) {
      at.x += at.data.dir * at.data.speed * dt;
      at.rig.group.position.x = at.x;
    }

    if (at.rig.sparkGroup.visible) {
      at.rig.sparkGroup.scale.setScalar(0.75 + Math.random() * 0.7);
    }

    if (!at.warnedHorn && Math.abs(at.x) < 70) {
      at.warnedHorn = true;
      sound.playHorn(Boolean(at.data.klb));
    }

    const front = at.x + at.data.dir * 6.1;
    const rear = at.x - at.data.dir * (at.rig.length - 6.1);
    const onRoad = (front >= -4.5 && rear <= 4.5) || (rear >= -4.5 && front <= 4.5);

    if (onRoad && state.gateOpen > 0.3 && !state.northSnapped) {
      penalize(`gate-open-${at.data.id}`, 30, `${at.data.code} melintas saat palang masih terbuka.`);
    }

    if (onRoad && Math.abs(player.pos.z - at.data.trackZ) < 1.9 && Math.abs(player.pos.x) < 12) {
      if (!state.penalizedIds.has(`hit-player-${at.data.id}`)) {
        state.penalizedIds.add(`hit-player-${at.data.id}`);
        state.score = computeCollisionScore(state.score);
        state.notes.push(`-50 poin: Petugas terserempet ${at.data.code}.`);
        sound.playError();
        player.pos.set(-6.2, 1.62, -7.2);
        showToast('-50 poin: Anda terlalu dekat dengan rel! Menjauh dari ruang bebas.', 'warn');
      }
    }

    // Fixed Becak collision: uses live synced state.becakZ via isBecakInTrainPath
    if (onRoad && state.becakActive && isBecakInTrainPath(state.becakZ, at.data.trackZ)) {
      state.becakActive = false;
      world.becakGroup.visible = false;
      state.score = computeCollisionScore(state.score);
      state.notes.push(`-50 poin: Becak mogok tertabrak ${at.data.code}.`);
      sound.playError();
      showToast(`-50 poin: Becak tertabrak ${at.data.code}! Dinas tetap dilanjutkan.`, 'warn');
    }

    for (let vi = state.vehicles.length - 1; vi >= 0; vi--) {
      const v = state.vehicles[vi];
      if (onRoad && Math.abs(v.z - at.data.trackZ) < 2.0) {
        if (v.kind === 'ambulance') {
          state.ambulanceActive = false;
          sound.stopAmbulance();
        }
        scene.remove(v.mesh);
        state.vehicles.splice(vi, 1);
        state.score = computeCollisionScore(state.score);
        const vName = v.kind === 'ambulance' ? 'Ambulans' : v.kind === 'terobos_bike' ? 'Pemotor terobos' : 'Kendaraan';
        state.notes.push(`-50 poin: ${vName} tertabrak ${at.data.code}.`);
        sound.playError();
        showToast(`-50 poin: ${vName} tertabrak ${at.data.code}!`, 'warn');
      }
    }

    const cleared = at.data.dir > 0 ? rear > 10 : front < -10 && rear < -10;
    if (cleared) {
      at.rig.group.visible = false;
      state.activeTrains.splice(i, 1);
    }
  }

  if (state.phase === 'approaching' && state.activeTrains.length === 0 && !state.pendingPapasan) {
    state.phase = 'postpass';
    tr.passed = true;
    if (!state.observedOutside) {
      penalize(`no-observe-${tr.id}`, 10, `Tidak mengawasi ${tr.code} dari luar pos.`);
    }
    renderScheduleTable();
    world.whiteboard.draw(state.schedule);
    showToast(`${tr.code} aman melintas. Buka palang lalu catat di Buku Dinas.`, 'good');
  }
}

function tick(dt) {
  state.elapsed += dt;
  state.shiftMinutes += dt * 0.22;

  const canMoveGate = !state.gateJammed && (!state.blackout || state.batteryOn);
  if (canMoveGate) {
    const target = state.gateTargetOpen ? 1 : 0;
    if (state.gateOpen < target) state.gateOpen = Math.min(target, state.gateOpen + dt * 0.42);
    if (state.gateOpen > target) state.gateOpen = Math.max(target, state.gateOpen - dt * 0.42);
  } else if (state.gateJammed && state.gateOpen > 0.5) {
    state.gateOpen = Math.max(0.5, state.gateOpen - dt * 0.42);
  }
  world.setGateVisual(state.gateOpen, state.northSnapped);

  if (state.gateOpen < 0.5) {
    state.totalGateClosedSec += dt;
    if (state.activeTrains.length === 0 && !state.pendingPapasan) {
      state.idleGateClosedSec += dt;
      if (state.idleGateClosedSec > 25) {
        state.idleGateClosedSec = 0;
        penalize(`abuse-${Math.floor(state.elapsed / 30)}`, 5, 'Palang dibiarkan tertutup lama tanpa kereta.');
      }
    } else {
      state.idleGateClosedSec = 0;
    }
  } else {
    state.idleGateClosedSec = 0;
  }

  const isWarning = !state.gateTargetOpen || state.gateOpen < 0.9;
  world.setLights(isWarning, state.elapsed, state.blackout && !state.batteryOn);
  world.phoneLed.material.color.set(
    state.phoneRinging && Math.floor(state.elapsed * 4) % 2 === 0 ? '#ff3b30' : '#332222'
  );
  world.gateLed.material.color.set(
    state.gateJammed || state.northSnapped ? '#f2b90c' : state.gateTargetOpen ? '#2ecc71' : '#ff3b30'
  );
  world.alarmLed.material.color.set(
    (state.gateJammed || state.northSnapped) && Math.floor(state.elapsed * 5) % 2 === 0 ? '#ff2a1f' : '#3b1514'
  );
  world.batteryLed.material.color.set(
    state.blackout ? (state.batteryOn ? '#f2b90c' : '#ff2a1f') : '#2ecc71'
  );
  world.htLed.material.color.set(
    state.pendingAnomaly && !state.pendingAnomaly.reported && Math.floor(state.elapsed * 5) % 2 === 0 ? '#f2b90c' : '#223322'
  );

  const hasEast = state.activeTrains.some((t) => t.data.dir > 0) || (state.pendingPapasan && state.pendingPapasan.dir > 0);
  const hasWest = state.activeTrains.some((t) => t.data.dir < 0) || (state.pendingPapasan && state.pendingPapasan.dir < 0);
  world.trackEastLed.material.color.set(hasEast ? '#f2b90c' : '#253036');
  world.trackWestLed.material.color.set(hasWest ? '#f2b90c' : '#253036');

  if (state.pakOgahActive) {
    if (state.pakOgahCalmTimer > 0) {
      state.pakOgahCalmTimer -= dt;
      world.pakArm.rotation.z = 0;
    } else {
      world.pakArm.rotation.z = Math.sin(state.elapsed * 7) * 0.7;
    }
  }

  // Animate panicking becak driver waving arms so the stalled becak draws immediate visual attention
  if (state.becakActive) {
    world.becakArms[0].rotation.z = 0.7 + Math.sin(state.elapsed * 9) * 0.45;
    world.becakArms[1].rotation.z = -0.7 - Math.sin(state.elapsed * 9) * 0.45;
  }

  world.updateRain(dt, player.pos);
  world.animateSemboyan(state.elapsed);

  // Update spatial train diesel rumble & rail-joint clack from closest active train
  if (state.activeTrains.length > 0) {
    let closest = Infinity;
    let spd = 0;
    let approaching = true;
    for (const at of state.activeTrains) {
      if (at.stopped) continue;
      const midX = at.x - at.data.dir * (at.rig.length * 0.42);
      const distToConsist = Math.max(0, Math.abs(midX - player.pos.x) - at.rig.length * 0.48);
      if (distToConsist < closest) {
        closest = distToConsist;
        spd = at.data.speed;
        approaching = (player.pos.x - at.x) * at.data.dir > -6;
      }
    }
    sound.updateTrainAudio(closest, spd, approaching, dt);
  } else {
    sound.stopTrainAudio();
  }

  updatePlayerAndInteract(dt);
  updateTraffic(dt);
  updateTrainsAndSop(dt);
  updateHud();
}

let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (mode === 'playing') tick(dt);
  renderer.render(scene, camera);
}

function bindEvents() {
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  document.querySelectorAll('.shift-card').forEach((card) => {
    card.addEventListener('click', () => {
      selectedShift = card.getAttribute('data-shift');
      document.querySelectorAll('.shift-card').forEach((c) => {
        c.setAttribute('aria-pressed', String(c === card));
      });
    });
  });

  document.querySelectorAll('.gear-btn[data-gear]').forEach((btn) => {
    btn.addEventListener('click', () => toggleGear(btn.getAttribute('data-gear')));
  });
  $('btn-whistle').addEventListener('click', () => {
    if (mode === 'playing') blowWhistle();
  });
  ui.btnShout.addEventListener('click', performShout);
  ui.btnSalute.addEventListener('click', performTunjukSebut);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab' && mode === 'playing') {
      e.preventDefault();
      openScheduleDialog();
      return;
    }
    if (e.code === 'Escape' && mode === 'playing' && !ui.pauseDialog.open && !ui.scheduleDialog.open) {
      togglePause();
      return;
    }
    keys.add(e.code);
    if (mode !== 'playing' || e.repeat) return;
    if (e.code === 'KeyE' && state.nearTarget) {
      if (state.nearTarget.hold) {
        state.holdingAction = true;
        if (state.nearTarget.id === 'ht') sound.playHtKeyUp();
      } else interactTap(state.nearTarget.id);
    } else if (e.code === 'KeyF') blowWhistle();
    else if (e.code === 'KeyG') performShout();
    else if (e.code === 'KeyT') performTunjukSebut();
    else if (e.code === 'Digit1') toggleGear('cap');
    else if (e.code === 'Digit2') toggleGear('vest');
    else if (e.code === 'Digit3') toggleGear('raincoat');
    else if (e.code === 'Digit4') toggleGear('flashlight');
    else if (e.code === 'KeyQ') toggleGear('semboyan');
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyE') state.holdingAction = false;
  });
  window.addEventListener('blur', () => {
    keys.clear();
    state.holdingAction = false;
  });

  let mouseDragging = false;
  let dragDistance = 0;
  let lastMouseX = 0;
  let lastMouseY = 0;

  const tryPointerLock = () => {
    try {
      const p = renderer.domElement.requestPointerLock?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  };

  renderer.domElement.addEventListener('mousedown', (e) => {
    if (mode !== 'playing' || isTouchDevice) return;
    sound.unlock();
    mouseDragging = true;
    dragDistance = 0;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    if (state.nearTarget && state.nearTarget.hold) {
      state.holdingAction = true;
      if (state.nearTarget.id === 'ht') sound.playHtKeyUp();
    }
    if (!pointerLocked) {
      tryPointerLock();
    } else if (state.nearTarget && !state.nearTarget.hold) {
      interactTap(state.nearTarget.id);
    }
  });

  window.addEventListener('mouseup', () => {
    if (mouseDragging && !pointerLocked && dragDistance < 6 && mode === 'playing' && state.nearTarget && !state.nearTarget.hold) {
      interactTap(state.nearTarget.id);
    }
    mouseDragging = false;
    state.holdingAction = false;
  });

  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === renderer.domElement;
  });

  document.addEventListener('mousemove', (e) => {
    if (mode !== 'playing') return;
    if (pointerLocked) {
      player.yaw -= e.movementX * 0.0017;
      player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch - e.movementY * 0.0017));
    } else if (mouseDragging) {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      dragDistance += Math.hypot(dx, dy);
      player.yaw -= dx * 0.0025;
      player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch - dy * 0.0025));
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  });

  // Touch thumbstick & look
  const joyMax = 36;
  const updateJoy = (t) => {
    const rect = ui.joyZone.getBoundingClientRect();
    const dx = t.clientX - (rect.left + rect.width / 2);
    const dy = t.clientY - (rect.top + rect.height / 2);
    const clamped = Math.min(Math.hypot(dx, dy), joyMax);
    const angle = Math.atan2(dy, dx);
    const nx = Math.cos(angle) * clamped;
    const ny = Math.sin(angle) * clamped;
    touchMove.x = nx / joyMax;
    touchMove.y = ny / joyMax;
    ui.joyKnob.style.transform = `translate(${nx}px, ${ny}px)`;
  };
  ui.joyZone.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    touchMove.id = t.identifier;
    updateJoy(t);
  }, { passive: false });
  ui.joyZone.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touchMove.id) {
        e.preventDefault();
        updateJoy(t);
      }
    }
  }, { passive: false });
  const endJoy = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touchMove.id) {
        touchMove.id = null;
        touchMove.x = 0;
        touchMove.y = 0;
        ui.joyKnob.style.transform = 'translate(0px, 0px)';
      }
    }
  };
  ui.joyZone.addEventListener('touchend', endJoy);
  ui.joyZone.addEventListener('touchcancel', endJoy);

  ui.lookZone.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    touchLook.id = t.identifier;
    touchLook.x = t.clientX;
    touchLook.y = t.clientY;
  }, { passive: true });
  ui.lookZone.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touchLook.id && mode === 'playing') {
        e.preventDefault();
        player.yaw -= (t.clientX - touchLook.x) * 0.005;
        player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch - (t.clientY - touchLook.y) * 0.004));
        touchLook.x = t.clientX;
        touchLook.y = t.clientY;
      }
    }
  }, { passive: false });
  const endLook = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touchLook.id) touchLook.id = null;
    }
  };
  ui.lookZone.addEventListener('touchend', endLook);
  ui.lookZone.addEventListener('touchcancel', endLook);

  ui.touchInteract.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!state.nearTarget) return;
    if (state.nearTarget.hold) {
      state.holdingAction = true;
      if (state.nearTarget.id === 'ht') sound.playHtKeyUp();
    } else interactTap(state.nearTarget.id);
  });
  ui.touchInteract.addEventListener('pointerup', () => { state.holdingAction = false; });
  ui.touchInteract.addEventListener('pointercancel', () => { state.holdingAction = false; });

  const toggleMute = () => {
    sound.unlock();
    const nextMuted = !sound.muted;
    sound.setMuted(nextMuted);
    const label = nextMuted ? 'Suara: Mati' : 'Suara: Aktif';
    $('btn-sound').textContent = label;
    $('btn-sound').setAttribute('aria-pressed', String(nextMuted));
    $('mute-title-btn').textContent = label;
    $('mute-title-btn').setAttribute('aria-pressed', String(nextMuted));
    if (!nextMuted && mode === 'playing') sound.setAmbience(state.atmosphere);
  };

  document.querySelectorAll('[data-vol-range]').forEach((el) => {
    el.addEventListener('input', () => {
      sound.unlock();
      sound.setVolume(Number(el.value) / 100);
      syncAudioControls();
      saveAudioPrefs();
    });
  });

  document.querySelectorAll('[data-siren-select]').forEach((el) => {
    el.addEventListener('change', () => {
      sound.unlock();
      sound.setSirenMode(el.value);
      syncAudioControls();
      saveAudioPrefs();
      sound.playClick();
    });
  });

  $('mute-title-btn').addEventListener('click', toggleMute);
  $('btn-sound').addEventListener('click', toggleMute);
  $('btn-schedule').addEventListener('click', openScheduleDialog);
  $('schedule-close').addEventListener('click', closeScheduleDialog);
  $('btn-pause').addEventListener('click', togglePause);
  $('resume-btn').addEventListener('click', togglePause);
  $('end-shift-btn').addEventListener('click', () => {
    if (ui.pauseDialog.open) ui.pauseDialog.close();
    finishShift();
  });
  $('menu-pause-btn').addEventListener('click', returnToMenu);
  $('menu-result-btn').addEventListener('click', returnToMenu);
  $('retry-btn').addEventListener('click', () => location.reload());

  const startShift = () => {
    sound.unlock();
    resetState(selectedShift);
    ui.title.hidden = true;
    ui.hud.hidden = false;
    ui.touchLayer.hidden = !isTouchDevice;
    if (ui.pauseDialog.open) ui.pauseDialog.close();
    if (ui.resultDialog.open) ui.resultDialog.close();
    mode = 'playing';
    if (!isTouchDevice) tryPointerLock();
  };

  $('start-btn').addEventListener('click', startShift);
  $('restart-pause-btn').addEventListener('click', startShift);
  $('replay-btn').addEventListener('click', startShift);

  ui.scheduleDialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeScheduleDialog();
  });
  ui.pauseDialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    togglePause();
  });
}

function init() {
  try {
    ui.loadingBar.style.width = '40%';
    renderer = new THREE.WebGLRenderer({ canvas: $('scene-canvas'), antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 260);
    const prefs = loadAudioPrefs();
    if (typeof prefs.volume === 'number') sound.setVolume(prefs.volume / 100);
    if (prefs.sirenMode) sound.setSirenMode(prefs.sirenMode);
    syncAudioControls();
    world = buildWorld(scene, camera, buildShiftSchedule('pagi'));
    resetState('pagi');
    renderBestBadges();
    bindEvents();

    ui.loadingBar.style.width = '100%';
    ui.loading.hidden = true;
    ui.title.hidden = false;
    mode = 'title';
    requestAnimationFrame(loop);
  } catch (err) {
    ui.loading.hidden = true;
    ui.errorText.textContent = `Gagal memulai tampilan 3D: ${err.message}`;
    ui.error.hidden = false;
  }
}

init();
