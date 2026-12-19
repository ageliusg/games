(function (root) {
  'use strict';

  const Data = root.RicochetData || require('./data.js').RicochetData;
  const { CONFIG, BALL_DEFS, createRng, makeSeed, generateWaveEntities, generateDraftChoices } = Data;

  class RicochetEngine {
    constructor(seed, callbacks) {
      this.callbacks = callbacks || {};
      this.reset(seed);
    }

    reset(seed) {
      this.seed = seed >>> 0 || makeSeed();
      this.rng = createRng(this.seed);
      this.idCounter = 1;

      this.phase = 'aim'; // aim | volley | draft | victory | gameover
      this.wave = 1;
      this.score = 0;
      this.totalDamage = 0;
      this.bestCombo = 0;
      this.combo = 0;
      this.lastVolleyCombo = 0;
      this.compoundBonus = 0;
      this.volleyHits = 0;
      this.volleyTime = 0;
      this.speedMult = 1;
      this.recalling = false;

      this.launchX = CONFIG.BOARD_W / 2;
      this.nextLaunchX = null;
      this.barriers = 0;
      this.rerolls = 1;
      this.endlessMode = false;
      this.bossClearedThisVolley = false;
      this.draftChoices = [];

      this.deck = [];
      for (let i = 0; i < CONFIG.INITIAL_BALLS; i++) {
        this.deck.push({ id: this.nextId(), type: 'standard', level: 1 });
      }
      this.relics = new Set();
      this.unlockedCodex = new Set(['standard']);

      this.bricks = [];
      this.balls = [];
      this.launchQueue = [];
      this.launchTimer = 0;
      this.pendingExplosions = [];
      this.activeBeams = [];
      this.hitstop = 0;

      this.spawnWaveRow(1);
    }

    nextId() {
      return this.idCounter++;
    }

    emit(event, payload) {
      if (this.callbacks && typeof this.callbacks[event] === 'function') {
        this.callbacks[event](payload);
      }
    }

    getBrickRect(brick) {
      const p = CONFIG.BRICK_PAD;
      return {
        x: CONFIG.SIDE_PAD + brick.col * CONFIG.CELL_W + p,
        y: CONFIG.TOP_PAD + brick.row * CONFIG.CELL_H + p,
        w: brick.colSpan * CONFIG.CELL_W - p * 2,
        h: brick.rowSpan * CONFIG.CELL_H - p * 2,
      };
    }

    getActiveBoss() {
      for (let i = 0; i < this.bricks.length; i++) {
        if (this.bricks[i].type === 'boss') return this.bricks[i];
      }
      return null;
    }

    spawnWaveRow(waveNum) {
      const newItems = generateWaveEntities(waveNum, this.rng, () => this.nextId());
      for (let i = 0; i < newItems.length; i++) {
        const b = newItems[i];
        this.bricks.push(b);
        this.unlockedCodex.add(`brick:${b.type}`);
      }
    }

    fireVolley(angleRad) {
      if (this.phase !== 'aim') return false;
      const clampedAngle = Math.max(-Math.PI + 0.17, Math.min(-0.17, angleRad));
      this.phase = 'volley';
      this.combo = 0;
      this.volleyHits = 0;
      this.volleyTime = 0;
      this.recalling = false;
      this.nextLaunchX = null;
      this.bossClearedThisVolley = false;
      this.pendingExplosions = [];
      this.activeBeams = [];

      // Clear per-volley Catalyst marks.
      for (let i = 0; i < this.bricks.length; i++) {
        this.bricks[i].marked = false;
      }

      // Hook: onVolleyStart
      this.compoundBonus = (this.relics.has('compound_interest') && this.lastVolleyCombo >= 100) ? 1 : 0;

      this.launchQueue = this.deck.map((entry, idx) => ({
        type: entry.type,
        level: entry.level,
        index: idx,
        angle: clampedAngle,
      }));
      this.launchTimer = 0;
      this.spawnFromQueue();
      this.emit('volleyStart', { count: this.launchQueue.length + this.balls.length });
      return true;
    }

    spawnFromQueue() {
      if (this.launchQueue.length === 0) return;
      const spec = this.launchQueue.shift();
      const def = BALL_DEFS[spec.type] || BALL_DEFS.standard;
      const overclock = this.relics.has('overclock') && spec.index < 3;
      const speed = CONFIG.BALL_SPEED * def.speedMult * (overclock ? 1.25 : 1.0);
      const vx = Math.cos(spec.angle) * speed;
      const vy = Math.sin(spec.angle) * speed;

      this.balls.push(this.createBall({
        x: this.launchX,
        y: CONFIG.LAUNCH_Y,
        vx,
        vy,
        speed,
        type: spec.type,
        level: spec.level,
        radius: CONFIG.BALL_RADIUS,
        bonusBaseDmg: (overclock ? 1 : 0) + this.compoundBonus,
        isMini: false,
      }));
    }

    createBall(opts) {
      return {
        id: this.nextId(),
        x: opts.x,
        y: opts.y,
        vx: opts.vx,
        vy: opts.vy,
        speed: opts.speed,
        type: opts.type,
        level: opts.level,
        radius: opts.radius,
        bonusBaseDmg: opts.bonusBaseDmg || 0,
        wallBonus: 0,
        hits: 0,
        piercesUsed: 0,
        bricksBroken: 0,
        splitNodeIds: new Set(),
        isMini: Boolean(opts.isMini),
        trail: [],
      };
    }

    enforceMinVy(ball) {
      const minVy = ball.speed * CONFIG.MIN_VY_RATIO;
      if (Math.abs(ball.vy) < minVy) {
        const signY = ball.vy === 0 ? 1 : Math.sign(ball.vy);
        const signX = ball.vx === 0 ? 1 : Math.sign(ball.vx);
        ball.vy = signY * minVy;
        const magX = Math.sqrt(Math.max(0.01, ball.speed * ball.speed - ball.vy * ball.vy));
        ball.vx = signX * magX;
      }
    }

    step(dt) {
      if (this.phase !== 'volley') return;

      // Update transient visual beams even during hitstop.
      for (let i = this.activeBeams.length - 1; i >= 0; i--) {
        this.activeBeams[i].life -= dt;
        if (this.activeBeams[i].life <= 0) this.activeBeams.splice(i, 1);
      }

      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - dt);
        return;
      }

      const simDt = dt * (this.recalling ? 3.5 : this.speedMult);
      this.volleyTime += dt;

      // Staggered ball launch.
      if (this.launchQueue.length > 0 && !this.recalling) {
        this.launchTimer -= simDt;
        if (this.launchTimer <= 0) {
          this.spawnFromQueue();
          this.launchTimer = CONFIG.LAUNCH_INTERVAL;
        }
      }

      // Staggered bomb chains.
      for (let i = this.pendingExplosions.length - 1; i >= 0; i--) {
        const exp = this.pendingExplosions[i];
        exp.timer -= simDt;
        if (exp.timer <= 0) {
          this.pendingExplosions.splice(i, 1);
          this.detonateBomb(exp.col, exp.row, exp.dmg);
        }
      }

      // Substep each ball to prevent tunneling through thin bricks/corners.
      const toRemove = [];
      for (let i = 0; i < this.balls.length; i++) {
        const ball = this.balls[i];
        if (this.recalling) {
          const targetX = this.nextLaunchX !== null ? this.nextLaunchX : this.launchX;
          const dx = targetX - ball.x;
          const dy = CONFIG.LAUNCH_Y - ball.y;
          const dist = Math.hypot(dx, dy);
          const pull = 920 * dt;
          if (dist <= pull + 6) {
            toRemove.push(i);
          } else {
            ball.x += (dx / dist) * pull;
            ball.y += (dy / dist) * pull;
          }
          continue;
        }

        const stepDist = ball.speed * simDt;
        const maxMove = 0.4 * ball.radius;
        const substeps = Math.max(1, Math.min(8, Math.ceil(stepDist / maxMove)));
        const subDt = simDt / substeps;
        let returned = false;

        for (let s = 0; s < substeps; s++) {
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;

          // Wall bounces.
          if (ball.x - ball.radius < 0) {
            ball.x = ball.radius + 0.01;
            ball.vx = Math.abs(ball.vx);
            this.onWallBounce(ball);
          } else if (ball.x + ball.radius > CONFIG.BOARD_W) {
            ball.x = CONFIG.BOARD_W - ball.radius - 0.01;
            ball.vx = -Math.abs(ball.vx);
            this.onWallBounce(ball);
          }
          if (ball.y - ball.radius < 0) {
            ball.y = ball.radius + 0.01;
            ball.vy = Math.abs(ball.vy);
            this.onWallBounce(ball);
          }

          // Bottom return edge.
          if (ball.y > CONFIG.LAUNCH_Y + 6) {
            if (this.nextLaunchX === null && !ball.isMini) {
              this.nextLaunchX = Math.max(24, Math.min(CONFIG.BOARD_W - 24, ball.x));
            }
            returned = true;
            break;
          }

          this.resolveBallBricks(ball);
        }

        if (returned) {
          toRemove.push(i);
          this.emit('ballReturn', { ball });
        } else {
          ball.trail.push({ x: ball.x, y: ball.y });
          if (ball.trail.length > 7) ball.trail.shift();
        }
      }

      for (let i = toRemove.length - 1; i >= 0; i--) {
        this.balls.splice(toRemove[i], 1);
      }

      if (this.balls.length === 0 && this.launchQueue.length === 0 && this.pendingExplosions.length === 0) {
        this.finishVolley();
      }
    }

    onWallBounce(ball) {
      this.enforceMinVy(ball);
      if (this.relics.has('static_edges')) {
        ball.wallBonus = Math.min(1.0, ball.wallBonus + 0.1);
      }
      if (ball.type === 'magnet') {
        this.steerMagnetBall(ball);
      }
      this.emit('wallBounce', { x: ball.x, y: ball.y });
    }

    steerMagnetBall(ball) {
      let target = null;
      let bestScore = Infinity;
      for (let i = 0; i < this.bricks.length; i++) {
        const b = this.bricks[i];
        if (b.type === 'bumper' || b.hp <= 0) continue;
        const r = this.getBrickRect(b);
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        const dist = Math.hypot(cx - ball.x, cy - ball.y);
        const weight = b.hp * 2 + dist * 0.25;
        if (weight < bestScore) {
          bestScore = weight;
          target = { cx, cy, dist };
        }
      }
      if (!target || target.dist < 1) return;
      const steer = BALL_DEFS.magnet.steer[ball.level - 1];
      const dx = (target.cx - ball.x) / target.dist;
      const dy = (target.cy - ball.y) / target.dist;
      let nvx = (ball.vx / ball.speed) * (1 - steer) + dx * steer;
      let nvy = (ball.vy / ball.speed) * (1 - steer) + dy * steer;
      const nlen = Math.hypot(nvx, nvy) || 1;
      ball.vx = (nvx / nlen) * ball.speed;
      ball.vy = (nvy / nlen) * ball.speed;
      this.enforceMinVy(ball);
    }

    resolveBallBricks(ball) {
      for (let i = this.bricks.length - 1; i >= 0; i--) {
        const brick = this.bricks[i];
        if (!brick || brick.hp <= 0) continue;
        const rect = this.getBrickRect(brick);

        if (brick.type === 'bumper') {
          const cx = rect.x + rect.w / 2;
          const cy = rect.y + rect.h / 2;
          const pinR = 14;
          const dx = ball.x - cx;
          const dy = ball.y - cy;
          const dist = Math.hypot(dx, dy);
          if (dist < ball.radius + pinR) {
            const nx = dist > 0.001 ? dx / dist : 0;
            const ny = dist > 0.001 ? dy / dist : -1;
            const overlap = ball.radius + pinR - dist + 0.05;
            ball.x += nx * overlap;
            ball.y += ny * overlap;
            const dot = ball.vx * nx + ball.vy * ny;
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
            const len = Math.hypot(ball.vx, ball.vy) || 1;
            ball.vx = (ball.vx / len) * ball.speed;
            ball.vy = (ball.vy / len) * ball.speed;
            this.onWallBounce(ball);
            this.combo++;
            brick.hitFlash = 0.14;
            this.emit('hit', { x: cx, y: cy, kind: 'bumper', dmg: 0, crit: false });
          }
          continue;
        }

        const closestX = Math.max(rect.x, Math.min(ball.x, rect.x + rect.w));
        const closestY = Math.max(rect.y, Math.min(ball.y, rect.y + rect.h));
        const dx = ball.x - closestX;
        const dy = ball.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq > ball.radius * ball.radius) continue;

        const dist = Math.sqrt(distSq);
        const cornerDistX = Math.min(Math.abs(closestX - rect.x), Math.abs(closestX - (rect.x + rect.w)));
        const cornerDistY = Math.min(Math.abs(closestY - rect.y), Math.abs(closestY - (rect.y + rect.h)));
        const isCorner = cornerDistX < 3.5 && cornerDistY < 3.5;

        const dmgResult = this.computeBallDamage(ball, brick, isCorner);
        const killed = brick.hp - dmgResult.dmg <= 0;

        // Piercer passes straight through on lethal hits up to its cap.
        const shouldPierce = (
          ball.type === 'piercer' &&
          killed &&
          ball.piercesUsed < BALL_DEFS.piercer.maxPierces[ball.level - 1]
        );

        if (shouldPierce) {
          ball.piercesUsed++;
        } else {
          if (Math.abs(dx) > Math.abs(dy)) {
            const overlap = ball.radius - dist + 0.01;
            ball.x += (dx >= 0 ? 1 : -1) * overlap;
            ball.vx = (dx >= 0 ? 1 : -1) * Math.abs(ball.vx);
          } else if (Math.abs(dy) > 0) {
            const overlap = ball.radius - dist + 0.01;
            ball.y += (dy >= 0 ? 1 : -1) * overlap;
            ball.vy = (dy >= 0 ? 1 : -1) * Math.abs(ball.vy);
          } else {
            // Exact interior fallback: push out along shortest axis.
            const toLeft = ball.x - rect.x;
            const toRight = rect.x + rect.w - ball.x;
            const toTop = ball.y - rect.y;
            const toBottom = rect.y + rect.h - ball.y;
            const minPen = Math.min(toLeft, toRight, toTop, toBottom);
            if (minPen === toLeft) {
              ball.x = rect.x - ball.radius - 0.01;
              ball.vx = -Math.abs(ball.vx);
            } else if (minPen === toRight) {
              ball.x = rect.x + rect.w + ball.radius + 0.01;
              ball.vx = Math.abs(ball.vx);
            } else if (minPen === toTop) {
              ball.y = rect.y - ball.radius - 0.01;
              ball.vy = -Math.abs(ball.vy);
            } else {
              ball.y = rect.y + rect.h + ball.radius + 0.01;
              ball.vy = Math.abs(ball.vy);
            }
          }
          this.enforceMinVy(ball);
        }

        ball.hits++;
        this.combo++;
        this.volleyHits++;
        if (this.combo > this.bestCombo) this.bestCombo = this.combo;

        this.applyDamage(brick, dmgResult.dmg, {
          x: closestX,
          y: closestY,
          ball,
          crit: dmgResult.crit,
          kind: dmgResult.kind,
        });

        this.handleBallPostHit(ball, brick, closestX, closestY);
        break;
      }
    }

    computeBallDamage(ball, brick, isCorner) {
      const def = BALL_DEFS[ball.type] || BALL_DEFS.standard;
      let dmg = ball.isMini ? 0.5 : def.baseDmg[ball.level - 1];
      dmg += ball.bonusBaseDmg;

      if (ball.type === 'echo') {
        const step = BALL_DEFS.echo.comboStep[ball.level - 1];
        dmg += Math.min(12, Math.floor(this.combo / step));
      }

      if (ball.wallBonus > 0) {
        dmg *= (1 + ball.wallBonus);
      }

      if (brick.marked && ball.type !== 'catalyst') {
        const markBonus = BALL_DEFS.catalyst.markBonus[0];
        dmg *= (1 + markBonus);
      }

      let crit = false;
      let kind = ball.type === 'heavy' ? 'heavy' : 'normal';

      if (isCorner && this.relics.has('sharp_angles')) {
        dmg *= 2;
        crit = true;
        kind = 'crit';
      }

      if ((brick.type === 'steel' || brick.armored) && brick.hp > brick.maxHp * 0.5) {
        dmg = Math.max(1, dmg - 1);
        if (!crit) kind = 'steel';
      }

      return { dmg: Math.max(0.5, Math.round(dmg * 10) / 10), crit, kind };
    }

    handleBallPostHit(ball, brick, hx, hy) {
      // Catalyst marks bricks for other hits this volley.
      if (ball.type === 'catalyst' && brick.hp > 0) {
        brick.marked = true;
      }

      // Splitter ball spawns temporary mini-balls every 3rd hit.
      if (ball.type === 'splitter' && !ball.isMini && ball.hits % BALL_DEFS.splitter.triggerHit === 0) {
        const count = BALL_DEFS.splitter.miniCount[ball.level - 1];
        for (let k = 0; k < count; k++) {
          this.spawnMiniBall(ball, hx, hy, (k - (count - 1) / 2) * 0.48);
        }
      }

      // Spark splashes to one random orthogonal neighbor.
      if (ball.type === 'spark') {
        const neighbors = this.getOrthogonalNeighbors(brick);
        if (neighbors.length > 0) {
          const pick = neighbors[Math.floor(this.rng() * neighbors.length)];
          const splash = Math.max(0.5, Math.round(BALL_DEFS.spark.baseDmg[ball.level - 1] * BALL_DEFS.spark.splashRatio[ball.level - 1] * 10) / 10);
          const nr = this.getBrickRect(pick);
          this.applyDamage(pick, splash, { x: nr.x + nr.w / 2, y: nr.y + nr.h / 2, ball: null, crit: false, kind: 'normal' });
        }
      }

      // Splitter node brick duplicates any striking ball once per node per ball.
      if (brick.type === 'splitter' && !ball.isMini && !ball.splitNodeIds.has(brick.id)) {
        ball.splitNodeIds.add(brick.id);
        this.spawnMiniBall(ball, hx, hy, 0.35);
      }

      // Relic: Bumper Tax spawns bonus Standard ball every 15 volley hits.
      if (this.relics.has('bumper_tax') && this.volleyHits % 15 === 0 && this.balls.length < CONFIG.MAX_BALLS) {
        const angle = -Math.PI * (0.25 + this.rng() * 0.5);
        this.balls.push(this.createBall({
          x: this.launchX,
          y: CONFIG.LAUNCH_Y,
          vx: Math.cos(angle) * CONFIG.BALL_SPEED,
          vy: Math.sin(angle) * CONFIG.BALL_SPEED,
          speed: CONFIG.BALL_SPEED,
          type: 'standard',
          level: 1,
          radius: CONFIG.BALL_RADIUS,
          isMini: true,
        }));
      }
    }

    spawnMiniBall(source, x, y, angleOffset) {
      if (this.balls.length >= CONFIG.MAX_BALLS) return;
      const baseAngle = Math.atan2(source.vy, source.vx) + angleOffset;
      const speed = CONFIG.BALL_SPEED;
      const b = this.createBall({
        x,
        y,
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed,
        speed,
        type: 'standard',
        level: 1,
        radius: CONFIG.MINI_RADIUS,
        isMini: true,
      });
      this.enforceMinVy(b);
      this.balls.push(b);
    }

    applyDamage(brick, dmg, meta) {
      if (!brick || brick.hp <= 0 || brick.type === 'bumper') return;
      const actual = Math.min(brick.hp, dmg);
      brick.hp = Math.max(0, Math.round((brick.hp - dmg) * 10) / 10);
      brick.hitFlash = 0.12;
      this.totalDamage += actual;
      this.score += Math.round(actual * 10);

      if (meta && meta.kind === 'heavy' && actual >= 2.5) {
        this.hitstop = Math.max(this.hitstop, 0.015);
        this.emit('shake', { amount: 4 });
      }

      this.emit('hit', {
        x: meta ? meta.x : 0,
        y: meta ? meta.y : 0,
        dmg: actual,
        crit: Boolean(meta && meta.crit),
        kind: meta ? meta.kind : 'normal',
      });

      if (brick.hp <= 0) {
        this.onBrickBreak(brick, meta ? meta.ball : null);
      }
    }

    onBrickBreak(brick, ball) {
      const idx = this.bricks.indexOf(brick);
      if (idx === -1) return;
      this.bricks.splice(idx, 1);
      const rect = this.getBrickRect(brick);
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;

      this.score += Math.round(brick.maxHp * 20);
      if (brick.type === 'boss') {
        this.bossClearedThisVolley = true;
        this.hitstop = Math.max(this.hitstop, 0.025);
        this.emit('shake', { amount: 12 });
      } else {
        this.emit('shake', { amount: brick.type === 'bomb' ? 9 : 2.5 });
      }

      this.emit('brickBreak', { brick, x: cx, y: cy });

      if (ball) {
        ball.bricksBroken++;
        if (this.relics.has('afterburner') && ball.bricksBroken % 3 === 0) {
          this.triggerShockwave(cx, cy, Math.max(2, Math.round(this.wave * 0.8)));
        }
      }

      if (this.relics.has('chain_fuse')) {
        const fuseDmg = Math.max(1, Math.round(brick.maxHp * 0.15));
        this.getHorizontalNeighbors(brick).forEach((nb) => {
          const r = this.getBrickRect(nb);
          this.applyDamage(nb, fuseDmg, { x: r.x + r.w / 2, y: r.y + r.h / 2, ball: null, crit: false, kind: 'normal' });
        });
      }

      if (brick.type === 'bomb') {
        this.pendingExplosions.push({
          col: brick.col,
          row: brick.row,
          dmg: Math.max(6, Math.round(Data.getBaseWaveHp(this.wave) * 1.6)),
          timer: CONFIG.BOMB_CHAIN_DELAY,
        });
      } else if (brick.type === 'laser_row' || brick.type === 'laser_col') {
        this.fireLaser(brick);
      }
    }

    detonateBomb(col, row, dmg) {
      this.hitstop = Math.max(this.hitstop, 0.022);
      this.emit('bomb', { col, row });
      const targets = this.bricks.filter((b) => {
        if (b.type === 'bumper' || b.hp <= 0) return false;
        const hitCol = col >= b.col - 1 && col <= b.col + b.colSpan;
        const hitRow = row >= b.row - 1 && row <= b.row + b.rowSpan;
        return hitCol && hitRow;
      });
      targets.forEach((b) => {
        const r = this.getBrickRect(b);
        this.applyDamage(b, dmg, { x: r.x + r.w / 2, y: r.y + r.h / 2, ball: null, crit: true, kind: 'bomb' });
      });
    }

    fireLaser(source) {
      const dmg = Math.max(4, Math.round(Data.getBaseWaveHp(this.wave) * 1.1));
      const isRow = source.type === 'laser_row';
      const rect = this.getBrickRect(source);
      this.hitstop = Math.max(this.hitstop, 0.018);
      this.activeBeams.push({
        isRow,
        pos: isRow ? rect.y + rect.h / 2 : rect.x + rect.w / 2,
        life: 0.24,
        maxLife: 0.24,
      });
      this.emit('laser', { isRow });

      const targets = this.bricks.filter((b) => {
        if (b.type === 'bumper' || b.hp <= 0 || b.id === source.id) return false;
        return isRow
          ? (source.row >= b.row && source.row < b.row + b.rowSpan)
          : (source.col >= b.col && source.col < b.col + b.colSpan);
      });
      targets.forEach((b) => {
        const r = this.getBrickRect(b);
        this.applyDamage(b, dmg, { x: r.x + r.w / 2, y: r.y + r.h / 2, ball: null, crit: false, kind: 'laser' });
      });
    }

    triggerShockwave(x, y, dmg) {
      const radius = 84;
      const targets = this.bricks.filter((b) => {
        if (b.type === 'bumper' || b.hp <= 0) return false;
        const r = this.getBrickRect(b);
        return Math.hypot(r.x + r.w / 2 - x, r.y + r.h / 2 - y) <= radius;
      });
      targets.forEach((b) => {
        const r = this.getBrickRect(b);
        this.applyDamage(b, dmg, { x: r.x + r.w / 2, y: r.y + r.h / 2, ball: null, crit: false, kind: 'normal' });
      });
    }

    getOrthogonalNeighbors(brick) {
      return this.bricks.filter((b) => {
        if (b.id === brick.id || b.type === 'bumper' || b.hp <= 0) return false;
        const dx = Math.abs(b.col - brick.col);
        const dy = Math.abs(b.row - brick.row);
        return (dx === 1 && dy === 0) || (dx === 0 && dy === 1);
      });
    }

    getHorizontalNeighbors(brick) {
      return this.bricks.filter((b) => {
        if (b.id === brick.id || b.type === 'bumper' || b.hp <= 0) return false;
        return b.row === brick.row && Math.abs(b.col - brick.col) === 1;
      });
    }

    finishVolley() {
      this.lastVolleyCombo = this.combo;
      if (this.nextLaunchX !== null) {
        this.launchX = this.nextLaunchX;
      }
      this.speedMult = 1;
      this.recalling = false;
      this.volleyTime = 0;

      // Full board clear bonus (ignoring bumper pins).
      const livingBricks = this.bricks.filter((b) => b.type !== 'bumper');
      if (livingBricks.length === 0) {
        this.rerolls++;
        if (this.relics.has('shatter_shield')) {
          this.barriers++;
        }
        this.score += 150 * this.wave;
        this.emit('fullClear', { wave: this.wave });
      }

      // Check final target boss victory.
      const clearedFinalBoss = this.bossClearedThisVolley && this.wave >= CONFIG.TARGET_BOSS_WAVE && !this.endlessMode;
      if (clearedFinalBoss) {
        this.phase = 'victory';
        this.emit('victory', { wave: this.wave, score: this.score });
        return;
      }

      // Advance surviving bricks down one row.
      let dangerTriggered = false;
      for (let i = this.bricks.length - 1; i >= 0; i--) {
        const b = this.bricks[i];
        if (b.type === 'bumper') {
          b.ttl -= 1;
          if (b.ttl <= 0) {
            this.bricks.splice(i, 1);
            continue;
          }
        }
        b.row += 1;
        if (b.type !== 'bumper' && b.row + b.rowSpan > CONFIG.DANGER_ROW) {
          dangerTriggered = true;
        }
      }

      if (dangerTriggered) {
        if (this.barriers > 0) {
          this.barriers--;
          this.bricks = this.bricks.filter((b) => b.type === 'bumper' || b.row + b.rowSpan <= CONFIG.DANGER_ROW - 1);
          this.emit('barrierUsed', { remaining: this.barriers });
        } else {
          this.phase = 'gameover';
          this.emit('gameOver', { wave: this.wave, score: this.score });
          return;
        }
      }

      this.wave += 1;
      this.spawnWaveRow(this.wave);

      // Draft every 2 waves or immediately after clearing a Boss wave.
      if (this.bossClearedThisVolley || (this.wave - 1) % CONFIG.DRAFT_INTERVAL === 0) {
        this.openDraft(this.bossClearedThisVolley);
      } else {
        this.phase = 'aim';
      }
    }

    openDraft(guaranteedUpgrade) {
      this.phase = 'draft';
      this.draftChoices = generateDraftChoices(this.deck, this.relics, this.rng, Boolean(guaranteedUpgrade));
      this.emit('draftOpen', { choices: this.draftChoices });
    }

    rerollDraft() {
      if (this.phase !== 'draft' || this.rerolls <= 0) return false;
      this.rerolls--;
      this.draftChoices = generateDraftChoices(this.deck, this.relics, this.rng, this.bossClearedThisVolley);
      this.emit('draftOpen', { choices: this.draftChoices });
      return true;
    }

    pickDraft(index) {
      if (this.phase !== 'draft') return false;
      const choice = this.draftChoices[index];
      if (!choice) return false;

      if (choice.kind === 'upgrade') {
        const target = this.deck.find((b) => b.type === choice.ballType && b.level < 3);
        if (target) {
          target.level = choice.level;
          this.unlockedCodex.add(target.type);
        }
      } else if (choice.kind === 'ball') {
        this.deck.push({ id: this.nextId(), type: choice.ballType, level: choice.level || 1 });
        this.unlockedCodex.add(choice.ballType);
      } else if (choice.kind === 'relic') {
        this.relics.add(choice.relicId);
        this.unlockedCodex.add(`relic:${choice.relicId}`);
      } else if (choice.kind === 'pack') {
        for (let i = 0; i < (choice.count || 2); i++) {
          this.deck.push({ id: this.nextId(), type: 'standard', level: 1 });
        }
      }

      this.draftChoices = [];
      this.phase = 'aim';
      this.emit('draftPicked', { choice });
      return true;
    }

    continueEndless() {
      if (this.phase !== 'victory') return false;
      this.endlessMode = true;
      this.wave += 1;
      this.spawnWaveRow(this.wave);
      this.openDraft(true);
      return true;
    }

    toggleSpeed() {
      if (this.phase !== 'volley') return 1;
      this.speedMult = this.speedMult === 1 ? 2 : 1;
      return this.speedMult;
    }

    triggerRecall() {
      if (this.phase !== 'volley') return false;
      this.recalling = true;
      this.launchQueue = [];
      return true;
    }

    computePreview(angleRad) {
      const clamped = Math.max(-Math.PI + 0.17, Math.min(-0.17, angleRad));
      let x = this.launchX;
      let y = CONFIG.LAUNCH_Y;
      let dx = Math.cos(clamped);
      let dy = Math.sin(clamped);
      const step = 2;
      const r = CONFIG.BALL_RADIUS;
      const firstSeg = [{ x, y }];
      let bounced = false;
      const secondSeg = [];
      let bouncePoint = null;

      for (let i = 0; i < 900; i++) {
        x += dx * step;
        y += dy * step;

        let hitNormal = null;
        if (x - r <= 0) {
          x = r;
          hitNormal = { nx: 1, ny: 0 };
        } else if (x + r >= CONFIG.BOARD_W) {
          x = CONFIG.BOARD_W - r;
          hitNormal = { nx: -1, ny: 0 };
        } else if (y - r <= 0) {
          y = r;
          hitNormal = { nx: 0, ny: 1 };
        } else {
          for (let j = 0; j < this.bricks.length; j++) {
            const b = this.bricks[j];
            if (b.hp <= 0) continue;
            const rect = this.getBrickRect(b);
            if (b.type === 'bumper') {
              const cx = rect.x + rect.w / 2;
              const cy = rect.y + rect.h / 2;
              const dist = Math.hypot(x - cx, y - cy);
              if (dist <= r + 14) {
                const nx = (x - cx) / (dist || 1);
                const ny = (y - cy) / (dist || 1);
                x = cx + nx * (r + 14);
                y = cy + ny * (r + 14);
                hitNormal = { nx, ny };
                break;
              }
            } else {
              const cx = Math.max(rect.x, Math.min(x, rect.x + rect.w));
              const cy = Math.max(rect.y, Math.min(y, rect.y + rect.h));
              const ddx = x - cx;
              const ddy = y - cy;
              const dSq = ddx * ddx + ddy * ddy;
              if (dSq <= r * r) {
                if (Math.abs(ddx) > Math.abs(ddy)) {
                  const nx = ddx >= 0 ? 1 : -1;
                  x = cx + nx * r;
                  hitNormal = { nx, ny: 0 };
                } else {
                  const ny = ddy >= 0 ? 1 : -1;
                  y = cy + ny * r;
                  hitNormal = { nx: 0, ny };
                }
                break;
              }
            }
          }
        }

        if (hitNormal) {
          if (!bounced) {
            firstSeg.push({ x, y });
            bouncePoint = { x, y };
            secondSeg.push({ x, y });
            const dot = dx * hitNormal.nx + dy * hitNormal.ny;
            dx -= 2 * dot * hitNormal.nx;
            dy -= 2 * dot * hitNormal.ny;
            // Push off the contact surface so the next ray step cannot re-hit it.
            x += hitNormal.nx * 1.5;
            y += hitNormal.ny * 1.5;
            bounced = true;
          } else {
            secondSeg.push({ x, y });
            break;
          }
        } else if (!bounced) {
          if (i % 6 === 0) firstSeg.push({ x, y });
        } else {
          if (i % 6 === 0) secondSeg.push({ x, y });
        }

        if (y > CONFIG.LAUNCH_Y + 4 && bounced) {
          secondSeg.push({ x, y: CONFIG.LAUNCH_Y });
          break;
        }
      }

      if (!bounced) firstSeg.push({ x, y });
      return { firstSeg, secondSeg, bouncePoint };
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { RicochetEngine };
  } else {
    root.RicochetEngine = RicochetEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
