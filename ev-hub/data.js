window.VOLTYARD_DATA = {
  GRID_SIZE: 12,
  TILE_W: 68,
  TILE_H: 34,

  PLN_NORMAL_COST: 1200, // Rp per kWh
  PLN_PEAK_COST: 2100,   // Rp per kWh (17:00 - 22:00)
  MIN_SELL_PRICE: 2000,
  MAX_SELL_PRICE: 4400,
  PRICE_STEP: 200,

  BUILDINGS: {
    ac_slow: {
      id: 'ac_slow',
      cat: 'chargers',
      name: '7kW AC Bay',
      cost: 2800000,
      kw: 7,
      speed: 28, // kWh per game-hour (punchier early pacing)
      wearRate: 0.25,
      appeal: 1,
      isCharger: true,
      vehicleKind: '4w',
      meta: '7 kW draw • Fast early ROI'
    },
    dc_fast: {
      id: 'dc_fast',
      cat: 'chargers',
      name: '60kW DC Fast',
      cost: 9500000,
      kw: 55,
      speed: 85,
      wearRate: 0.45,
      appeal: 2,
      isCharger: true,
      vehicleKind: '4w',
      meta: '55 kW draw • Daily workhorse'
    },
    dc_ultra: {
      id: 'dc_ultra',
      cat: 'chargers',
      name: '180kW Hyper',
      cost: 24000000,
      kw: 150,
      speed: 200,
      wearRate: 0.7,
      appeal: 4,
      isCharger: true,
      vehicleKind: '4w',
      meta: '150 kW draw • VIP & fast turn'
    },
    swap_locker: {
      id: 'swap_locker',
      cat: 'chargers',
      name: '2W Swap Locker',
      cost: 4800000,
      kw: 10,
      speed: 75,
      wearRate: 0.35,
      appeal: 1.5,
      isCharger: true,
      vehicleKind: '2w',
      meta: '10 kW draw • Ojol 2W instant'
    },

    kopi_kiosk: {
      id: 'kopi_kiosk',
      cat: 'pitstop',
      name: 'Kopi & Indomie',
      cost: 5000000,
      kw: 3,
      revenuePerVisit: 35000,
      appeal: 3,
      isAmenity: true,
      meta: '+Rp 35k/visit • Captive spend'
    },
    car_wash: {
      id: 'car_wash',
      cat: 'pitstop',
      name: 'Express Wash',
      cost: 12000000,
      kw: 8,
      revenuePerVisit: 75000,
      appeal: 2.5,
      isAmenity: true,
      meta: '+Rp 75k/visit • High margin'
    },

    solar_bess: {
      id: 'solar_bess',
      cat: 'grid',
      name: 'Solar + BESS',
      cost: 9000000,
      kw: 0,
      solarKw: 25,
      bessKwh: 100,
      appeal: 2,
      meta: '+25 kW solar • +100 kWh BESS'
    },
    transformer: {
      id: 'transformer',
      cat: 'grid',
      name: 'PLN Sub-Trafo',
      cost: 14000000,
      kw: 0,
      capacityAdd: 150,
      appeal: 0,
      meta: '+150 kW max grid load'
    },

    stone_path: {
      id: 'stone_path',
      cat: 'decor',
      name: 'Stone Walkway',
      cost: 150000,
      kw: 0,
      appeal: 0.5,
      isGround: true,
      meta: 'Connects bays to kiosks'
    },
    stripe_lane: {
      id: 'stripe_lane',
      cat: 'decor',
      name: 'Priority Lane',
      cost: 250000,
      kw: 0,
      appeal: 1,
      isGround: true,
      meta: 'Red/yellow queue kerb'
    },
    palm_tree: {
      id: 'palm_tree',
      cat: 'decor',
      name: 'Palm Tree',
      cost: 350000,
      kw: 0,
      appeal: 2,
      meta: '+2 Appeal • Sunlit shade'
    },
    bench: {
      id: 'bench',
      cat: 'decor',
      name: 'Park Bench',
      cost: 300000,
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
      cost: 350000,
      kw: 0,
      appeal: 2,
      meta: '+2 Appeal • Brightens lot'
    },
    plaza_fountain: {
      id: 'plaza_fountain',
      cat: 'decor',
      name: 'EV Monument',
      cost: 4500000,
      kw: 2,
      appeal: 6,
      meta: '+6 Appeal • Attracts VIPs'
    }
  },

  TOOLS: [
    { id: 'inspect', name: 'Inspect / Upgrade', meta: 'Click bays to level up' },
    { id: 'repair', name: 'Repair Tool', meta: 'Fix faults (Rp 350k)' },
    { id: 'demolish', name: 'Bulldoze', meta: 'Clear tile (70% refund)' }
  ],

  STAFF: [
    {
      id: 'valet',
      name: 'Lot Valet',
      cost: 8000000,
      desc: 'Auto-nudges 100% IDLE drivers out so bays never clog.'
    },
    {
      id: 'technician',
      name: 'Grid Technician',
      cost: 11000000,
      desc: 'Auto-repairs faulted chargers and auto-resets tripped breakers.'
    },
    {
      id: 'barista',
      name: 'Lead Barista',
      cost: 9500000,
      desc: 'Boosts Kopi & Wash revenue by +50% per customer visit.'
    }
  ],

  MISSIONS: [
    { id: 'm1', title: 'Serve 5 EV Sessions', type: 'sessions', target: 5, rewardCash: 4000000, rewardRating: 0.1 },
    { id: 'm2', title: 'Build a 2W Swap Locker', type: 'hasBuilding', building: 'swap_locker', target: 1, rewardCash: 5500000, rewardRating: 0.1 },
    { id: 'm3', title: 'Upgrade any Bay to Lv 2', type: 'maxLevel', target: 2, rewardCash: 7000000, rewardRating: 0.15 },
    { id: 'm4', title: 'Hire your first Staff member', type: 'staffCount', target: 1, rewardCash: 8000000, rewardRating: 0.15 },
    { id: 'm5', title: 'Install Solar + BESS', type: 'hasBuilding', building: 'solar_bess', target: 1, rewardCash: 10000000, rewardRating: 0.2 },
    { id: 'm6', title: 'Serve 30 EV Sessions', type: 'sessions', target: 30, rewardCash: 18000000, rewardRating: 0.2 },
    { id: 'm7', title: 'Upgrade any Bay to Lv 3', type: 'maxLevel', target: 3, rewardCash: 25000000, rewardRating: 0.25 },
    { id: 'm8', title: 'Unlock Mall Basement Hub', type: 'site', site: 'mall', target: 1, rewardCash: 35000000, rewardRating: 0.2 }
  ],

  EVENTS: [
    {
      id: 'ojol_convoy',
      name: 'OJOL CONVOY',
      desc: '2x Ojol arrivals & +Rp 15k bonus per 2W swap!',
      duration: 28,
      trafficMult: 1.9,
      forceKind: '2w',
      bonusPerSession: 15000
    },
    {
      id: 'vip_touring',
      name: 'VIP EV CLUB',
      desc: 'Luxury EVs paying 1.5x charging rates!',
      duration: 26,
      trafficMult: 1.5,
      forceDriver: 'luxury',
      priceMult: 1.5
    },
    {
      id: 'heatwave',
      name: 'AFTERNOON HEATWAVE',
      desc: 'Drivers crave cold Kopi & Express Wash (+60% amenity spend)!',
      duration: 30,
      trafficMult: 1.35,
      amenityMult: 1.6
    }
  ],

  DRIVER_TYPES: [
    {
      id: 'ojol',
      label: 'Ojol EV',
      kind: '2w',
      color: '#16a34a',
      kwhNeed: [6, 12],
      maxPrice: 3400,
      amenityChance: 0.45,
      patience: 28
    },
    {
      id: 'compact',
      label: 'City Compact',
      kind: '4w',
      color: '#2563eb',
      kwhNeed: [16, 28],
      maxPrice: 3600,
      amenityChance: 0.65,
      patience: 36
    },
    {
      id: 'family',
      label: 'Family SUV',
      kind: '4w',
      color: '#dc2626',
      kwhNeed: [24, 42],
      maxPrice: 3800,
      amenityChance: 0.85,
      patience: 42
    },
    {
      id: 'luxury',
      label: 'Luxury VIP',
      kind: '4w',
      color: '#f59e0b',
      kwhNeed: [35, 60],
      maxPrice: 4400,
      amenityChance: 0.8,
      patience: 26,
      prefersFast: true
    }
  ],

  SITES: [
    {
      id: 'neighborhood',
      name: 'Neighborhood Lot',
      desc: 'Starter suburban lot with 140 kW PLN feed.',
      unlockCash: 0,
      unlockRating: 0,
      trafficMult: 1.15,
      baseCapacity: 140,
      rentPerHour: 60000
    },
    {
      id: 'mall',
      name: 'Mall Basement Hub',
      desc: 'High-traffic retail hub with strong amenity spend.',
      unlockCash: 65000000,
      unlockRating: 4.1,
      trafficMult: 1.65,
      baseCapacity: 240,
      rentPerHour: 220000
    },
    {
      id: 'toll',
      name: 'Toll Rest Area KM 57',
      desc: 'Intercity corridor demanding 180kW Hyperchargers.',
      unlockCash: 180000000,
      unlockRating: 4.4,
      trafficMult: 2.3,
      baseCapacity: 380,
      rentPerHour: 480000
    }
  ]
};
