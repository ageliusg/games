// Pure track, car parts, skill tree, and spline geometry data (Node + Browser compatible)

export const WEATHER_STATES = {
  dry: { id: 'dry', label: 'SUNNY', targetWetness: 0.0, ambientTemp: 28, rainRate: 0 },
  overcast: { id: 'overcast', label: 'OVERCAST', targetWetness: 0.05, ambientTemp: 22, rainRate: 0 },
  rain: { id: 'rain', label: 'RAIN', targetWetness: 0.62, ambientTemp: 17, rainRate: 0.55 },
  heavy_rain: { id: 'heavy_rain', label: 'STORM', targetWetness: 1.0, ambientTemp: 14, rainRate: 1.0 }
};

export const TIRE_COMPOUNDS = {
  soft: {
    id: 'soft',
    name: 'Soft',
    color: '#ef4444',
    gripMult: 1.14,
    wearRate: 1.55,
    heatRate: 1.35,
    optimalMin: 75,
    optimalMax: 105,
    isWetTire: false,
    wetGripDrop: 0.58
  },
  medium: {
    id: 'medium',
    name: 'Medium',
    color: '#eab308',
    gripMult: 1.0,
    wearRate: 1.0,
    heatRate: 1.0,
    optimalMin: 70,
    optimalMax: 105,
    isWetTire: false,
    wetGripDrop: 0.52
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    color: '#e2e8f0',
    gripMult: 0.91,
    wearRate: 0.62,
    heatRate: 0.78,
    optimalMin: 65,
    optimalMax: 110,
    isWetTire: false,
    wetGripDrop: 0.48
  },
  inter: {
    id: 'inter',
    name: 'Inter',
    color: '#22c55e',
    gripMult: 0.96,
    wearRate: 1.05,
    heatRate: 1.1,
    optimalMin: 55,
    optimalMax: 90,
    isWetTire: true,
    idealWetMin: 0.2,
    idealWetMax: 0.72
  },
  wet: {
    id: 'wet',
    name: 'Wet',
    color: '#3b82f6',
    gripMult: 0.90,
    wearRate: 0.95,
    heatRate: 0.95,
    optimalMin: 45,
    optimalMax: 85,
    isWetTire: true,
    idealWetMin: 0.58,
    idealWetMax: 1.0
  }
};

export const BASE_GEAR_RATIOS = [3.35, 2.22, 1.56, 1.18, 0.94, 0.78];
export const BASE_FINAL_DRIVE = 3.73;

export const PARTS_CATALOG = {
  engine: [
    { id: 'eng_0', tier: 0, name: 'Stock 2.0L NA', levelReq: 1, cost: 0, peakTorque: 260, redlineRpm: 7200 },
    { id: 'eng_1', tier: 1, name: 'Sport Intake & Exhaust', levelReq: 1, cost: 1200, peakTorque: 320, redlineRpm: 7600 },
    { id: 'eng_2', tier: 2, name: 'Twin-Scroll Turbo', levelReq: 3, cost: 3400, peakTorque: 410, redlineRpm: 8200 },
    { id: 'eng_3', tier: 3, name: 'GT3 Spec V8', levelReq: 5, cost: 7500, peakTorque: 520, redlineRpm: 8800 }
  ],
  transmission: [
    { id: 'trn_0', tier: 0, name: '5-Speed Synchro', levelReq: 1, cost: 0, shiftTime: 0.24, tunableGears: false },
    { id: 'trn_1', tier: 1, name: 'Close-Ratio 6-Speed', levelReq: 2, cost: 1100, shiftTime: 0.16, tunableGears: true },
    { id: 'trn_2', tier: 2, name: 'Dog-Box Sequential', levelReq: 4, cost: 3000, shiftTime: 0.10, tunableGears: true },
    { id: 'trn_3', tier: 3, name: 'Paddle-Shift Carbon', levelReq: 6, cost: 6400, shiftTime: 0.055, tunableGears: true }
  ],
  tires: [
    { id: 'tir_0', tier: 0, name: 'Street Sport Brakes', levelReq: 1, cost: 0, baseGrip: 1.15, brakeForce: 11500, coolingRate: 1.0 },
    { id: 'tir_1', tier: 1, name: 'Slotted Rotors & Hubs', levelReq: 2, cost: 950, baseGrip: 1.26, brakeForce: 13800, coolingRate: 1.15 },
    { id: 'tir_2', tier: 2, name: 'Carbon-Ceramic Kit', levelReq: 4, cost: 2800, baseGrip: 1.38, brakeForce: 16200, coolingRate: 1.3 },
    { id: 'tir_3', tier: 3, name: 'Endurance GT Spec', levelReq: 6, cost: 5900, baseGrip: 1.50, brakeForce: 18500, coolingRate: 1.45 }
  ],
  aero: [
    { id: 'aer_0', tier: 0, name: 'Factory Bodywork', levelReq: 1, cost: 0, mass: 1280, downforce: 0.35, dragCoeff: 0.34 },
    { id: 'aer_1', tier: 1, name: 'Front Splitter & Lip', levelReq: 2, cost: 1000, mass: 1230, downforce: 0.65, dragCoeff: 0.33 },
    { id: 'aer_2', tier: 2, name: 'Carbon Wing & Diffuser', levelReq: 3, cost: 2900, mass: 1160, downforce: 1.05, dragCoeff: 0.32 },
    { id: 'aer_3', tier: 3, name: 'Full GT3 Aero Package', levelReq: 5, cost: 6200, mass: 1080, downforce: 1.55, dragCoeff: 0.30 }
  ],
  fuel: [
    { id: 'fue_0', tier: 0, name: 'Standard 45L Tank', levelReq: 1, cost: 0, fuelCapacity: 45, refuelRate: 9.0 },
    { id: 'fue_1', tier: 1, name: 'Endurance 55L Cell', levelReq: 2, cost: 800, fuelCapacity: 55, refuelRate: 12.0 },
    { id: 'fue_2', tier: 2, name: 'Dry-Break 65L Cell', levelReq: 4, cost: 2100, fuelCapacity: 65, refuelRate: 16.0 },
    { id: 'fue_3', tier: 3, name: 'FIA Quick-Fill 75L', levelReq: 6, cost: 4500, fuelCapacity: 75, refuelRate: 22.0 }
  ]
};

export const SKILLS_CATALOG = [
  {
    id: 'tire_whisperer',
    name: 'Tire Whisperer',
    maxRank: 3,
    desc: 'Reduces tire degradation by 10% per rank under lateral load.'
  },
  {
    id: 'fuel_saver',
    name: 'Fuel Conservationist',
    maxRank: 3,
    desc: 'Cuts fuel consumption by 8% per rank at full throttle.'
  },
  {
    id: 'quick_shift',
    name: 'Quick Shift',
    maxRank: 3,
    desc: 'Shortens gear-change torque cut by 25ms per rank.'
  },
  {
    id: 'trail_braking',
    name: 'Apex Trail-Braking',
    maxRank: 3,
    desc: 'Boosts combined braking and cornering grip by 8% per rank.'
  },
  {
    id: 'slipstream_master',
    name: 'Slipstream Mastery',
    maxRank: 3,
    desc: 'Increases aerodynamic draft speed bonus by 15% per rank.'
  }
];

export const AI_PROFILES = [
  { id: 'ai_1', name: 'K. Takahashi', color: '#f97316', skill: 0.99, aggression: 0.85 },
  { id: 'ai_2', name: 'M. Rossi', color: '#38bdf8', skill: 0.96, aggression: 0.72 },
  { id: 'ai_3', name: 'S. Lindqvist', color: '#a855f7', skill: 0.93, aggression: 0.65 },
  { id: 'ai_4', name: 'R. Alvarez', color: '#22c55e', skill: 0.90, aggression: 0.78 },
  { id: 'ai_5', name: 'T. Sato', color: '#ec4899', skill: 0.87, aggression: 0.60 }
];

export const TRACKS = [
  {
    id: 'club_circuit',
    name: 'Club Circuit',
    levelReq: 1,
    laps: 6,
    width: 16,
    basePurse: 1800,
    xpBase: 200,
    pitStartT: 0.835,
    pitEndT: 0.975,
    pitSide: -1,
    points: [
      [130, 0],
      [215, 38],
      [230, 120],
      [160, 175],
      [60, 145],
      [-20, 185],
      [-120, 175],
      [-175, 100],
      [-155, 18],
      [-95, 0],
      [15, 0]
    ]
  },
  {
    id: 'harbor_gp',
    name: 'Harbor GP',
    levelReq: 3,
    laps: 10,
    width: 16,
    basePurse: 3600,
    xpBase: 360,
    pitStartT: 0.84,
    pitEndT: 0.975,
    pitSide: -1,
    points: [
      [185, 0],
      [285, 25],
      [310, 120],
      [230, 195],
      [150, 130],
      [85, 220],
      [-35, 255],
      [-140, 210],
      [-185, 130],
      [-255, 140],
      [-270, 45],
      [-190, 0],
      [-60, 0],
      [65, 0]
    ]
  },
  {
    id: 'endurance_ring',
    name: 'Endurance Ring',
    levelReq: 6,
    laps: 15,
    width: 18,
    basePurse: 6800,
    xpBase: 600,
    pitStartT: 0.84,
    pitEndT: 0.975,
    pitSide: -1,
    points: [
      [245, 0],
      [370, 35],
      [410, 145],
      [335, 260],
      [205, 280],
      [130, 195],
      [30, 240],
      [-70, 310],
      [-210, 285],
      [-295, 185],
      [-265, 65],
      [-175, 0],
      [-40, 0],
      [110, 0]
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
    const angle1 = Math.atan2(curr.tz - prev.tz, curr.tx - prev.tx);
    const cross = prev.tx * next.tz - prev.tz * next.tx;
    const ds = Math.hypot(next.x - prev.x, next.z - prev.z) || 1;
    curr.curvature = Math.abs(cross) / ds;
    curr.signedCurvature = cross / ds;
    void angle1;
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
