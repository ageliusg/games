// Pure MotoGP track, bike parts, electronics, skill tree, and spline geometry data (Node + Browser compatible)

export const TIRE_COMPOUNDS = {
  soft: {
    id: 'soft',
    name: 'Soft',
    color: '#ef4444',
    gripMult: 1.15,
    wetGripMult: 0.62,
    wearRate: 1.55,
    heatRate: 1.35,
    optimalMin: 80,
    optimalMax: 112
  },
  medium: {
    id: 'medium',
    name: 'Medium',
    color: '#eab308',
    gripMult: 1.0,
    wetGripMult: 0.60,
    wearRate: 1.0,
    heatRate: 1.0,
    optimalMin: 75,
    optimalMax: 110
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    color: '#e2e8f0',
    gripMult: 0.91,
    wetGripMult: 0.58,
    wearRate: 0.62,
    heatRate: 0.78,
    optimalMin: 70,
    optimalMax: 115
  },
  wet: {
    id: 'wet',
    name: 'Wet',
    color: '#38bdf8',
    gripMult: 0.82,
    wetGripMult: 1.16,
    wearRate: 0.85,
    dryWearMult: 2.3,
    heatRate: 0.75,
    dryHeatMult: 1.75,
    optimalMin: 55,
    optimalMax: 90
  }
};

export const WEATHER_MODES = {
  dry: { id: 'dry', name: 'DRY', trackGrip: 1.0, rainIntensity: 0, coolMult: 1.0 },
  damp: { id: 'damp', name: 'DAMP', trackGrip: 0.88, rainIntensity: 0.3, coolMult: 1.25 },
  wet: { id: 'wet', name: 'WET RAIN', trackGrip: 0.76, rainIntensity: 1.0, coolMult: 1.55 }
};

export const POWER_MAPS = {
  quali: { id: 'quali', name: 'MAP 1: QUALI', torqueMult: 1.06, fuelMult: 1.20, color: '#ef4444' },
  race: { id: 'race', name: 'MAP 2: RACE', torqueMult: 1.00, fuelMult: 1.00, color: '#38bdf8' },
  eco: { id: 'eco', name: 'MAP 3: ECO', torqueMult: 0.86, fuelMult: 0.75, color: '#22c55e' }
};

export const RACE_MODES = {
  sprint: { id: 'sprint', name: 'SPRINT', lapMult: 0.5, rewardMult: 0.72 },
  gp: { id: 'gp', name: 'GRAND PRIX', lapMult: 1.0, rewardMult: 1.0 }
};

export const AI_DIFFICULTIES = {
  rookie: { id: 'rookie', name: 'ROOKIE', paceMult: 0.84, cornerMult: 0.86, brakeMult: 0.85, rewardMult: 1.0 },
  pro: { id: 'pro', name: 'PRO', paceMult: 1.0, cornerMult: 1.02, brakeMult: 1.0, rewardMult: 1.2 },
  alien: { id: 'alien', name: 'ALIEN', paceMult: 1.11, cornerMult: 1.13, brakeMult: 1.15, rewardMult: 1.5 }
};

export const BASE_GEAR_RATIOS = [2.65, 2.02, 1.62, 1.35, 1.15, 1.01];
export const BASE_FINAL_DRIVE = 2.68;

export const PARTS_CATALOG = {
  engine: [
    { id: 'eng_0', tier: 0, name: 'Satellite 1000cc V4', levelReq: 1, cost: 0, peakTorque: 122, redlineRpm: 14800, engineBrake: 0.85 },
    { id: 'eng_1', tier: 1, name: 'Independent Spec V4', levelReq: 1, cost: 1200, peakTorque: 138, redlineRpm: 15500, engineBrake: 0.95 },
    { id: 'eng_2', tier: 2, name: 'Factory Evo Desmo', levelReq: 3, cost: 3400, peakTorque: 156, redlineRpm: 16300, engineBrake: 1.05 },
    { id: 'eng_3', tier: 3, name: 'Prototype GP26 V4', levelReq: 5, cost: 7500, peakTorque: 174, redlineRpm: 17000, engineBrake: 1.15 }
  ],
  transmission: [
    { id: 'trn_0', tier: 0, name: 'Quickshifter 6-Speed', levelReq: 1, cost: 0, shiftTime: 0.14, tunableGears: false },
    { id: 'trn_1', tier: 1, name: 'Cassette Close-Ratio', levelReq: 2, cost: 1100, shiftTime: 0.09, tunableGears: true },
    { id: 'trn_2', tier: 2, name: 'Seamless-Shift GP', levelReq: 4, cost: 3000, shiftTime: 0.04, tunableGears: true },
    { id: 'trn_3', tier: 3, name: 'Factory Seamless Carbon', levelReq: 6, cost: 6400, shiftTime: 0.015, tunableGears: true }
  ],
  chassis: [
    { id: 'chs_0', tier: 0, name: 'Twin-Spar Alloy Frame', levelReq: 1, cost: 0, mass: 168, leanSpeed: 3.6, kerbStability: 0.88 },
    { id: 'chs_1', tier: 1, name: 'Ohlins Factory Forks', levelReq: 2, cost: 1000, mass: 164, leanSpeed: 4.1, kerbStability: 0.94 },
    { id: 'chs_2', tier: 2, name: 'Carbon Swingarm Spec', levelReq: 3, cost: 2900, mass: 160, leanSpeed: 4.6, kerbStability: 1.00 },
    { id: 'chs_3', tier: 3, name: 'Prototype Carbon Chassis', levelReq: 5, cost: 6100, mass: 157, leanSpeed: 5.2, kerbStability: 1.08 }
  ],
  aero: [
    { id: 'aer_0', tier: 0, name: 'Standard Fairing', levelReq: 1, cost: 0, downforce: 0.25, dragCoeff: 0.31, hasRideHeight: false, tuckDragBonus: 0.16 },
    { id: 'aer_1', tier: 1, name: 'Bi-Plane Front Winglets', levelReq: 2, cost: 1050, downforce: 0.45, dragCoeff: 0.30, hasRideHeight: false, tuckDragBonus: 0.19 },
    { id: 'aer_2', tier: 2, name: 'Ground-Effect + Holeshot', levelReq: 4, cost: 2950, downforce: 0.68, dragCoeff: 0.285, hasRideHeight: true, tuckDragBonus: 0.22 },
    { id: 'aer_3', tier: 3, name: 'Full GP26 Ride-Height Aero', levelReq: 6, cost: 6300, downforce: 0.92, dragCoeff: 0.27, hasRideHeight: true, tuckDragBonus: 0.25 }
  ],
  brakes: [
    { id: 'brk_0', tier: 0, name: '320mm Steel Rotors', levelReq: 1, cost: 0, baseGrip: 1.18, brakeForce: 3400, coolingRate: 1.0 },
    { id: 'brk_1', tier: 1, name: '340mm Carbon-Brembo', levelReq: 2, cost: 950, baseGrip: 1.28, brakeForce: 4000, coolingRate: 1.15 },
    { id: 'brk_2', tier: 2, name: 'Finned GP4 Carbon Kit', levelReq: 4, cost: 2800, baseGrip: 1.38, brakeForce: 4600, coolingRate: 1.30 },
    { id: 'brk_3', tier: 3, name: '355mm Factory Carbon', levelReq: 6, cost: 5900, baseGrip: 1.48, brakeForce: 5200, coolingRate: 1.45 }
  ]
};

export const SKILLS_CATALOG = [
  {
    id: 'lean_mastery',
    name: 'Lean Mastery',
    maxRank: 3,
    desc: 'Increases lean transition agility and max safe lean angle by 6% per rank.'
  },
  {
    id: 'trail_braking',
    name: 'Apex Trail-Braking',
    maxRank: 3,
    desc: 'Boosts combined braking and cornering grip by 8% per rank.'
  },
  {
    id: 'tire_whisperer',
    name: 'Tire Whisperer',
    maxRank: 3,
    desc: 'Reduces tire wear under high lean load by 10% per rank.'
  },
  {
    id: 'holeshot_launch',
    name: 'Holeshot Launch',
    maxRank: 3,
    desc: 'Improves launch traction and anti-wheelie stability by 10% per rank.'
  },
  {
    id: 'slipstream_master',
    name: 'Slipstream Mastery',
    maxRank: 3,
    desc: 'Increases aerodynamic draft speed bonus on straights by 15% per rank.'
  }
];

export const AI_PROFILES = [
  { id: 'ai_1', name: 'F. Bellini', color: '#ef4444', skill: 0.99, aggression: 0.86 },
  { id: 'ai_2', name: 'M. Vasquez', color: '#38bdf8', skill: 0.96, aggression: 0.82 },
  { id: 'ai_3', name: 'J. Navarro', color: '#a855f7', skill: 0.93, aggression: 0.74 },
  { id: 'ai_4', name: 'L. Moreau', color: '#22c55e', skill: 0.90, aggression: 0.68 },
  { id: 'ai_5', name: 'P. Morales', color: '#f97316', skill: 0.87, aggression: 0.76 }
];

export const TRACKS = [
  {
    id: 'lusail_sprintway',
    name: 'Lusail Sprintway',
    levelReq: 1,
    laps: 8,
    width: 17,
    basePurse: 1800,
    xpBase: 220,
    pitStartT: 0.835,
    pitEndT: 0.975,
    pitSide: -1,
    points: [
      [150, 0],
      [255, 20],
      [275, 110],
      [195, 170],
      [95, 130],
      [5, 185],
      [-115, 175],
      [-180, 95],
      [-155, 15],
      [-80, 0],
      [25, 0]
    ]
  },
  {
    id: 'tuscany_gp',
    name: 'Tuscany Hills GP',
    levelReq: 3,
    laps: 10,
    width: 17,
    basePurse: 3600,
    xpBase: 380,
    pitStartT: 0.84,
    pitEndT: 0.975,
    pitSide: -1,
    points: [
      [205, 0],
      [310, 20],
      [330, 125],
      [245, 205],
      [155, 135],
      [85, 225],
      [-40, 260],
      [-150, 210],
      [-190, 125],
      [-265, 145],
      [-285, 45],
      [-195, 0],
      [-60, 0],
      [75, 0]
    ]
  },
  {
    id: 'sepang_gp',
    name: 'Sepang International',
    levelReq: 6,
    laps: 12,
    width: 18,
    basePurse: 6800,
    xpBase: 620,
    pitStartT: 0.84,
    pitEndT: 0.975,
    pitSide: -1,
    points: [
      [265, 0],
      [395, 25],
      [425, 145],
      [340, 265],
      [205, 275],
      [125, 190],
      [25, 240],
      [-80, 315],
      [-220, 285],
      [-300, 180],
      [-265, 60],
      [-175, 0],
      [-35, 0],
      [115, 0]
    ]
  }
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
  ];
}

export function buildTrackSpline(track, sampleCount = 480) {
  const pts = track.points;
  const n = pts.length;
  const samples = [];
  let totalLength = 0;

  for (let i = 0; i < sampleCount; i++) {
    const u = (i / sampleCount) * n;
    const seg = Math.floor(u) % n;
    const localT = u - Math.floor(u);

    const p0 = pts[(seg - 1 + n) % n];
    const p1 = pts[seg];
    const p2 = pts[(seg + 1) % n];
    const p3 = pts[(seg + 2) % n];

    const [x, z] = catmullRom(p0, p1, p2, p3, localT);
    samples.push({ x, z, tx: 0, tz: 1, nx: 1, nz: 0, curvature: 0, s: 0, t: i / sampleCount });
  }

  for (let i = 0; i < sampleCount; i++) {
    const prev = samples[(i - 1 + sampleCount) % sampleCount];
    const curr = samples[i];
    const next = samples[(i + 1) % sampleCount];

    if (i > 0) {
      totalLength += Math.hypot(curr.x - prev.x, curr.z - prev.z);
    }
    curr.s = totalLength;

    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    curr.tx = dx / len;
    curr.tz = dz / len;
    curr.nx = -curr.tz;
    curr.nz = curr.tx;
  }

  const last = samples[sampleCount - 1];
  const first = samples[0];
  totalLength += Math.hypot(first.x - last.x, first.z - last.z);

  for (let i = 0; i < sampleCount; i++) {
    const prev = samples[(i - 2 + sampleCount) % sampleCount];
    const curr = samples[i];
    const next = samples[(i + 2) % sampleCount];
    const cross = prev.tx * next.tz - prev.tz * next.tx;
    const ds = Math.hypot(next.x - prev.x, next.z - prev.z) || 1;
    curr.curvature = Math.abs(cross) / ds;
    curr.signedCurvature = cross / ds;
  }

  return {
    ...track,
    samples,
    sampleCount,
    totalLength
  };
}

export function projectToTrack(spline, x, z, hintIdx = -1) {
  const { samples, sampleCount } = spline;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIdx >= 0 && hintIdx < sampleCount) {
    const window = 32;
    for (let offset = -window; offset <= window; offset++) {
      const idx = (hintIdx + offset + sampleCount) % sampleCount;
      const dx = x - samples[idx].x;
      const dz = z - samples[idx].z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }
    if (bestDistSq < 900) {
      const s = samples[bestIdx];
      const lateral = (x - s.x) * s.nx + (z - s.z) * s.nz;
      return { idx: bestIdx, sample: s, lateral, distSq: bestDistSq };
    }
  }

  for (let i = 0; i < sampleCount; i++) {
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }

  const s = samples[bestIdx];
  const lateral = (x - s.x) * s.nx + (z - s.z) * s.nz;
  return { idx: bestIdx, sample: s, lateral, distSq: bestDistSq };
}
