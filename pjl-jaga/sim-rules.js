export const BEST_STORAGE_KEY = 'pjl_jaga_best_v1';

export function buildShiftSchedule(shiftId) {
  if (shiftId === 'pagi') {
    return [
      { id: 1, code: 'KA 101', name: 'Matarmaja', timeLabel: '06:03', dir: 1, trackZ: 2.2, speed: 17, leadSec: 23, gapSec: 4, event: 'terobos' },
      { id: 2, code: 'KA 102', name: 'Argo Wilis', timeLabel: '06:08', dir: -1, trackZ: -2.2, speed: 20, leadSec: 24, gapSec: 10, event: 'pak_ogah' },
      { id: 3, code: 'KA 104', name: 'Batal Dinas', timeLabel: '06:12', dir: 1, trackZ: 2.2, speed: 18, leadSec: 20, gapSec: 9, cancelled: true },
      { id: 4, code: 'KA 105', name: 'KRL Solo', timeLabel: '06:16', dir: 1, trackZ: 2.2, speed: 19, leadSec: 23, gapSec: 10, papasan: { code: 'KA 106', name: 'Taksaka', dir: -1, trackZ: -2.2, speed: 21, delaySec: 11 } },
      { id: 5, code: 'KA 214', name: 'Barang', timeLabel: '06:22', dir: -1, trackZ: -2.2, speed: 15, leadSec: 24, gapSec: 10, anomaly: 'as_panas' },
    ];
  }
  if (shiftId === 'sore') {
    return [
      { id: 1, code: 'KA 112', name: 'Fajar Utama', timeLabel: '16:33', dir: 1, trackZ: 2.2, speed: 18, leadSec: 24, gapSec: 4, event: 'terobos' },
      { id: 2, code: 'KA 115', name: 'Gajayana', timeLabel: '16:39', dir: -1, trackZ: -2.2, speed: 20, leadSec: 26, gapSec: 10, event: 'blackout' },
      { id: 3, code: 'KA 118', name: 'KRL Jogja', timeLabel: '16:45', dir: 1, trackZ: 2.2, speed: 19, leadSec: 26, gapSec: 11, event: 'truck_snap' },
      { id: 4, code: 'KA 121', name: 'Lodaya', timeLabel: '16:52', dir: -1, trackZ: -2.2, speed: 18, leadSec: 28, gapSec: 11, event: 'ambulance', anomaly: 'as_panas' },
      { id: 5, code: 'KA 124', name: 'Sancaka', timeLabel: '16:59', dir: 1, trackZ: 2.2, speed: 20, leadSec: 25, gapSec: 10, event: 'gate_jam' },
      { id: 6, code: 'KA 220', name: 'Logistik', timeLabel: '17:06', dir: -1, trackZ: -2.2, speed: 15, leadSec: 24, gapSec: 10, event: 'pak_ogah' },
    ];
  }
  if (shiftId === 'malam') {
    return [
      { id: 1, code: 'KA 71', name: 'Bima', timeLabel: '21:33', dir: 1, trackZ: 2.2, speed: 19, leadSec: 24, gapSec: 4, event: 'terobos' },
      { id: 2, code: 'KLB 901', name: 'Inspeksi', timeLabel: '21:39', dir: -1, trackZ: -2.2, speed: 20, leadSec: 24, gapSec: 10, klb: true },
      { id: 3, code: 'KA 74', name: 'Turangga', timeLabel: '21:46', dir: 1, trackZ: 2.2, speed: 17, leadSec: 34, gapSec: 11, event: 'becak' },
      { id: 4, code: 'KA 77', name: 'Malabar', timeLabel: '21:54', dir: -1, trackZ: -2.2, speed: 20, leadSec: 25, gapSec: 11, anomaly: 'no_s21', papasan: { code: 'KA 78', name: 'Kertanegara', dir: 1, trackZ: 2.2, speed: 19, delaySec: 12 } },
      { id: 5, code: 'KA 81', name: 'Mutiara', timeLabel: '22:02', dir: 1, trackZ: 2.2, speed: 18, leadSec: 27, gapSec: 11, event: 'blackout' },
      { id: 6, code: 'KA 230', name: 'Petikemas', timeLabel: '22:10', dir: -1, trackZ: -2.2, speed: 15, leadSec: 25, gapSec: 10, event: 'gate_jam', anomaly: 'as_panas' },
    ];
  }
  return [createEndlessTrain(1, 360)];
}

export function createEndlessTrain(seq, startMin) {
  const dir = seq % 2 === 1 ? 1 : -1;
  const names = ['Argo', 'Sancaka', 'Lodaya', 'KRL', 'Barang', 'Taksaka'];
  const events = ['terobos', 'pak_ogah', 'ambulance', 'becak', 'blackout', 'gate_jam', 'truck_snap'];
  const isKlb = seq > 1 && seq % 5 === 0;
  const isCancelled = seq > 2 && seq % 7 === 0;
  const mins = (startMin + seq * 5) % 1440;
  const timeLabel = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  const event = isKlb || isCancelled ? null : events[seq % events.length];
  const train = {
    id: seq,
    code: isKlb ? `KLB ${900 + seq}` : `KA ${300 + seq}`,
    name: isKlb ? 'Darurat' : names[seq % names.length],
    timeLabel,
    dir,
    trackZ: dir > 0 ? 2.2 : -2.2,
    speed: Math.min(23, 17 + Math.floor(seq / 3)),
    leadSec: event === 'becak' ? 34 : 25,
    gapSec: seq === 1 ? 4 : 9,
    klb: isKlb,
    cancelled: isCancelled,
    event,
    anomaly: !isCancelled && seq % 3 === 0 ? (seq % 2 === 0 ? 'no_s21' : 'as_panas') : null,
  };
  if (!isCancelled && seq > 2 && seq % 4 === 0) {
    train.papasan = {
      code: `KA ${400 + seq}`,
      name: 'Susulan',
      dir: -dir,
      trackZ: dir > 0 ? -2.2 : 2.2,
      speed: 20,
      delaySec: 11,
    };
  }
  return train;
}

// Semboyan 55 Genta beat codes: 1=Timur, 2=Barat, 4=Pembatalan, 8=Bahaya/KLB
export function getGentaBeats(train) {
  if (train.cancelled) return 4;
  if (train.klb) return 8;
  return train.dir > 0 ? 1 : 2;
}

// Stubborn terobos motorbike response: escalates across 3 whistles or immediate shout
export function evaluateTerobosResponse(whistleCount, usedShout) {
  if (usedShout) return 'retreat';
  if (whistleCount >= 3) return 'ready_shout';
  if (whistleCount === 2) return 'warn2';
  return 'warn1';
}

// Live becak Z position check prevents phantom collisions once pushed clear of track
export function isBecakInTrainPath(liveBecakZ, trackZ) {
  return Math.abs(liveBecakZ - trackZ) < 1.95;
}

export function isSemboyan3DarkMode(atmosphere, blackout) {
  return atmosphere === 'malam' || Boolean(blackout);
}

export function computeActionSpeedMultiplier(isRaining, isOutside, wearingRaincoat, fatigue = 0) {
  const rainMult = isRaining && isOutside && !wearingRaincoat ? 0.7 : 1.0;
  const fatigueMult = fatigue >= 0.65 ? 0.85 : 1.0;
  return Number((rainMult * fatigueMult).toFixed(3));
}

export function computeWhistleRange(wearingCap) {
  return wearingCap ? 16 : 9;
}

export function computeCollisionScore(currentScore) {
  return Math.max(0, currentScore - 50);
}

export function computeGrade(score) {
  if (score >= 90) return 'Petugas Teladan';
  if (score >= 75) return 'Dinas Baik';
  if (score >= 60) return 'Cukup';
  return 'Perlu Evaluasi';
}
