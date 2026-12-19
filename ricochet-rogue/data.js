(function (root) {
  'use strict';

  const CONFIG = {
    BOARD_W: 420,
    BOARD_H: 640,
    COLS: 7,
    ROWS: 9,
    TOP_PAD: 44,
    SIDE_PAD: 0,
    CELL_W: 60,
    CELL_H: 52,
    BRICK_PAD: 3,
    LAUNCH_Y: 598,
    BALL_RADIUS: 7,
    MINI_RADIUS: 4.8,
    BALL_SPEED: 540,
    LAUNCH_INTERVAL: 0.055,
    FIXED_DT: 1 / 120,
    MAX_FRAME_DT: 0.05,
    MIN_VY_RATIO: 0.12,
    MAX_BALLS: 120,
    MAX_PARTICLES: 250,
    FAST_FORWARD_DELAY: 4.0,
    RECALL_DELAY: 10.0,
    DANGER_ROW: 8,
    TARGET_BOSS_WAVE: 30,
    BOSS_WAVES: [10, 20, 30],
    DRAFT_INTERVAL: 2,
    INITIAL_BALLS: 5,
    BOMB_CHAIN_DELAY: 0.045,
  };

  CONFIG.DANGER_Y = CONFIG.TOP_PAD + CONFIG.DANGER_ROW * CONFIG.CELL_H;

  const PALETTE = {
    board: '#14181F',
    surface: '#1C222C',
    border: '#323C4A',
    ink: '#F2EFE9',
    muted: '#B7C0CC',
    blueDark: '#2A5C7A',
    blueLight: '#62A4C4',
    amber: '#E09F3E',
    accent: '#D95D39',
    steel: '#455264',
    steelCracked: '#5A6A80',
  };

  function createRng(seed) {
    let a = seed >>> 0;
    return function next() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeSeed() {
    return (Math.floor(Math.random() * 900000) + 100000) >>> 0;
  }

  const BALL_DEFS = {
    standard: {
      id: 'standard',
      name: 'Standard',
      glyph: 'O',
      color: '#F2EFE9',
      ink: '#14181F',
      role: 'Baseline',
      rarity: 'common',
      baseDmg: [1, 2, 3],
      speedMult: 1.0,
      describe(lv) {
        return `${this.baseDmg[lv - 1]} damage per hit, steady bounce.`;
      },
    },
    splitter: {
      id: 'splitter',
      name: 'Splitter',
      glyph: 'Y',
      color: '#62A4C4',
      ink: '#14181F',
      role: 'Swarm',
      rarity: 'common',
      baseDmg: [1, 1.5, 2],
      miniCount: [2, 2, 3],
      triggerHit: 3,
      speedMult: 1.0,
      describe(lv) {
        const count = this.miniCount[lv - 1];
        return `Every 3rd hit spawns ${count} mini-balls (0.5x dmg).`;
      },
    },
    piercer: {
      id: 'piercer',
      name: 'Piercer',
      glyph: '/',
      color: '#E09F3E',
      ink: '#14181F',
      role: 'Line break',
      rarity: 'uncommon',
      baseDmg: [1.5, 2, 3],
      maxPierces: [2, 3, 4],
      speedMult: 1.05,
      describe(lv) {
        return `Passes through lethal bricks (up to ${this.maxPierces[lv - 1]} per volley).`;
      },
    },
    spark: {
      id: 'spark',
      name: 'Spark',
      glyph: '+',
      color: '#D95D39',
      ink: '#14181F',
      role: 'Chain AoE',
      rarity: 'uncommon',
      baseDmg: [1, 1.5, 2],
      splashRatio: [0.5, 0.75, 1.0],
      speedMult: 1.0,
      describe(lv) {
        const pct = Math.round(this.splashRatio[lv - 1] * 100);
        return `Splashes ${pct}% dmg to 1 random neighbor on hit.`;
      },
    },
    heavy: {
      id: 'heavy',
      name: 'Heavy',
      glyph: 'H',
      color: '#B7C0CC',
      ink: '#14181F',
      role: 'Boss killer',
      rarity: 'uncommon',
      baseDmg: [2.5, 3.5, 5],
      speedMult: 0.8,
      describe(lv) {
        return `${this.baseDmg[lv - 1]} dmg, 20% slower, triggers heavy hitstop.`;
      },
    },
    magnet: {
      id: 'magnet',
      name: 'Magnet',
      glyph: 'M',
      color: '#62A4C4',
      ink: '#14181F',
      role: 'Control',
      rarity: 'uncommon',
      baseDmg: [1, 1.5, 2.5],
      steer: [0.22, 0.34, 0.46],
      speedMult: 1.0,
      describe(lv) {
        return `Curves toward the lowest-HP brick after wall bounces.`;
      },
    },
    catalyst: {
      id: 'catalyst',
      name: 'Catalyst',
      glyph: 'X',
      color: '#E09F3E',
      ink: '#14181F',
      role: 'Combo fuel',
      rarity: 'rare',
      baseDmg: [0.5, 1, 1.5],
      markBonus: [0.5, 0.65, 0.8],
      speedMult: 1.0,
      describe(lv) {
        const pct = Math.round(this.markBonus[lv - 1] * 100);
        return `Marks hit bricks so all other hits deal +${pct}% dmg.`;
      },
    },
    echo: {
      id: 'echo',
      name: 'Echo',
      glyph: 'E',
      color: '#D95D39',
      ink: '#14181F',
      role: 'Late spike',
      rarity: 'rare',
      baseDmg: [1, 1.5, 2],
      comboStep: [20, 15, 10],
      speedMult: 1.02,
      describe(lv) {
        return `Adds +1 dmg per ${this.comboStep[lv - 1]} combo hits this volley (max +12).`;
      },
    },
  };

  const BALL_LIST = Object.values(BALL_DEFS);

  const RELIC_DEFS = {
    static_edges: {
      id: 'static_edges',
      name: 'Static Edges',
      glyph: 'SE',
      hook: 'onWallBounce',
      desc: 'Wall bounces add +10% ball dmg this volley (max +100%).',
    },
    chain_fuse: {
      id: 'chain_fuse',
      name: 'Chain Fuse',
      glyph: 'CF',
      hook: 'onBrickBreak',
      desc: 'Breaking a brick hits left and right neighbors for 15% of its max HP.',
    },
    overclock: {
      id: 'overclock',
      name: 'Overclock',
      glyph: 'OC',
      hook: 'onVolleyStart',
      desc: 'First 3 balls fired move 25% faster and deal +1 base damage.',
    },
    bumper_tax: {
      id: 'bumper_tax',
      name: 'Bumper Tax',
      glyph: 'BT',
      hook: 'onBrickHit',
      desc: 'Every 15th volley hit spawns a bonus Standard ball at launch.',
    },
    shatter_shield: {
      id: 'shatter_shield',
      name: 'Shatter Shield',
      glyph: 'SS',
      hook: 'onWaveClear',
      desc: 'Full board clear grants +1 Barrier against the danger line.',
    },
    sharp_angles: {
      id: 'sharp_angles',
      name: 'Sharp Angles',
      glyph: 'SA',
      hook: 'onBrickHit',
      desc: 'Corner hits deal 2x damage with a metallic ping.',
    },
    afterburner: {
      id: 'afterburner',
      name: 'Afterburner',
      glyph: 'AB',
      hook: 'onBrickBreak',
      desc: 'Every 3rd brick broken by one ball triggers a shockwave pulse.',
    },
    compound_interest: {
      id: 'compound_interest',
      name: 'Compound Interest',
      glyph: 'CI',
      hook: 'onVolleyStart',
      desc: 'Ending a volley at 100+ combo gives +1 base damage next wave.',
    },
  };

  const RELIC_LIST = Object.values(RELIC_DEFS);

  const BOSS_DEFS = {
    10: { name: 'Iron Bulwark', cols: 2, rows: 1, hpMult: 11.5, armored: true },
    20: { name: 'Reactor Core', cols: 2, rows: 2, hpMult: 18.0, armored: false },
    30: { name: 'The Monolith', cols: 2, rows: 2, hpMult: 28.0, armored: true, isFinal: true },
  };

  function getBrickHpColor(hpRatio, type) {
    if (type === 'bomb') return { bg: PALETTE.accent, fg: PALETTE.ink };
    if (type === 'laser_row' || type === 'laser_col') return { bg: PALETTE.amber, fg: PALETTE.board };
    if (type === 'steel') return { bg: hpRatio > 0.5 ? PALETTE.steel : PALETTE.steelCracked, fg: PALETTE.ink };
    if (type === 'splitter') return { bg: PALETTE.blueLight, fg: PALETTE.board };
    if (type === 'boss') return { bg: PALETTE.accent, fg: PALETTE.board };
    if (hpRatio > 0.66) return { bg: PALETTE.blueDark, fg: PALETTE.ink };
    if (hpRatio > 0.33) return { bg: PALETTE.blueLight, fg: PALETTE.board };
    return { bg: PALETTE.ink, fg: PALETTE.board };
  }

  function getBaseWaveHp(wave) {
    return Math.round(2 + wave * 1.65 + Math.pow(wave, 1.32) * 0.42);
  }

  function pickNextBossWave(wave) {
    for (let i = 0; i < CONFIG.BOSS_WAVES.length; i++) {
      if (wave <= CONFIG.BOSS_WAVES[i]) return CONFIG.BOSS_WAVES[i];
    }
    return Math.ceil(wave / 10) * 10;
  }

  function generateWaveEntities(wave, rng, nextId) {
    const entities = [];
    const baseHp = getBaseWaveHp(wave);

    const bossDef = BOSS_DEFS[wave] || (wave > CONFIG.TARGET_BOSS_WAVE && wave % 10 === 0
      ? { name: `Monolith Mk.${Math.floor(wave / 10)}`, cols: 2, rows: 2, hpMult: 26 + wave * 0.25, armored: true, isFinal: false }
      : null);

    if (bossDef) {
      const startCol = Math.floor((CONFIG.COLS - bossDef.cols) / 2);
      const bossHp = Math.max(40, Math.round(baseHp * bossDef.hpMult));
      entities.push({
        id: nextId(),
        type: 'boss',
        name: bossDef.name,
        col: startCol,
        row: 0,
        colSpan: bossDef.cols,
        rowSpan: bossDef.rows,
        hp: bossHp,
        maxHp: bossHp,
        armored: Boolean(bossDef.armored),
        isFinal: Boolean(bossDef.isFinal),
        marked: false,
        hitFlash: 0,
      });

      const flankCols = [0, 1, CONFIG.COLS - 2, CONFIG.COLS - 1].filter(
        (c) => c < startCol || c >= startCol + bossDef.cols
      );
      flankCols.forEach((col, i) => {
        if (i % 2 === 0 || wave >= 20) {
          entities.push({
            id: nextId(),
            type: i === 0 ? 'bomb' : 'standard',
            col,
            row: 0,
            colSpan: 1,
            rowSpan: 1,
            hp: Math.max(2, Math.round(baseHp * 0.85)),
            maxHp: Math.max(2, Math.round(baseHp * 0.85)),
            marked: false,
            hitFlash: 0,
          });
        }
      });
      return entities;
    }

    // Standard wave row: 3 to 5 occupied columns, escalating density.
    const cols = [0, 1, 2, 3, 4, 5, 6];
    for (let i = cols.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = cols[i];
      cols[i] = cols[j];
      cols[j] = tmp;
    }

    const minCount = wave <= 2 ? 3 : wave <= 6 ? 4 : 4;
    const maxCount = wave <= 3 ? 4 : wave <= 12 ? 5 : 6;
    const count = minCount + Math.floor(rng() * (maxCount - minCount + 1));
    const chosen = cols.slice(0, count);

    chosen.forEach((col, idx) => {
      const roll = rng();
      let type = 'standard';
      let hp = Math.max(1, Math.round(baseHp * (0.8 + rng() * 0.55)));

      if (wave >= 3 && idx === 0 && roll < 0.22) {
        type = 'bomb';
        hp = Math.max(2, Math.round(baseHp * 0.7));
      } else if (wave >= 4 && roll > 0.86) {
        type = rng() < 0.5 ? 'laser_row' : 'laser_col';
        hp = Math.max(2, Math.round(baseHp * 0.75));
      } else if (wave >= 2 && roll >= 0.72 && roll <= 0.86) {
        type = 'steel';
        hp = Math.max(3, Math.round(baseHp * 1.15));
      } else if (wave >= 2 && idx === 1 && roll < 0.16) {
        type = 'splitter';
        hp = Math.max(2, Math.round(baseHp * 0.7));
      }

      entities.push({
        id: nextId(),
        type,
        col,
        row: 0,
        colSpan: 1,
        rowSpan: 1,
        hp,
        maxHp: hp,
        marked: false,
        hitFlash: 0,
      });
    });

    // Occasionally drop a bumper pin on an open column for bounce chaos.
    if (wave >= 2 && rng() < 0.26) {
      const free = cols.slice(count);
      if (free.length > 0) {
        entities.push({
          id: nextId(),
          type: 'bumper',
          col: free[0],
          row: 0,
          colSpan: 1,
          rowSpan: 1,
          hp: 99999,
          maxHp: 99999,
          ttl: 4,
          marked: false,
          hitFlash: 0,
        });
      }
    }

    return entities;
  }

  function generateDraftChoices(deck, ownedRelics, rng, guaranteedUpgrade) {
    const pool = [];

    // Ball upgrades (Lv 1 -> Lv 3)
    const upgradeable = [];
    const seenTypes = new Set();
    deck.forEach((b) => {
      if (b.level < 3 && !seenTypes.has(b.type)) {
        seenTypes.add(b.type);
        upgradeable.push(b);
      }
    });
    upgradeable.forEach((b) => {
      const def = BALL_DEFS[b.type];
      pool.push({
        kind: 'upgrade',
        ballType: b.type,
        level: b.level + 1,
        title: `${def.name} Lv ${b.level + 1}`,
        tag: 'Upgrade',
        glyph: def.glyph,
        color: def.color,
        desc: def.describe(b.level + 1),
        weight: guaranteedUpgrade ? 2.4 : 1.4,
      });
    });

    // New special balls
    BALL_LIST.forEach((def) => {
      if (def.id === 'standard') return;
      pool.push({
        kind: 'ball',
        ballType: def.id,
        level: guaranteedUpgrade ? 2 : 1,
        title: guaranteedUpgrade ? `${def.name} Lv 2` : def.name,
        tag: def.role,
        glyph: def.glyph,
        color: def.color,
        desc: def.describe(guaranteedUpgrade ? 2 : 1),
        weight: def.rarity === 'rare' ? 0.7 : 1.15,
      });
    });

    // Passive relics not yet owned
    RELIC_LIST.forEach((relic) => {
      if (ownedRelics.has(relic.id)) return;
      pool.push({
        kind: 'relic',
        relicId: relic.id,
        title: relic.name,
        tag: 'Relic',
        glyph: relic.glyph,
        color: PALETTE.amber,
        desc: relic.desc,
        weight: guaranteedUpgrade ? 1.8 : 1.0,
      });
    });

    // Always allow a safe +2 Standard balls fallback if pool gets small.
    pool.push({
      kind: 'pack',
      ballType: 'standard',
      count: 2,
      title: 'Twin Standard',
      tag: 'Volley +2',
      glyph: '+2',
      color: PALETTE.ink,
      desc: 'Add 2 Standard balls to your volley queue.',
      weight: 0.75,
    });

    const picks = [];
    const usedKeys = new Set();

    let guard = 0;
    while (picks.length < 3 && guard < 40 && pool.length > 0) {
      guard++;
      const total = pool.reduce((sum, item) => sum + item.weight, 0);
      let r = rng() * total;
      let chosen = pool[0];
      for (let i = 0; i < pool.length; i++) {
        r -= pool[i].weight;
        if (r <= 0) {
          chosen = pool[i];
          break;
        }
      }
      const key = `${chosen.kind}:${chosen.ballType || chosen.relicId || chosen.title}`;
      if (usedKeys.has(key)) continue;
      usedKeys.add(key);
      picks.push(chosen);
    }

    return picks;
  }

  root.RicochetData = {
    CONFIG,
    PALETTE,
    BALL_DEFS,
    BALL_LIST,
    RELIC_DEFS,
    RELIC_LIST,
    BOSS_DEFS,
    createRng,
    makeSeed,
    getBrickHpColor,
    getBaseWaveHp,
    pickNextBossWave,
    generateWaveEntities,
    generateDraftChoices,
  };
})(typeof window !== 'undefined' ? window : globalThis);
