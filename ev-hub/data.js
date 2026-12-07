window.VOLTYARD_DATA = {
  GRID_SIZE: 12,
  TILE_W: 68,
  TILE_H: 34,

  PLN_NORMAL_COST: 1450, // Rp per kWh
  PLN_PEAK_COST: 2700,   // Rp per kWh (17:00 - 22:00)
  MIN_SELL_PRICE: 2000,
  MAX_SELL_PRICE: 4200,
  PRICE_STEP: 200,

  BUILDINGS: {
    ac_slow: {
      id: 'ac_slow',
      cat: 'chargers',
      name: '7kW AC Bay',
      cost: 4500000,
      kw: 7,
      speed: 14, // kWh per game-hour
      wearRate: 0.45,
      appeal: 1,
      isCharger: true,
      vehicleKind: '4w',
      meta: '7 kW draw • Slow dwell'
    },
    dc_fast: {
      id: 'dc_fast',
      cat: 'chargers',
      name: '60kW DC Fast',
      cost: 16000000,
      kw: 60,
      speed: 55,
      wearRate: 0.9,
      appeal: 2,
      isCharger: true,
      vehicleKind: '4w',
      meta: '60 kW draw • Daily workhorse'
    },
    dc_ultra: {
      id: 'dc_ultra',
      cat: 'chargers',
      name: '180kW Hyper',
      cost: 42000000,
      kw: 180,
      speed: 145,
      wearRate: 1.4,
      appeal: 4,
      isCharger: true,
      vehicleKind: '4w',
      meta: '180 kW draw • VIP & fast turn'
    },
    swap_locker: {
      id: 'swap_locker',
      cat: 'chargers',
      name: '2W Swap Locker',
      cost: 8000000,
      kw: 12,
      speed: 45,
      wearRate: 0.65,
      appeal: 1,
      isCharger: true,
      vehicleKind: '2w',
      meta: '12 kW draw • Ojol 2W instant'
    },

    kopi_kiosk: {
      id: 'kopi_kiosk',
      cat: 'pitstop',
      name: 'Kopi & Indomie',
      cost: 7500000,
      kw: 3,
      revenuePerVisit: 24000,
      appeal: 3,
      isAmenity: true,
      meta: '+Rp 24k/visit • Captive spend'
    },
    car_wash: {
      id: 'car_wash',
      cat: 'pitstop',
      name: 'Express Wash',
      cost: 18000000,
      kw: 8,
      revenuePerVisit: 55000,
      appeal: 2,
      isAmenity: true,
      meta: '+Rp 55k/visit • High margin'
    },

    solar_bess: {
      id: 'solar_bess',
      cat: 'grid',
      name: 'Solar + BESS',
      cost: 14000000,
      kw: 0,
      solarKw: 18,
      bessKwh: 80,
      appeal: 2,
      meta: '+18 kW solar • +80 kWh BESS'
    },
    transformer: {
      id: 'transformer',
      cat: 'grid',
      name: 'PLN Sub-Trafo',
      cost: 22000000,
      kw: 0,
      capacityAdd: 120,
      appeal: 0,
      meta: '+120 kW max grid load'
    },

    stone_path: {
      id: 'stone_path',
      cat: 'decor',
      name: 'Stone Walkway',
      cost: 250000,
      kw: 0,
      appeal: 0.5,
      isGround: true,
      meta: 'Connects bays to kiosks'
    },
    stripe_lane: {
      id: 'stripe_lane',
      cat: 'decor',
      name: 'Priority Lane',
      cost: 400000,
      kw: 0,
      appeal: 1,
      isGround: true,
      meta: 'Red/yellow queue kerb'
    },
    palm_tree: {
      id: 'palm_tree',
      cat: 'decor',
      name: 'Palm Tree',
      cost: 600000,
      kw: 0,
      appeal: 2,
      meta: '+2 Appeal • Sunlit shade'
    },
    bench: {
      id: 'bench',
      cat: 'decor',
      name: 'Park Bench',
      cost: 450000,
      kw: 0,
      appeal: 1.5,
      isAmenity: true,
      revenuePerVisit: 0,
      meta: '+1.5 Appeal • Driver rest'
    },
    flowerbed: {
      id: 'flowerbed',
      cat: 'decor',
      name: 'Flowerbed',
      cost: 550000,
      kw: 0,
      appeal: 2,
      meta: '+2 Appeal • Brightens lot'
    },
    plaza_fountain: {
      id: 'plaza_fountain',
      cat: 'decor',
      name: 'EV Monument',
      cost: 6500000,
      kw: 2,
      appeal: 6,
      meta: '+6 Appeal • Attracts VIPs'
    }
  },

  TOOLS: [
    { id: 'inspect', name: 'Inspect / Nudge', meta: 'Click bays or buildings' },
    { id: 'repair', name: 'Repair Tool', meta: 'Fix faults (Rp 750k)' },
    { id: 'demolish', name: 'Bulldoze', meta: 'Clear tile (50% refund)' }
  ],

  DRIVER_TYPES: [
    {
      id: 'ojol',
      label: 'Ojol EV',
      kind: '2w',
      color: '#16a34a',
      kwhNeed: [6, 12],
      maxPrice: 3000,
      amenityChance: 0.35,
      patience: 22
    },
    {
      id: 'compact',
      label: 'City Compact',
      kind: '4w',
      color: '#2563eb',
      kwhNeed: [18, 32],
      maxPrice: 3400,
      amenityChance: 0.6,
      patience: 32
    },
    {
      id: 'family',
      label: 'Family SUV',
      kind: '4w',
      color: '#dc2626',
      kwhNeed: [28, 48],
      maxPrice: 3600,
      amenityChance: 0.85,
      patience: 38
    },
    {
      id: 'luxury',
      label: 'Luxury VIP',
      kind: '4w',
      color: '#f59e0b',
      kwhNeed: [40, 70],
      maxPrice: 4200,
      amenityChance: 0.75,
      patience: 20,
      prefersFast: true
    }
  ],

  SITES: [
    {
      id: 'neighborhood',
      name: 'Neighborhood Lot',
      desc: 'Starter suburban lot with 120 kW PLN feed.',
      unlockCash: 0,
      unlockRating: 0,
      trafficMult: 1.0,
      baseCapacity: 120,
      rentPerHour: 120000
    },
    {
      id: 'mall',
      name: 'Mall Basement Hub',
      desc: 'High-traffic retail hub with strong amenity spend.',
      unlockCash: 90000000,
      unlockRating: 4.1,
      trafficMult: 1.55,
      baseCapacity: 220,
      rentPerHour: 360000
    },
    {
      id: 'toll',
      name: 'Toll Rest Area KM 57',
      desc: 'Intercity corridor demanding 180kW Hyperchargers.',
      unlockCash: 260000000,
      unlockRating: 4.4,
      trafficMult: 2.2,
      baseCapacity: 360,
      rentPerHour: 720000
    }
  ]
};
