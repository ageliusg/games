import {
  BASE_FINAL_DRIVE,
  BASE_GEAR_RATIOS,
  PARTS_CATALOG,
  SKILLS_CATALOG
} from './data.js';

export const SAVE_KEY = 'apex_sim_save_v1';

export function xpForNextLevel(level) {
  return Math.floor(200 * Math.pow(1.38, level - 1));
}

export function createDefaultProfile() {
  return {
    cash: 800,
    xp: 0,
    level: 1,
    skillPoints: 0,
    autoShift: false,
    steerSensitivity: 0.65,
    hasSeenOnboarding: false,
    ownedParts: ['eng_0', 'trn_0', 'tir_0', 'aer_0', 'fue_0'],
    equippedParts: {
      engine: 'eng_0',
      transmission: 'trn_0',
      tires: 'tir_0',
      aero: 'aer_0',
      fuel: 'fue_0'
    },
    gearTuning: {
      finalDrive: BASE_FINAL_DRIVE,
      ratios: [...BASE_GEAR_RATIOS]
    },
    aeroTuning: {
      wingAngle: 0.5,
      brakeBias: 0.55
    },
    skills: {
      tire_whisperer: 0,
      fuel_saver: 0,
      quick_shift: 0,
      trail_braking: 0,
      slipstream_master: 0
    },
    trackRecords: {}
  };
}

export function loadProfile(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const base = createDefaultProfile();
  if (!storage) return base;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    return {
      ...base,
      ...parsed,
      equippedParts: { ...base.equippedParts, ...(parsed.equippedParts || {}) },
      gearTuning: {
        finalDrive: parsed.gearTuning?.finalDrive || base.gearTuning.finalDrive,
        ratios: Array.isArray(parsed.gearTuning?.ratios) && parsed.gearTuning.ratios.length === 6
          ? parsed.gearTuning.ratios
          : [...base.gearTuning.ratios]
      },
      aeroTuning: {
        wingAngle: parsed.aeroTuning?.wingAngle ?? base.aeroTuning.wingAngle,
        brakeBias: parsed.aeroTuning?.brakeBias ?? base.aeroTuning.brakeBias
      },
      skills: { ...base.skills, ...(parsed.skills || {}) },
      trackRecords: { ...(parsed.trackRecords || {}) }
    };
  } catch {
    return base;
  }
}

export function saveProfile(profile, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore quota errors in private browsing
  }
}

export function buyPart(profile, category, partId) {
  const catalog = PARTS_CATALOG[category];
  if (!catalog) return { ok: false, reason: 'Invalid category' };
  const part = catalog.find((p) => p.id === partId);
  if (!part) return { ok: false, reason: 'Part not found' };
  if (profile.ownedParts.includes(partId)) return { ok: false, reason: 'Already owned' };
  if (profile.level < part.levelReq) return { ok: false, reason: `Requires Level ${part.levelReq}` };
  if (profile.cash < part.cost) return { ok: false, reason: 'Insufficient cash' };

  profile.cash -= part.cost;
  profile.ownedParts.push(partId);
  profile.equippedParts[category] = partId;
  return { ok: true, part };
}

export function equipPart(profile, category, partId) {
  if (!profile.ownedParts.includes(partId)) return { ok: false, reason: 'Not owned' };
  profile.equippedParts[category] = partId;
  return { ok: true };
}

export function upgradeSkill(profile, skillId) {
  const skill = SKILLS_CATALOG.find((s) => s.id === skillId);
  if (!skill) return { ok: false, reason: 'Skill not found' };
  const current = profile.skills[skillId] || 0;
  if (current >= skill.maxRank) return { ok: false, reason: 'Max rank reached' };
  if (profile.skillPoints < 1) return { ok: false, reason: 'No skill points available' };

  profile.skillPoints -= 1;
  profile.skills[skillId] = current + 1;
  return { ok: true, rank: current + 1 };
}

export function awardRaceRewards(profile, { track, position, gotFastestLap, wallHits, bestLapTime }) {
  const posMults = [1.0, 0.72, 0.52, 0.36, 0.25, 0.18];
  const mult = posMults[Math.min(posMults.length - 1, Math.max(0, position - 1))];

  const purse = Math.round(track.basePurse * mult);
  const fastestBonus = gotFastestLap ? Math.round(track.basePurse * 0.2) : 0;
  const cleanBonus = wallHits <= 2 ? Math.round(track.basePurse * 0.15) : 0;
  const totalCash = purse + fastestBonus + cleanBonus;

  const xpEarned = Math.round(track.xpBase * (0.4 + mult * 0.8) + (gotFastestLap ? 35 : 0));

  profile.cash += totalCash;
  profile.xp += xpEarned;

  let levelsGained = 0;
  while (profile.xp >= xpForNextLevel(profile.level)) {
    profile.xp -= xpForNextLevel(profile.level);
    profile.level += 1;
    profile.skillPoints += 1;
    levelsGained += 1;
  }

  if (bestLapTime !== null) {
    const prev = profile.trackRecords[track.id];
    if (!prev || bestLapTime < prev.bestLap) {
      profile.trackRecords[track.id] = {
        bestLap: bestLapTime,
        bestPos: prev ? Math.min(prev.bestPos, position) : position
      };
    } else if (position < prev.bestPos) {
      prev.bestPos = position;
    }
  }

  return {
    purse,
    fastestBonus,
    cleanBonus,
    totalCash,
    xpEarned,
    levelsGained
  };
}
