import {
  AI_DIFFICULTIES,
  BASE_FINAL_DRIVE,
  BASE_GEAR_RATIOS,
  PARTS_CATALOG,
  RACE_MODES,
  SKILLS_CATALOG
} from './data.js';

export const SAVE_KEY = 'moto_apex_save_v1';

export function xpForNextLevel(level) {
  return Math.floor(200 * Math.pow(1.38, level - 1));
}

export function createDefaultProfile() {
  return {
    cash: 900,
    xp: 0,
    level: 1,
    skillPoints: 0,
    hasSeenGuide: false,
    assistMode: true,
    autoShift: true,
    steerSensitivity: 1.0,
    raceMode: 'sprint',
    aiDifficulty: 'pro',
    weatherMode: 'dry', // dry | wet | dynamic
    startCompound: 'medium',
    ownedParts: ['eng_0', 'trn_0', 'chs_0', 'aer_0', 'brk_0'],
    equippedParts: {
      engine: 'eng_0',
      transmission: 'trn_0',
      chassis: 'chs_0',
      aero: 'aer_0',
      brakes: 'brk_0'
    },
    gearTuning: {
      finalDrive: BASE_FINAL_DRIVE,
      ratios: [...BASE_GEAR_RATIOS]
    },
    electronics: {
      tcLevel: 3,
      awLevel: 2,
      ebLevel: 2,
      powerMap: 'race'
    },
    skills: {
      lean_mastery: 0,
      trail_braking: 0,
      tire_whisperer: 0,
      holeshot_launch: 0,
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
      electronics: { ...base.electronics, ...(parsed.electronics || {}) },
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

export function awardRaceRewards(profile, { track, raceMode = 'gp', aiDifficulty = 'pro', position, gotFastestLap, penaltyTime = 0, bestLapTime }) {
  const mode = RACE_MODES[raceMode] || RACE_MODES.gp;
  const diff = AI_DIFFICULTIES[aiDifficulty] || AI_DIFFICULTIES.pro;
  const posMults = [1.0, 0.72, 0.54, 0.40, 0.30, 0.22];
  const posMult = posMults[Math.min(posMults.length - 1, Math.max(0, position - 1))];

  const rewardScale = mode.rewardMult * diff.rewardMult;
  const baseCash = Math.round(track.basePurse * rewardScale * posMult);
  const fastestBonus = gotFastestLap ? Math.round(track.basePurse * diff.rewardMult * 0.16) : 0;
  const cleanBonus = penaltyTime === 0 ? Math.round(track.basePurse * diff.rewardMult * 0.12) : 0;
  const totalCash = baseCash + fastestBonus + cleanBonus;

  const baseXp = Math.round(track.xpBase * rewardScale * (0.45 + posMult * 0.75));
  const totalXp = baseXp + (gotFastestLap ? 45 : 0) + (penaltyTime === 0 ? 30 : 0);

  profile.cash += totalCash;
  profile.xp += totalXp;

  let levelsGained = 0;
  while (profile.xp >= xpForNextLevel(profile.level)) {
    profile.xp -= xpForNextLevel(profile.level);
    profile.level += 1;
    profile.skillPoints += 1;
    levelsGained += 1;
  }

  if (bestLapTime !== null && bestLapTime !== undefined) {
    const prevBest = profile.trackRecords[track.id];
    if (!prevBest || bestLapTime < prevBest) {
      profile.trackRecords[track.id] = bestLapTime;
    }
  }

  return {
    baseCash,
    fastestBonus,
    cleanBonus,
    totalCash,
    totalXp,
    levelsGained
  };
}
