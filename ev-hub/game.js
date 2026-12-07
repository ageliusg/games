(function () {
  const D = window.VOLTYARD_DATA;
  const SFX = window.VOLTYARD_AUDIO;
  const SAVE_KEY = 'voltyard_save_v1';

  const canvas = document.getElementById('iso-canvas');
  const ctx = canvas.getContext('2d');

  // DOM Elements
  const uiCash = document.getElementById('ui-cash');
  const uiGridText = document.getElementById('ui-grid-text');
  const uiGridBar = document.getElementById('ui-grid-bar');
  const uiBess = document.getElementById('ui-bess');
  const uiRating = document.getElementById('ui-rating');
  const uiClock = document.getElementById('ui-clock');
  const uiTariffCost = document.getElementById('ui-tariff-cost');
  const uiQueue = document.getElementById('ui-queue');
  const uiSellPrice = document.getElementById('ui-sell-price');
  const uiIdleFee = document.getElementById('ui-idle-fee');
  const siteBadge = document.getElementById('site-badge');
  const breakerAlert = document.getElementById('breaker-alert');
  const inspPanel = document.getElementById('inspector-panel');
  const inspTitle = document.getElementById('insp-title');
  const inspBody = document.getElementById('insp-body');
  const inspActions = document.getElementById('insp-actions');
  const eventToast = document.getElementById('event-toast');
  const buildPalette = document.getElementById('build-palette');

  const offlineDialog = document.getElementById('offline-dialog');
  const offlineBody = document.getElementById('offline-body');
  const sitesDialog = document.getElementById('sites-dialog');
  const sitesBody = document.getElementById('sites-body');

  // Runtime UI state
  let activeCategory = 'chargers';
  let selectedTool = 'inspect'; // building id or tool id
  let simSpeed = 1;
  let hoveredTile = null;
  let selectedTile = null;
  let toastTimer = null;

  // Camera
  const cam = {
    x: 0,
    y: 135,
    zoom: 1.25,
    dragging: false,
    moved: false,
    lastX: 0,
    lastY: 0
  };

  // Floating popups & animated entities
  const popups = [];
  const pedestrians = [];
  let spawnTimer = 1.5;
  let overloadTimer = 0;

  // Game State
  let state = createInitialState('neighborhood');

  function createInitialState(siteId) {
    const site = D.SITES.find((s) => s.id === siteId) || D.SITES[0];
    const grid = [];
    for (let y = 0; y < D.GRID_SIZE; y++) {
      const row = [];
      for (let x = 0; x < D.GRID_SIZE; x++) {
        row.push({
          x,
          y,
          ground: y === 0 ? 'road' : 'grass',
          building: null,
          health: 100,
          broken: false,
          occupant: null, // { driverId, label, kind, color, kwhNeed, kwhDone, state: 'driving'|'charging'|'idle'|'leaving', idleTime, vx, vy }
          revenueTotal: 0
        });
      }
      grid.push(row);
    }

    // Starter layout inspired by classic tycoon lots
    grid[1][2].ground = 'stone_path';
    grid[1][3].ground = 'stone_path';
    grid[1][4].ground = 'stone_path';
    grid[1][5].ground = 'stone_path';
    grid[1][6].ground = 'stone_path';

    grid[2][2].ground = 'stripe_lane';
    grid[2][3].ground = 'stripe_lane';
    placeInitialBuilding(grid[2][2], 'ac_slow');
    placeInitialBuilding(grid[2][3], 'dc_fast');

    placeInitialBuilding(grid[2][5], 'kopi_kiosk');
    placeInitialBuilding(grid[2][6], 'bench');
    placeInitialBuilding(grid[3][1], 'palm_tree');
    placeInitialBuilding(grid[3][7], 'palm_tree');
    placeInitialBuilding(grid[1][8], 'flowerbed');

    return {
      siteId: site.id,
      cash: 25000000,
      rating: 4.2,
      gameMinutes: 8 * 60, // 08:00
      sellPrice: 2600,
      idleFeeEnabled: false,
      bessStored: 0,
      breakerTripped: false,
      queue: [],
      stats: {
        kwhDelivered: 0,
        sessionsCompleted: 0,
        totalRevenue: 0
      },
      unlockedSites: ['neighborhood'],
      grid,
      lastRealMs: Date.now()
    };
  }

  function placeInitialBuilding(tile, id) {
    const def = D.BUILDINGS[id];
    if (!def) return;
    if (def.isGround) {
      tile.ground = id;
    } else {
      tile.building = id;
      tile.health = 100;
      tile.broken = false;
    }
  }

  function formatRp(n) {
    const sign = n < 0 ? '-' : '';
    return sign + 'Rp ' + Math.round(Math.abs(n)).toLocaleString('en-US');
  }

  function showToast(msg) {
    eventToast.textContent = msg;
    eventToast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => eventToast.classList.remove('visible'), 2600);
  }

  function addPopup(gx, gy, text, color = '#fef08a') {
    popups.push({ gx, gy, text, color, life: 1.5, maxLife: 1.5 });
  }

  // Isometric Projection
  function gridToScreen(gx, gy) {
    const hw = D.TILE_W / 2;
    const hh = D.TILE_H / 2;
    const wx = (gx - gy) * hw;
    const wy = (gx + gy) * hh;
    return {
      x: (wx * cam.zoom) + canvas.width / 2 + cam.x,
      y: (wy * cam.zoom) + cam.y
    };
  }

  function screenToGrid(sx, sy) {
    const wx = (sx - canvas.width / 2 - cam.x) / cam.zoom;
    const wy = (sy - cam.y) / cam.zoom;
    const hw = D.TILE_W / 2;
    const hh = D.TILE_H / 2;
    const gx = Math.floor((wx / hw + wy / hh) / 2);
    const gy = Math.floor((wy / hh - wx / hw) / 2);
    if (gx < 0 || gy < 0 || gx >= D.GRID_SIZE || gy >= D.GRID_SIZE) return null;
    return { x: gx, y: gy };
  }

  // Economy & Grid Calculations
  function getSite() {
    return D.SITES.find((s) => s.id === state.siteId) || D.SITES[0];
  }

  function computeSiteMetrics() {
    const site = getSite();
    let gridCapacity = site.baseCapacity;
    let bessMax = 0;
    let solarMax = 0;
    let activeDraw = 0;
    let appeal = 0;
    const chargers = [];
    const amenities = [];

    for (let y = 0; y < D.GRID_SIZE; y++) {
      for (let x = 0; x < D.GRID_SIZE; x++) {
        const t = state.grid[y][x];
        if (t.ground === 'stone_path') appeal += 0.3;
        if (t.ground === 'stripe_lane') appeal += 0.6;
        if (!t.building) continue;
        const def = D.BUILDINGS[t.building];
        if (!def) continue;
        appeal += def.appeal || 0;
        if (def.capacityAdd) gridCapacity += def.capacityAdd;
        if (def.bessKwh) bessMax += def.bessKwh;
        if (def.solarKw) solarMax += def.solarKw;
        if (def.isAmenity) amenities.push(t);
        if (def.isCharger) {
          chargers.push(t);
          if (!t.broken && !state.breakerTripped && t.occupant && t.occupant.state === 'charging') {
            activeDraw += def.kw;
          }
        } else if (!t.broken && !state.breakerTripped) {
          activeDraw += def.kw || 0;
        }
      }
    }

    const hour = Math.floor(state.gameMinutes / 60) % 24;
    const isPeak = hour >= 17 && hour < 22;
    const solarFactor = (hour >= 6 && hour <= 17) ? Math.sin(((hour - 6) / 11) * Math.PI) : 0;
    const solarGen = Math.round(solarMax * solarFactor);

    return {
      gridCapacity,
      bessMax,
      solarGen,
      activeDraw,
      netGridDraw: Math.max(0, activeDraw - solarGen),
      isPeak,
      plnCost: isPeak ? D.PLN_PEAK_COST : D.PLN_NORMAL_COST,
      appeal,
      chargers,
      amenities
    };
  }

  // Save & Offline Progression
  function saveGame() {
    state.lastRealMs = Date.now();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.grid) return false;
      state = parsed;
      applyOfflineProgress();
      return true;
    } catch (_) {
      return false;
    }
  }

  function applyOfflineProgress() {
    const now = Date.now();
    const elapsedSec = Math.max(0, Math.min(8 * 3600, (now - (state.lastRealMs || now)) / 1000));
    if (elapsedSec < 45) return;

    const m = computeSiteMetrics();
    const workingChargers = m.chargers.filter((c) => !c.broken).length;
    if (workingChargers === 0) return;

    // Conservative offline simulation: ~45% utilization across working bays
    const gameHoursElapsed = elapsedSec / 30; // 30 real sec = 1 game hour at 1x
    const avgKwhPerBayHr = 24;
    const kwh = workingChargers * avgKwhPerBayHr * 0.45 * gameHoursElapsed;
    const marginPerKwh = Math.max(200, state.sellPrice - D.PLN_NORMAL_COST);
    const amenityBonus = m.amenities.length * 14000 * gameHoursElapsed;
    const rentCost = getSite().rentPerHour * gameHoursElapsed;
    const netEarned = Math.max(0, Math.round(kwh * marginPerKwh + amenityBonus - rentCost));

    state.cash += netEarned;
    state.stats.kwhDelivered += Math.round(kwh);
    state.stats.totalRevenue += netEarned;
    state.gameMinutes = (state.gameMinutes + Math.round(gameHoursElapsed * 60)) % (24 * 60);

    const minsAway = Math.round(elapsedSec / 60);
    offlineBody.innerHTML = `
      <p>Your station ran unattended for <strong>${minsAway} minute(s)</strong>.</p>
      <p>Energy delivered: <strong>${Math.round(kwh).toLocaleString('en-US')} kWh</strong> across ${workingChargers} active bay(s).</p>
      <p>Net profit collected: <strong>${formatRp(netEarned)}</strong></p>
    `;
    offlineDialog.showModal();
  }

  // Simulation Tick
  function updateSim(dt) {
    if (simSpeed === 0) return;
    const effDt = dt * simSpeed;

    // 1 real sec at 1x = 2 game minutes (30s = 1 game hour)
    const prevHour = Math.floor(state.gameMinutes / 60) % 24;
    state.gameMinutes += effDt * 2;
    if (state.gameMinutes >= 24 * 60) state.gameMinutes -= 24 * 60;
    const currHour = Math.floor(state.gameMinutes / 60) % 24;

    const metrics = computeSiteMetrics();
    const gameHoursDelta = (effDt * 2) / 60;

    // Hourly site rent
    if (currHour !== prevHour) {
      state.cash -= getSite().rentPerHour;
    }

    // BESS charge/discharge
    if (metrics.bessMax > 0) {
      if (!metrics.isPeak && metrics.solarGen > metrics.activeDraw) {
        const surplus = (metrics.solarGen - metrics.activeDraw) * gameHoursDelta;
        state.bessStored = Math.min(metrics.bessMax, state.bessStored + surplus);
      } else if (metrics.isPeak && state.bessStored > 0 && metrics.netGridDraw > 0) {
        const discharge = Math.min(state.bessStored, metrics.netGridDraw * gameHoursDelta);
        state.bessStored -= discharge;
      }
    }

    // Grid overload check
    const effectiveGridDraw = metrics.isPeak && state.bessStored > 0
      ? Math.max(0, metrics.netGridDraw - 40)
      : metrics.netGridDraw;

    if (!state.breakerTripped && effectiveGridDraw > metrics.gridCapacity) {
      overloadTimer += effDt;
      if (overloadTimer >= 3.0) {
        state.breakerTripped = true;
        overloadTimer = 0;
        SFX.playAlert();
        showToast('Breaker tripped! Reset breaker or add Transformer.');
      }
    } else {
      overloadTimer = Math.max(0, overloadTimer - effDt);
    }

    // Spawn incoming drivers
    spawnTimer -= effDt;
    if (spawnTimer <= 0) {
      const hour = currHour;
      const rushMult = (hour >= 7 && hour <= 10) || (hour >= 16 && hour <= 20) ? 1.55 : 0.9;
      const siteMult = getSite().trafficMult;
      const appealMult = 1 + Math.min(0.8, metrics.appeal * 0.03);
      spawnTimer = Math.max(1.2, 4.8 / (rushMult * siteMult * appealMult));
      trySpawnDriver(metrics);
    }

    // Process waiting queue
    if (state.queue.length > 0 && !state.breakerTripped) {
      for (let i = state.queue.length - 1; i >= 0; i--) {
        const qDriver = state.queue[i];
        qDriver.wait -= effDt;
        const bay = findOpenBayFor(qDriver, metrics.chargers);
        if (bay) {
          assignDriverToBay(qDriver, bay);
          state.queue.splice(i, 1);
        } else if (qDriver.wait <= 0) {
          state.queue.splice(i, 1);
          adjustRating(-0.04);
          showToast(`${qDriver.label} left queue (wait too long)`);
        }
      }
    }

    // Update occupied bays
    for (const bay of metrics.chargers) {
      const occ = bay.occupant;
      if (!occ) continue;
      const def = D.BUILDINGS[bay.building];

      if (occ.state === 'driving') {
        occ.vx += (bay.x - occ.vx) * Math.min(1, effDt * 2.5);
        occ.vy += (bay.y - occ.vy) * Math.min(1, effDt * 2.5);
        if (Math.hypot(bay.x - occ.vx, bay.y - occ.vy) < 0.08) {
          occ.vx = bay.x;
          occ.vy = bay.y;
          occ.state = 'charging';
          maybeSpawnPedestrian(bay, occ, metrics.amenities);
        }
      } else if (occ.state === 'charging') {
        if (state.breakerTripped || bay.broken) continue;

        const throttle = effectiveGridDraw > metrics.gridCapacity * 0.9 ? 0.65 : 1;
        const kwhStep = def.speed * throttle * gameHoursDelta;
        const actualKwh = Math.min(occ.kwhNeed - occ.kwhDone, kwhStep);
        occ.kwhDone += actualKwh;

        // Financial settlement per tick
        const solarShare = metrics.activeDraw > 0 ? Math.min(1, metrics.solarGen / metrics.activeDraw) : 0;
        const bessDiscount = (metrics.isPeak && state.bessStored > 0) ? 0.45 : 0;
        const unitCost = metrics.plnCost * (1 - solarShare) * (1 - bessDiscount);
        const tickProfit = actualKwh * (state.sellPrice - unitCost);
        state.cash += tickProfit;
        bay.revenueTotal += actualKwh * state.sellPrice;
        state.stats.kwhDelivered += actualKwh;
        state.stats.totalRevenue += actualKwh * state.sellPrice;

        // Wear & tear
        bay.health = Math.max(0, bay.health - def.wearRate * gameHoursDelta * 4);
        if (bay.health <= 0 && !bay.broken) {
          bay.broken = true;
          SFX.playAlert();
          adjustRating(occ.prefersFast ? -0.15 : -0.07);
          showToast(`${def.name} at (${bay.x},${bay.y}) faulted!`);
        }

        if (occ.kwhDone >= occ.kwhNeed - 0.01) {
          occ.kwhDone = occ.kwhNeed;
          state.stats.sessionsCompleted += 1;
          SFX.playCoin();
          const earned = Math.round(occ.kwhNeed * state.sellPrice);
          addPopup(bay.x, bay.y, `+${formatRp(earned)}`, '#86efac');

          // 35% chance driver bay-hogs unless it's 2W swap
          if (occ.kind === '4w' && Math.random() < 0.35) {
            occ.state = 'idle';
            occ.idleTime = 0;
          } else {
            occ.state = 'leaving';
            adjustRating(throttle < 1 ? -0.02 : 0.02);
          }
        }
      } else if (occ.state === 'idle') {
        occ.idleTime += effDt;
        if (state.idleFeeEnabled && occ.idleTime > 4) {
          // Automated idle fee kicks them out and charges Rp 15,000
          state.cash += 15000;
          addPopup(bay.x, bay.y, '+Rp 15k Idle Fee', '#fde047');
          adjustRating(-0.02);
          occ.state = 'leaving';
        }
      } else if (occ.state === 'leaving') {
        occ.vy += (0 - occ.vy) * Math.min(1, effDt * 2.5);
        occ.vx += (D.GRID_SIZE - occ.vx) * Math.min(1, effDt * 0.9);
        if (occ.vy < 0.25) {
          bay.occupant = null;
        }
      }
    }

    // Update pedestrians walking to kiosks/benches
    for (let i = pedestrians.length - 1; i >= 0; i--) {
      const p = pedestrians[i];
      p.timer -= effDt;
      const tx = p.phase === 'toAmenity' ? p.targetX : p.homeX;
      const ty = p.phase === 'toAmenity' ? p.targetY : p.homeY;
      p.x += (tx - p.x) * Math.min(1, effDt * 2.2);
      p.y += (ty - p.y) * Math.min(1, effDt * 2.2);
      if (Math.hypot(tx - p.x, ty - p.y) < 0.12) {
        if (p.phase === 'toAmenity') {
          if (!p.paid && p.revenue > 0) {
            p.paid = true;
            state.cash += p.revenue;
            addPopup(p.targetX, p.targetY, `+${formatRp(p.revenue)}`, '#fcd34d');
            SFX.playCoin();
          }
          if (p.timer <= 0) p.phase = 'toBay';
        } else {
          pedestrians.splice(i, 1);
        }
      }
    }

    // Update floating popups
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].life -= dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
  }

  function adjustRating(delta) {
    state.rating = Math.max(1.0, Math.min(5.0, +(state.rating + delta).toFixed(2)));
  }

  function trySpawnDriver(metrics) {
    if (metrics.chargers.length === 0) return;
    const tpl = D.DRIVER_TYPES[Math.floor(Math.random() * D.DRIVER_TYPES.length)];
    if (state.sellPrice > tpl.maxPrice) {
      if (Math.random() < 0.7) return; // Price too high for this archetype
    }
    const kwhNeed = tpl.kwhNeed[0] + Math.random() * (tpl.kwhNeed[1] - tpl.kwhNeed[0]);
    const driver = {
      driverId: tpl.id,
      label: tpl.label,
      kind: tpl.kind,
      color: tpl.color,
      kwhNeed: Math.round(kwhNeed),
      kwhDone: 0,
      prefersFast: !!tpl.prefersFast,
      amenityChance: tpl.amenityChance,
      wait: tpl.patience
    };

    const bay = findOpenBayFor(driver, metrics.chargers);
    if (bay && !state.breakerTripped) {
      assignDriverToBay(driver, bay);
    } else if (state.queue.length < 4) {
      state.queue.push(driver);
    }
  }

  function findOpenBayFor(driver, chargers) {
    const open = chargers.filter((c) => {
      if (c.broken || c.occupant) return false;
      const def = D.BUILDINGS[c.building];
      return def.vehicleKind === driver.kind;
    });
    if (open.length === 0) return null;
    if (driver.prefersFast) {
      open.sort((a, b) => D.BUILDINGS[b.building].speed - D.BUILDINGS[a.building].speed);
    }
    return open[0];
  }

  function assignDriverToBay(driver, bay) {
    bay.occupant = {
      ...driver,
      state: 'driving',
      idleTime: 0,
      vx: -0.5,
      vy: 0
    };
  }

  function maybeSpawnPedestrian(bay, occ, amenities) {
    if (amenities.length === 0 || Math.random() > occ.amenityChance) return;
    const target = amenities[Math.floor(Math.random() * amenities.length)];
    const def = D.BUILDINGS[target.building];
    pedestrians.push({
      x: bay.x,
      y: bay.y,
      homeX: bay.x,
      homeY: bay.y,
      targetX: target.x,
      targetY: target.y,
      color: occ.color,
      revenue: def.revenuePerVisit || 0,
      paid: false,
      phase: 'toAmenity',
      timer: 4.5
    });
  }

  // Rendering: Sunlit Isometric Tycoon Art
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Sky / backdrop
    ctx.fillStyle = '#4e8c2b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw back-to-front (painter's algorithm)
    for (let y = 0; y < D.GRID_SIZE; y++) {
      for (let x = 0; x < D.GRID_SIZE; x++) {
        const tile = state.grid[y][x];
        drawGroundTile(tile);
      }
    }

    // Hover highlight
    if (hoveredTile) {
      const t = state.grid[hoveredTile.y][hoveredTile.x];
      drawTileOutline(t.x, t.y, '#fde047', 2.5);
    }
    if (selectedTile) {
      drawTileOutline(selectedTile.x, selectedTile.y, '#ffffff', 2.5);
    }

    // Draw structures, vehicles, and pedestrians in depth order
    for (let y = 0; y < D.GRID_SIZE; y++) {
      for (let x = 0; x < D.GRID_SIZE; x++) {
        const tile = state.grid[y][x];
        if (tile.building) {
          drawBuilding(tile);
        }
        if (tile.occupant) {
          drawVehicle(tile.occupant, tile);
        }
      }
    }

    for (const p of pedestrians) {
      drawPedestrian(p);
    }

    for (const pop of popups) {
      const pt = gridToScreen(pop.gx, pop.gy);
      const lift = (1 - pop.life / pop.maxLife) * 28 * cam.zoom;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = `800 ${Math.round(13 * cam.zoom)}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 3;
      ctx.strokeText(pop.text, pt.x, pt.y - 24 * cam.zoom - lift);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pt.x, pt.y - 24 * cam.zoom - lift);
      ctx.restore();
    }
  }

  function isoDiamond(cx, cy, w, h) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + w / 2, cy + h / 2);
    ctx.lineTo(cx, cy + h);
    ctx.lineTo(cx - w / 2, cy + h / 2);
    ctx.closePath();
  }

  function drawGroundTile(tile) {
    const p = gridToScreen(tile.x, tile.y);
    const w = D.TILE_W * cam.zoom;
    const h = D.TILE_H * cam.zoom;
    const checker = (tile.x + tile.y) % 2 === 0;

    isoDiamond(p.x, p.y, w, h);

    if (tile.ground === 'road') {
      ctx.fillStyle = checker ? '#474c54' : '#42474f';
      ctx.fill();
      ctx.strokeStyle = '#2d3138';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Dashed yellow lane line
      ctx.beginPath();
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.5 * cam.zoom;
      ctx.moveTo(p.x - w * 0.15, p.y + h * 0.42);
      ctx.lineTo(p.x + w * 0.15, p.y + h * 0.58);
      ctx.stroke();
    } else if (tile.ground === 'stone_path') {
      ctx.fillStyle = checker ? '#9e9585' : '#918878';
      ctx.fill();
      ctx.strokeStyle = '#686155';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (tile.ground === 'stripe_lane') {
      ctx.fillStyle = '#7b756a';
      ctx.fill();
      ctx.strokeStyle = '#d93829';
      ctx.lineWidth = 2.5 * cam.zoom;
      ctx.stroke();
      // Yellow kerb accent
      isoDiamond(p.x, p.y + 2 * cam.zoom, w * 0.84, h * 0.84);
      ctx.strokeStyle = '#f5c518';
      ctx.lineWidth = 1.5 * cam.zoom;
      ctx.stroke();
    } else {
      // Sunlit grass
      ctx.fillStyle = checker ? '#67b438' : '#5ca830';
      ctx.fill();
      ctx.strokeStyle = '#4e9127';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }

  function drawTileOutline(gx, gy, color, width) {
    const p = gridToScreen(gx, gy);
    isoDiamond(p.x, p.y, D.TILE_W * cam.zoom, D.TILE_H * cam.zoom);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function drawIsoBox(cx, cy, w, h, height, topCol, leftCol, rightCol) {
    const hw = w / 2;
    const hh = h / 2;
    // Top face
    ctx.beginPath();
    ctx.moveTo(cx, cy - height);
    ctx.lineTo(cx + hw, cy + hh - height);
    ctx.lineTo(cx, cy + h - height);
    ctx.lineTo(cx - hw, cy + hh - height);
    ctx.closePath();
    ctx.fillStyle = topCol;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Left face
    ctx.beginPath();
    ctx.moveTo(cx - hw, cy + hh - height);
    ctx.lineTo(cx, cy + h - height);
    ctx.lineTo(cx, cy + h);
    ctx.lineTo(cx - hw, cy + hh);
    ctx.closePath();
    ctx.fillStyle = leftCol;
    ctx.fill();
    ctx.stroke();

    // Right face
    ctx.beginPath();
    ctx.moveTo(cx + hw, cy + hh - height);
    ctx.lineTo(cx, cy + h - height);
    ctx.lineTo(cx, cy + h);
    ctx.lineTo(cx + hw, cy + hh);
    ctx.closePath();
    ctx.fillStyle = rightCol;
    ctx.fill();
    ctx.stroke();
  }

  function drawBuilding(tile) {
    const p = gridToScreen(tile.x, tile.y);
    const z = cam.zoom;
    const id = tile.building;

    if (id === 'ac_slow') {
      drawIsoBox(p.x, p.y + 6 * z, 18 * z, 9 * z, 18 * z, '#4ade80', '#16a34a', '#15803d');
    } else if (id === 'dc_fast') {
      drawIsoBox(p.x, p.y + 4 * z, 28 * z, 14 * z, 26 * z, '#e2e8f0', '#38bdf8', '#0284c7');
      // Canopy lip
      drawIsoBox(p.x, p.y - 16 * z, 42 * z, 21 * z, 5 * z, '#f8fafc', '#cbd5e1', '#94a3b8');
    } else if (id === 'dc_ultra') {
      drawIsoBox(p.x, p.y + 3 * z, 32 * z, 16 * z, 30 * z, '#f8fafc', '#ef4444', '#b91c1c');
      drawIsoBox(p.x, p.y - 20 * z, 48 * z, 24 * z, 6 * z, '#dc2626', '#991b1b', '#7f1d1d');
    } else if (id === 'swap_locker') {
      drawIsoBox(p.x, p.y + 5 * z, 26 * z, 13 * z, 20 * z, '#fde047', '#eab308', '#ca8a04');
    } else if (id === 'kopi_kiosk') {
      // Classic striped awning stall inspired by screenshot
      drawIsoBox(p.x, p.y + 4 * z, 36 * z, 18 * z, 16 * z, '#f5f5f4', '#d6d3d1', '#a8a29e');
      drawIsoBox(p.x, p.y - 10 * z, 40 * z, 20 * z, 7 * z, '#ef4444', '#ffffff', '#dc2626');
    } else if (id === 'car_wash') {
      drawIsoBox(p.x, p.y + 2 * z, 48 * z, 24 * z, 22 * z, '#dc2626', '#2563eb', '#1d4ed8');
      drawIsoBox(p.x, p.y - 14 * z, 34 * z, 17 * z, 4 * z, '#38bdf8', '#0284c7', '#0369a1');
    } else if (id === 'solar_bess') {
      drawIsoBox(p.x, p.y + 5 * z, 34 * z, 17 * z, 14 * z, '#cbd5e1', '#475569', '#334155');
      drawIsoBox(p.x, p.y - 8 * z, 46 * z, 23 * z, 4 * z, '#1d4ed8', '#1e40af', '#1e3a8a');
    } else if (id === 'transformer') {
      drawIsoBox(p.x, p.y + 4 * z, 34 * z, 17 * z, 24 * z, '#94a3b8', '#64748b', '#475569');
    } else if (id === 'palm_tree') {
      // Trunk + sunlit fronds
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 4 * z;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 16 * z);
      ctx.quadraticCurveTo(p.x - 4 * z, p.y - 4 * z, p.x + 2 * z, p.y - 22 * z);
      ctx.stroke();
      ctx.fillStyle = '#22c55e';
      for (let a = 0; a < 5; a++) {
        const ang = (a / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(
          p.x + 2 * z + Math.cos(ang) * 10 * z,
          p.y - 22 * z + Math.sin(ang) * 5 * z,
          10 * z,
          3.5 * z,
          ang,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    } else if (id === 'bench') {
      drawIsoBox(p.x, p.y + 8 * z, 22 * z, 11 * z, 6 * z, '#b45309', '#78350f', '#92400e');
    } else if (id === 'flowerbed') {
      drawIsoBox(p.x, p.y + 6 * z, 34 * z, 17 * z, 5 * z, '#4d7c0f', '#78350f', '#57534e');
      const cols = ['#f43f5e', '#facc15', '#a855f7', '#fb923c'];
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = cols[i % cols.length];
        ctx.beginPath();
        ctx.arc(p.x + (i - 2.5) * 4 * z, p.y + 6 * z + (i % 2) * 3 * z, 2.2 * z, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'plaza_fountain') {
      drawIsoBox(p.x, p.y + 3 * z, 42 * z, 21 * z, 8 * z, '#38bdf8', '#cbd5e1', '#94a3b8');
      drawIsoBox(p.x, p.y - 3 * z, 14 * z, 7 * z, 16 * z, '#e2e8f0', '#94a3b8', '#64748b');
    }

    // Broken / Fault Badge
    if (tile.broken) {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 26 * z, 9 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(12 * z)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('!', p.x, p.y - 22 * z);
    }
  }

  function drawVehicle(occ, tile) {
    const p = gridToScreen(occ.vx, occ.vy);
    const z = cam.zoom;
    const is2W = occ.kind === '2w';
    const baseX = p.x + 4 * z;
    const baseY = p.y + 13 * z;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(baseX, baseY + (is2W ? 5 : 9) * z, (is2W ? 10 : 18) * z, (is2W ? 5 : 9) * z, 0, 0, Math.PI * 2);
    ctx.fill();

    if (is2W) {
      // 2-Wheeler Ojol EV Scooter
      // Rear & front wheels
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(baseX - 6 * z, baseY + 3 * z, 3.2 * z, 0, Math.PI * 2);
      ctx.arc(baseX + 6 * z, baseY + 6 * z, 3.2 * z, 0, Math.PI * 2);
      ctx.fill();

      // Scooter body + Ojol green fairing
      drawIsoBox(baseX, baseY - 2 * z, 15 * z, 7.5 * z, 7 * z, '#22c55e', '#16a34a', '#15803d');
      // Rear delivery box
      drawIsoBox(baseX - 4 * z, baseY - 8 * z, 8 * z, 4 * z, 5 * z, '#166534', '#14532d', '#052e16');
      // Front shield + headlight
      drawIsoBox(baseX + 4 * z, baseY - 6 * z, 6 * z, 3 * z, 9 * z, '#4ade80', '#16a34a', '#15803d');
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(baseX + 6.5 * z, baseY - 3 * z, 1.6 * z, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 4-Wheeler EV (Compact, Family SUV, Luxury VIP)
      const isSUV = occ.driverId === 'family';
      const isVIP = occ.driverId === 'luxury';
      const bodyW = (isVIP ? 32 : isSUV ? 30 : 26) * z;
      const bodyH = (isVIP ? 16 : isSUV ? 15 : 13) * z;
      const bodyHeight = (isSUV ? 9 : 7.5) * z;

      // Lower chassis
      drawIsoBox(
        baseX,
        baseY,
        bodyW,
        bodyH,
        bodyHeight,
        occ.color,
        shadeHex(occ.color, -28),
        shadeHex(occ.color, -48)
      );

      // Tires on visible front-left / front-right flanks
      ctx.fillStyle = '#111827';
      const wheelOffsets = [
        { wx: -bodyW * 0.24, wy: bodyH * 0.42 },
        { wx: bodyW * 0.16, wy: bodyH * 0.68 }
      ];
      for (const wo of wheelOffsets) {
        ctx.beginPath();
        ctx.ellipse(baseX + wo.wx, baseY + wo.wy, 3.6 * z, 2.8 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(baseX + wo.wx, baseY + wo.wy, 1.4 * z, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
      }

      // Stepped-in cabin / greenhouse with glass windows
      const cabW = bodyW * (isSUV ? 0.68 : 0.58);
      const cabH = bodyH * (isSUV ? 0.68 : 0.58);
      const cabHeight = (isSUV ? 7.5 : 6) * z;
      drawIsoBox(
        baseX - 1 * z,
        baseY - bodyHeight + 1.5 * z,
        cabW,
        cabH,
        cabHeight,
        isVIP ? '#fef3c7' : shadeHex(occ.color, 18),
        '#1e3a8a',
        '#38bdf8'
      );

      // Headlights (front-right face) & taillights (rear-left)
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(baseX + bodyW * 0.22, baseY + bodyH * 0.36 - 2 * z, 2.5 * z, 2 * z);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(baseX - bodyW * 0.34, baseY + bodyH * 0.26 - 2 * z, 2.5 * z, 2 * z);

      // Charging cable connecting to bay pedestal when charging
      if (occ.state === 'charging') {
        const bayScreen = gridToScreen(tile.x, tile.y);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2 * z;
        ctx.beginPath();
        ctx.moveTo(bayScreen.x, bayScreen.y - 4 * z);
        ctx.quadraticCurveTo(bayScreen.x - 10 * z, bayScreen.y + 6 * z, baseX - 4 * z, baseY + 2 * z);
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1 * z;
        ctx.stroke();
      }
    }

    // Progress bar & vehicle tag when charging or idle
    if (occ.state === 'charging' || occ.state === 'idle') {
      const pct = Math.min(1, occ.kwhDone / occ.kwhNeed);
      const bw = 36 * z;
      const bh = 5.5 * z;
      const bx = baseX - bw / 2;
      const by = baseY - 26 * z;

      ctx.fillStyle = '#111827';
      ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
      ctx.fillStyle = occ.state === 'idle' ? '#f59e0b' : '#22c55e';
      ctx.fillRect(bx, by, bw * pct, bh);

      const tag = occ.state === 'idle'
        ? `${occ.label} • IDLE`
        : `${occ.label} ${Math.round(pct * 100)}%`;
      ctx.font = `800 ${Math.round(9.5 * z)}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.5;
      ctx.strokeText(tag, baseX, by - 4 * z);
      ctx.fillStyle = occ.state === 'idle' ? '#fef08a' : '#ffffff';
      ctx.fillText(tag, baseX, by - 4 * z);
    }
  }

  function drawPedestrian(ped) {
    const p = gridToScreen(ped.x, ped.y);
    const z = cam.zoom;
    const bob = Math.abs(Math.sin(performance.now() * 0.012 + ped.homeX)) * 2.2 * z;
    const stride = Math.sin(performance.now() * 0.012 + ped.homeX) * 2.2 * z;
    const px = p.x;
    const py = p.y + 14 * z;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(px, py + 2 * z, 4.5 * z, 2.2 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    // Legs (animated stride)
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.2 * z;
    ctx.beginPath();
    ctx.moveTo(px - 1.5 * z, py - 4 * z - bob);
    ctx.lineTo(px - 2 * z - stride, py + 1 * z);
    ctx.moveTo(px + 1.5 * z, py - 4 * z - bob);
    ctx.lineTo(px + 2 * z + stride, py + 1 * z);
    ctx.stroke();

    // Torso / Jacket
    ctx.fillStyle = ped.color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px - 3.8 * z, py - 11.5 * z - bob, 7.6 * z, 8 * z, 2 * z);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(px, py - 14.5 * z - bob, 3.2 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair / Ojol Helmet
    ctx.fillStyle = ped.color === '#16a34a' ? '#22c55e' : '#292524';
    ctx.beginPath();
    ctx.arc(px, py - 15.6 * z - bob, 3.2 * z, Math.PI, 0);
    ctx.fill();
  }

  function shadeHex(hex, amt) {
    const num = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, (num >> 16) + amt));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 0x00ff) + amt));
    const b = Math.max(0, Math.min(255, (num & 0x0000ff) + amt));
    return `rgb(${r},${g},${b})`;
  }

  // Tile Interaction (Build / Inspect / Repair / Demolish)
  function handleTileClick(gx, gy) {
    const tile = state.grid[gy][gx];

    if (selectedTool === 'inspect') {
      selectedTile = { x: gx, y: gy };
      renderInspector(tile);
      SFX.playClick();
      return;
    }

    if (selectedTool === 'repair') {
      if (tile.building && (tile.broken || tile.health < 95)) {
        if (state.cash < 750000) return showToast('Need Rp 750,000 to repair.');
        state.cash -= 750000;
        tile.health = 100;
        tile.broken = false;
        SFX.playBuild();
        addPopup(gx, gy, 'Repaired!', '#93c5fd');
        if (selectedTile && selectedTile.x === gx && selectedTile.y === gy) renderInspector(tile);
      }
      return;
    }

    if (selectedTool === 'demolish') {
      if (tile.ground === 'road') return showToast('Cannot demolish main road.');
      if (tile.building) {
        const def = D.BUILDINGS[tile.building];
        const refund = Math.round((def.cost || 0) * 0.5);
        state.cash += refund;
        tile.building = null;
        tile.occupant = null;
        tile.broken = false;
        SFX.playBuild();
        addPopup(gx, gy, `+${formatRp(refund)}`, '#fca5a5');
      } else if (tile.ground !== 'grass') {
        tile.ground = 'grass';
        SFX.playBuild();
      }
      return;
    }

    // Place building or ground
    const def = D.BUILDINGS[selectedTool];
    if (!def) return;
    if (tile.ground === 'road') return showToast('Cannot build on the entry road.');
    if (state.cash < def.cost) return showToast(`Need ${formatRp(def.cost)}!`);

    if (def.isGround) {
      if (tile.ground === def.id) return;
      state.cash -= def.cost;
      tile.ground = def.id;
      SFX.playBuild();
      addPopup(gx, gy, def.name, '#e2e8f0');
    } else {
      if (tile.building) return showToast('Tile already occupied. Bulldoze first.');
      state.cash -= def.cost;
      tile.building = def.id;
      tile.health = 100;
      tile.broken = false;
      tile.occupant = null;
      SFX.playBuild();
      addPopup(gx, gy, def.name, '#fde047');
    }
  }

  function renderInspector(tile) {
    inspPanel.hidden = false;
    const def = tile.building ? D.BUILDINGS[tile.building] : null;
    inspTitle.textContent = def ? `${def.name} (${tile.x},${tile.y})` : `Tile (${tile.x},${tile.y}) • ${tile.ground}`;

    let html = '';
    inspActions.innerHTML = '';

    if (def) {
      html += `<div>Condition: <strong>${Math.round(tile.health)}%</strong> ${tile.broken ? '(FAULTED)' : ''}</div>`;
      if (def.isCharger) {
        html += `<div>Power: <strong>${def.kw} kW</strong> (${def.speed} kWh/hr)</div>`;
        html += `<div>Lifetime Rev: <strong>${formatRp(tile.revenueTotal)}</strong></div>`;
        if (tile.occupant) {
          const o = tile.occupant;
          html += `<div>Driver: <strong>${o.label}</strong> (${o.state.toUpperCase()})</div>`;
          html += `<div>Charge: <strong>${Math.round(o.kwhDone)} / ${o.kwhNeed} kWh</strong></div>`;
          if (o.state === 'idle') {
            const btnNudge = document.createElement('button');
            btnNudge.type = 'button';
            btnNudge.className = 'btn-tycoon btn-accent';
            btnNudge.textContent = 'Nudge Driver Out';
            btnNudge.onclick = () => {
              o.state = 'leaving';
              SFX.playClick();
              renderInspector(tile);
            };
            inspActions.appendChild(btnNudge);
          }
        } else {
          html += `<div>Status: <strong>Open for arrival</strong></div>`;
        }
      } else {
        html += `<div>${def.meta}</div>`;
      }

      if (tile.broken || tile.health < 90) {
        const btnFix = document.createElement('button');
        btnFix.type = 'button';
        btnFix.className = 'btn-tycoon';
        btnFix.textContent = 'Repair (Rp 750k)';
        btnFix.onclick = () => {
          if (state.cash < 750000) return showToast('Not enough cash.');
          state.cash -= 750000;
          tile.health = 100;
          tile.broken = false;
          SFX.playBuild();
          renderInspector(tile);
        };
        inspActions.appendChild(btnFix);
      }
    } else {
      html = `<div>Empty ${tile.ground} tile. Select a charger or path from the bottom dock to build here.</div>`;
    }

    inspBody.innerHTML = html;
  }

  // UI Rendering
  function renderPalette() {
    buildPalette.innerHTML = '';
    if (activeCategory === 'tools') {
      for (const tool of D.TOOLS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'build-card' + (selectedTool === tool.id ? ' selected' : '');
        btn.innerHTML = `
          <span class="build-card-title">${tool.name}</span>
          <span class="build-card-meta">${tool.meta}</span>
        `;
        btn.onclick = () => {
          selectedTool = tool.id;
          SFX.playClick();
          renderPalette();
        };
        buildPalette.appendChild(btn);
      }
      return;
    }

    const items = Object.values(D.BUILDINGS).filter((b) => b.cat === activeCategory);
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'build-card' + (selectedTool === item.id ? ' selected' : '');
      btn.innerHTML = `
        <span class="build-card-title">${item.name}</span>
        <span class="build-card-cost">${formatRp(item.cost)}</span>
        <span class="build-card-meta">${item.meta}</span>
      `;
      btn.onclick = () => {
        selectedTool = item.id;
        SFX.playClick();
        renderPalette();
      };
      buildPalette.appendChild(btn);
    }
  }

  function updateHUD() {
    const m = computeSiteMetrics();
    uiCash.textContent = formatRp(state.cash);
    uiGridText.textContent = `${m.netGridDraw} / ${m.gridCapacity} kW`;
    const pct = Math.min(100, Math.round((m.netGridDraw / Math.max(1, m.gridCapacity)) * 100));
    uiGridBar.style.width = pct + '%';
    uiGridBar.style.backgroundColor = pct > 90 ? '#ef4444' : pct > 70 ? '#f59e0b' : '#22c55e';

    uiBess.textContent = `${Math.round(state.bessStored)} / ${m.bessMax} kWh`;
    uiRating.textContent = `${state.rating.toFixed(1)} ★`;

    const hh = String(Math.floor(state.gameMinutes / 60) % 24).padStart(2, '0');
    const mm = String(Math.floor(state.gameMinutes % 60)).padStart(2, '0');
    uiClock.textContent = `${hh}:${mm} • ${m.isPeak ? 'PEAK' : 'NORMAL'}`;
    uiTariffCost.textContent = `PLN ${formatRp(m.plnCost)}/kWh`;

    uiQueue.textContent = `${state.queue.length} / 4 waiting`;
    uiSellPrice.textContent = `${formatRp(state.sellPrice)}/kWh`;
    uiIdleFee.textContent = state.idleFeeEnabled ? 'ON' : 'OFF';
    siteBadge.textContent = getSite().name;
    breakerAlert.hidden = !state.breakerTripped;

    if (selectedTile && !inspPanel.hidden) {
      renderInspector(state.grid[selectedTile.y][selectedTile.x]);
    }
  }

  function renderSitesDialog() {
    sitesBody.innerHTML = '';
    for (const s of D.SITES) {
      const unlocked = state.unlockedSites.includes(s.id);
      const isCurrent = state.siteId === s.id;
      const canUnlock = state.cash >= s.unlockCash && state.rating >= s.unlockRating;

      const row = document.createElement('div');
      row.className = 'site-option';
      row.innerHTML = `
        <div>
          <strong>${s.name}</strong><br>
          <small>${s.desc} (Rent: ${formatRp(s.rentPerHour)}/hr)</small>
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-tycoon' + (isCurrent ? '' : ' btn-accent');
      if (isCurrent) {
        btn.textContent = 'Active';
        btn.disabled = true;
      } else if (unlocked) {
        btn.textContent = 'Switch';
        btn.onclick = () => {
          switchSite(s.id);
          sitesDialog.close();
        };
      } else {
        btn.textContent = `Unlock (${formatRp(s.unlockCash)}, ${s.unlockRating}★)`;
        btn.disabled = !canUnlock;
        btn.onclick = () => {
          state.cash -= s.unlockCash;
          state.unlockedSites.push(s.id);
          switchSite(s.id);
          sitesDialog.close();
        };
      }
      row.appendChild(btn);
      sitesBody.appendChild(row);
    }
  }

  function switchSite(siteId) {
    const keepCash = state.cash;
    const keepRating = state.rating;
    const keepUnlocked = state.unlockedSites;
    state = createInitialState(siteId);
    state.cash = keepCash;
    state.rating = keepRating;
    state.unlockedSites = keepUnlocked;
    selectedTile = null;
    inspPanel.hidden = true;
    saveGame();
    showToast(`Moved to ${getSite().name}!`);
  }

  // Input & Event Listeners
  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
  }

  canvas.addEventListener('pointerdown', (e) => {
    cam.dragging = true;
    cam.moved = false;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    hoveredTile = screenToGrid(sx, sy);

    if (cam.dragging) {
      const dx = e.clientX - cam.lastX;
      const dy = e.clientY - cam.lastY;
      if (Math.hypot(dx, dy) > 4) cam.moved = true;
      cam.x += dx;
      cam.y += dy;
      cam.lastX = e.clientX;
      cam.lastY = e.clientY;
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!cam.moved) {
      const rect = canvas.getBoundingClientRect();
      const tilePos = screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
      if (tilePos) handleTileClick(tilePos.x, tilePos.y);
    }
    cam.dragging = false;
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    cam.zoom = Math.max(0.6, Math.min(2.0, cam.zoom * factor));
  }, { passive: false });

  document.querySelectorAll('.cat-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.cat-tab').forEach((t) => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      activeCategory = tab.dataset.cat;
      if (activeCategory === 'tools') selectedTool = 'inspect';
      renderPalette();
    });
  });

  document.querySelectorAll('.speed-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      simSpeed = Number(btn.dataset.speed);
      document.querySelectorAll('.speed-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      SFX.playClick();
    });
  });

  document.getElementById('btn-price-down').onclick = () => {
    state.sellPrice = Math.max(D.MIN_SELL_PRICE, state.sellPrice - D.PRICE_STEP);
    SFX.playClick();
  };

  document.getElementById('btn-price-up').onclick = () => {
    state.sellPrice = Math.min(D.MAX_SELL_PRICE, state.sellPrice + D.PRICE_STEP);
    SFX.playClick();
  };

  document.getElementById('btn-idle-fee').onclick = (e) => {
    state.idleFeeEnabled = !state.idleFeeEnabled;
    e.currentTarget.setAttribute('aria-pressed', String(state.idleFeeEnabled));
    SFX.playClick();
  };

  document.getElementById('btn-reset-breaker').onclick = () => {
    state.breakerTripped = false;
    overloadTimer = 0;
    SFX.playBuild();
  };

  document.getElementById('btn-insp-close').onclick = () => {
    inspPanel.hidden = true;
    selectedTile = null;
  };

  document.getElementById('btn-sound').onclick = (e) => {
    const next = !SFX.isEnabled();
    SFX.setEnabled(next);
    e.currentTarget.textContent = next ? 'SFX: On' : 'SFX: Off';
    e.currentTarget.setAttribute('aria-pressed', String(next));
  };

  document.getElementById('btn-sites').onclick = renderSitesDialog;

  document.getElementById('btn-reset-save').onclick = () => {
    localStorage.removeItem(SAVE_KEY);
    state = createInitialState('neighborhood');
    selectedTile = null;
    inspPanel.hidden = true;
    sitesDialog.close();
    showToast('Station reset!');
  };

  // Main Loop
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  loadGame();
  renderPalette();
  updateHUD();

  let lastFrame = performance.now();
  let hudAccum = 0;
  let saveAccum = 0;

  function loop(now) {
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;

    updateSim(dt);
    render();

    hudAccum += dt;
    if (hudAccum >= 0.2) {
      updateHUD();
      hudAccum = 0;
    }

    saveAccum += dt;
    if (saveAccum >= 5) {
      saveGame();
      saveAccum = 0;
    }

    requestAnimationFrame(loop);
  }

  window.addEventListener('beforeunload', saveGame);
  requestAnimationFrame(loop);
})();
