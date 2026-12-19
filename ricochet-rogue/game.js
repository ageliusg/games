(function () {
  'use strict';

  const { CONFIG, PALETTE, BALL_DEFS, RELIC_DEFS, BOSS_DEFS, getBrickHpColor, pickNextBossWave } = window.RicochetData;
  const STORAGE_KEY = 'ricochet_rogue_save_v1';
  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const els = {
    wave: document.getElementById('hud-wave'),
    score: document.getElementById('hud-score'),
    combo: document.getElementById('hud-combo'),
    best: document.getElementById('hud-best'),
    barrier: document.getElementById('hud-barrier'),
    targetLabel: document.getElementById('target-label'),
    targetFill: document.getElementById('target-fill'),
    bossBar: document.getElementById('boss-bar'),
    bossName: document.getElementById('boss-name'),
    bossHp: document.getElementById('boss-hp'),
    bossFill: document.getElementById('boss-fill'),
    stageHint: document.getElementById('stage-hint'),
    queueStrip: document.getElementById('queue-strip'),
    relicStrip: document.getElementById('relic-strip'),
    btnMute: document.getElementById('btn-mute'),
    btnPause: document.getElementById('btn-pause'),
    btnSpeed: document.getElementById('btn-speed'),
    btnRecall: document.getElementById('btn-recall'),
    titleDialog: document.getElementById('title-dialog'),
    titleSavedStats: document.getElementById('title-saved-stats'),
    statBestWave: document.getElementById('stat-best-wave'),
    statHighScore: document.getElementById('stat-high-score'),
    statWins: document.getElementById('stat-wins'),
    btnStart: document.getElementById('btn-start'),
    draftDialog: document.getElementById('draft-dialog'),
    draftSub: document.getElementById('draft-sub'),
    draftGrid: document.getElementById('draft-grid'),
    btnReroll: document.getElementById('btn-reroll'),
    pauseDialog: document.getElementById('pause-dialog'),
    pauseSeed: document.getElementById('pause-seed'),
    btnResume: document.getElementById('btn-resume'),
    btnPauseMute: document.getElementById('btn-pause-mute'),
    btnRestart: document.getElementById('btn-restart'),
    victoryDialog: document.getElementById('victory-dialog'),
    vicScore: document.getElementById('vic-score'),
    vicCombo: document.getElementById('vic-combo'),
    vicDmg: document.getElementById('vic-dmg'),
    vicSeed: document.getElementById('vic-seed'),
    btnEndless: document.getElementById('btn-endless'),
    btnVicReplay: document.getElementById('btn-vic-replay'),
    gameoverDialog: document.getElementById('gameover-dialog'),
    goSub: document.getElementById('gameover-sub'),
    goWave: document.getElementById('go-wave'),
    goScore: document.getElementById('go-score'),
    goDmg: document.getElementById('go-dmg'),
    goCombo: document.getElementById('go-combo'),
    goSeed: document.getElementById('go-seed'),
    btnPlayAgain: document.getElementById('btn-play-again'),
  };

  function loadSave() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function persistSave(saveObj) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saveObj));
    } catch (_) {
      // Storage blocked in private browsing or iframe sandbox.
    }
  }

  let saveData = loadSave() || {
    highScore: 0,
    bestWave: 0,
    bestCombo: 0,
    wins: 0,
    codex: [],
  };

  const audio = new window.RicochetAudio();
  const particles = [];
  const floaters = [];
  let shakeMag = 0;
  let paused = false;
  let aimActive = false;
  let aimAngle = -Math.PI / 2;
  let aimCanceled = false;
  let activePointerId = null;
  let runSetNewHigh = false;

  const engine = new window.RicochetEngine(undefined, {
    volleyStart() {
      audio.resetVolley();
      updateLoadoutUI();
      updateHUD();
    },
    hit(payload) {
      if (payload.kind === 'bumper') {
        audio.playHit('bumper');
        spawnParticles(payload.x, payload.y, PALETTE.amber, 4);
      } else if (payload.crit) {
        audio.playHit('crit');
        spawnFloater(payload.x, payload.y, `${payload.dmg}!`, PALETTE.amber);
      } else if (payload.kind === 'heavy') {
        audio.playHit('heavy');
        spawnFloater(payload.x, payload.y, `${payload.dmg}`, PALETTE.ink);
      } else if (payload.kind === 'steel') {
        audio.playHit('steel');
      } else {
        audio.playHit('normal');
      }
      if (engine.combo > 0 && engine.combo % 5 === 0) {
        els.combo.classList.add('pulse');
        setTimeout(() => els.combo.classList.remove('pulse'), 160);
      }
    },
    brickBreak(payload) {
      audio.playBreak();
      const colors = getBrickHpColor(payload.brick.hp / payload.brick.maxHp, payload.brick.type);
      const count = payload.brick.type === 'boss' ? 28 : payload.brick.type === 'bomb' ? 18 : 9;
      spawnParticles(payload.x, payload.y, colors.bg, count);
    },
    bomb(payload) {
      audio.playBomb();
      const cx = payload.col * CONFIG.CELL_W + CONFIG.CELL_W / 2;
      const cy = CONFIG.TOP_PAD + payload.row * CONFIG.CELL_H + CONFIG.CELL_H / 2;
      spawnParticles(cx, cy, PALETTE.accent, 22);
      spawnFloater(cx, cy, 'BOOM', PALETTE.accent);
    },
    laser() {
      audio.playLaser();
    },
    shake(payload) {
      if (!prefersReducedMotion) {
        shakeMag = Math.max(shakeMag, payload.amount);
      }
    },
    fullClear() {
      audio.playClear();
      spawnFloater(CONFIG.BOARD_W / 2, CONFIG.BOARD_H * 0.4, 'FULL CLEAR +1 REROLL', PALETTE.amber);
    },
    barrierUsed() {
      audio.playLaser();
      spawnFloater(CONFIG.BOARD_W / 2, CONFIG.DANGER_Y - 12, 'BARRIER SAVED', PALETTE.amber);
    },
    draftOpen() {
      audio.playDraft();
      renderDraftDialog();
      if (!els.draftDialog.open) els.draftDialog.showModal();
    },
    draftPicked() {
      if (els.draftDialog.open) els.draftDialog.close();
      updateLoadoutUI();
      updateHUD();
    },
    victory() {
      audio.playClear();
      recordRunSave(true);
      els.vicScore.textContent = engine.score.toLocaleString();
      els.vicCombo.textContent = String(engine.bestCombo);
      els.vicDmg.textContent = Math.round(engine.totalDamage).toLocaleString();
      els.vicSeed.textContent = String(engine.seed);
      if (!els.victoryDialog.open) els.victoryDialog.showModal();
    },
    gameOver() {
      audio.playGameOver();
      syncHighScoreLive();
      els.goSub.textContent = runSetNewHigh
        ? `New high score recorded: ${engine.score.toLocaleString()}.`
        : `A brick crossed the danger line. High score: ${(saveData.highScore || 0).toLocaleString()}.`;
      els.goWave.textContent = `${engine.wave}${engine.endlessMode ? ' (Endless)' : ''}`;
      els.goScore.textContent = engine.score.toLocaleString();
      els.goDmg.textContent = Math.round(engine.totalDamage).toLocaleString();
      els.goCombo.textContent = String(engine.bestCombo);
      els.goSeed.textContent = String(engine.seed);
      if (!els.gameoverDialog.open) els.gameoverDialog.showModal();
    },
  });

  function syncHighScoreLive() {
    if (engine.score > (saveData.highScore || 0) && engine.score > 0) {
      runSetNewHigh = true;
    }
    if (
      engine.score > (saveData.highScore || 0) ||
      engine.wave > (saveData.bestWave || 0) ||
      engine.bestCombo > (saveData.bestCombo || 0)
    ) {
      recordRunSave(false);
    }
  }

  function recordRunSave(didWin) {
    const mergedCodex = new Set(saveData.codex || []);
    engine.unlockedCodex.forEach((id) => mergedCodex.add(id));
    saveData = {
      highScore: Math.max(saveData.highScore || 0, engine.score),
      bestWave: Math.max(saveData.bestWave || 0, engine.wave),
      bestCombo: Math.max(saveData.bestCombo || 0, engine.bestCombo),
      wins: (saveData.wins || 0) + (didWin ? 1 : 0),
      codex: Array.from(mergedCodex),
    };
    persistSave(saveData);
  }

  function resizeCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = CONFIG.BOARD_W * dpr;
    canvas.height = CONFIG.BOARD_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnParticles(x, y, color, count) {
    const actual = prefersReducedMotion ? Math.ceil(count * 0.35) : count;
    for (let i = 0; i < actual; i++) {
      if (particles.length >= CONFIG.MAX_PARTICLES) particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 170;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.5 + Math.random() * 3.5,
        color,
        life: 0.32 + Math.random() * 0.24,
        maxLife: 0.56,
      });
    }
  }

  function spawnFloater(x, y, text, color) {
    if (floaters.length > 24) floaters.shift();
    floaters.push({ x, y, text, color, life: 0.65, maxLife: 0.65 });
  }

  function renderDraftDialog() {
    els.btnReroll.textContent = `Reroll (${engine.rerolls})`;
    els.btnReroll.disabled = engine.rerolls <= 0;
    els.draftSub.textContent = engine.bossClearedThisVolley
      ? 'Boss cleared. Guaranteed upgraded ball or relic.'
      : `Wave ${engine.wave - 1} cleared. Pick one upgrade for your volley.`;

    els.draftGrid.innerHTML = '';
    engine.draftChoices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'draft-card';
      if (idx === 0) btn.setAttribute('autofocus', '');
      btn.innerHTML = `
        <div class="draft-card-top">
          <span class="draft-glyph" style="background:${choice.color}">${choice.glyph}</span>
          <span class="draft-tag">${choice.tag}</span>
        </div>
        <div class="draft-name">${choice.title}</div>
        <div class="draft-desc">${choice.desc}</div>
      `;
      btn.addEventListener('click', () => {
        audio.unlock();
        engine.pickDraft(idx);
      });
      els.draftGrid.appendChild(btn);
    });
  }

  function updateLoadoutUI() {
    const counts = new Map();
    engine.deck.forEach((b) => {
      const key = `${b.type}:${b.level}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    els.queueStrip.innerHTML = '';
    counts.forEach((count, key) => {
      const [type, lvStr] = key.split(':');
      const def = BALL_DEFS[type] || BALL_DEFS.standard;
      const chip = document.createElement('span');
      chip.className = 'ball-chip tabular';
      chip.innerHTML = `<span class="ball-dot" style="background:${def.color}"></span>${def.name}${lvStr !== '1' ? ` L${lvStr}` : ''} x${count}`;
      els.queueStrip.appendChild(chip);
    });

    els.relicStrip.innerHTML = '';
    engine.relics.forEach((id) => {
      const relic = RELIC_DEFS[id];
      if (!relic) return;
      const chip = document.createElement('span');
      chip.className = 'relic-chip';
      chip.title = relic.desc;
      chip.textContent = relic.name;
      els.relicStrip.appendChild(chip);
    });
  }

  function updateHUD() {
    els.wave.textContent = engine.endlessMode
      ? `W${engine.wave}`
      : `${Math.min(engine.wave, CONFIG.TARGET_BOSS_WAVE)}/${CONFIG.TARGET_BOSS_WAVE}`;
    els.score.textContent = engine.score.toLocaleString();
    els.combo.textContent = String(engine.combo);

    syncHighScoreLive();
    if ((saveData.highScore || 0) > 0) {
      els.best.hidden = false;
      els.best.textContent = `Best: ${saveData.highScore.toLocaleString()}`;
    } else {
      els.best.hidden = true;
    }

    if (engine.barriers > 0) {
      els.barrier.hidden = false;
      els.barrier.textContent = `Barrier: ${engine.barriers}`;
    } else {
      els.barrier.hidden = true;
    }

    const nextBossWave = pickNextBossWave(engine.wave);
    const bossDef = BOSS_DEFS[nextBossWave];
    if (engine.endlessMode) {
      els.targetLabel.textContent = `Endless mode. Next elite: Wave ${nextBossWave}`;
      els.targetFill.style.width = '100%';
    } else {
      const labelName = bossDef ? bossDef.name : 'Monolith';
      els.targetLabel.textContent = engine.wave === nextBossWave
        ? `Boss wave: ${labelName}`
        : `Next boss: Wave ${nextBossWave} (${labelName})`;
      const pct = Math.max(2, Math.min(100, (engine.wave / CONFIG.TARGET_BOSS_WAVE) * 100));
      els.targetFill.style.width = `${pct}%`;
    }

    const activeBoss = engine.getActiveBoss();
    if (activeBoss) {
      els.bossBar.hidden = false;
      els.bossName.textContent = activeBoss.name || 'Boss';
      els.bossHp.textContent = `${Math.ceil(activeBoss.hp)} / ${activeBoss.maxHp}`;
      els.bossFill.style.width = `${Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100)}%`;
    } else {
      els.bossBar.hidden = true;
    }

    const showSpeed = engine.phase === 'volley' && engine.volleyTime >= CONFIG.FAST_FORWARD_DELAY;
    const showRecall = engine.phase === 'volley' && engine.volleyTime >= CONFIG.RECALL_DELAY;
    els.btnSpeed.hidden = !showSpeed;
    els.btnSpeed.classList.toggle('active', engine.speedMult === 2);
    els.btnSpeed.textContent = engine.speedMult === 2 ? '2x Speed On' : '2x Speed';
    els.btnRecall.hidden = !showRecall;

    if (engine.phase === 'aim') {
      els.stageHint.textContent = aimCanceled
        ? 'Aim canceled. Drag upward to shoot.'
        : 'Drag upward to aim. Release to fire. Drag down or Esc cancels.';
    } else if (engine.phase === 'volley') {
      els.stageHint.textContent = `${engine.balls.length + engine.launchQueue.length} balls active. Space: 2x speed, R: recall.`;
    } else {
      els.stageHint.textContent = '';
    }
  }

  function updateMuteButtons() {
    const label = audio.muted ? 'Sound On' : 'Mute';
    els.btnMute.textContent = label;
    els.btnMute.setAttribute('aria-pressed', String(audio.muted));
    els.btnMute.setAttribute('aria-label', audio.muted ? 'Unmute sound' : 'Mute sound');
    els.btnPauseMute.textContent = audio.muted ? 'Sound: Off' : 'Sound: On';
  }

  function toggleMute() {
    audio.setMuted(!audio.muted);
    if (!audio.muted) audio.unlock();
    updateMuteButtons();
  }

  function togglePause() {
    if (els.titleDialog.open || els.draftDialog.open || els.victoryDialog.open || els.gameoverDialog.open) return;
    paused = !paused;
    if (paused) {
      els.pauseSeed.textContent = `Seed: ${engine.seed}`;
      if (!els.pauseDialog.open) els.pauseDialog.showModal();
    } else {
      if (els.pauseDialog.open) els.pauseDialog.close();
    }
  }

  function startNewRun() {
    syncHighScoreLive();
    runSetNewHigh = false;
    paused = false;
    aimActive = false;
    particles.length = 0;
    floaters.length = 0;
    shakeMag = 0;
    engine.reset();
    [els.titleDialog, els.draftDialog, els.pauseDialog, els.victoryDialog, els.gameoverDialog].forEach((d) => {
      if (d.open) d.close();
    });
    updateLoadoutUI();
    updateHUD();
  }

  function clientToBoard(clientX, clientY, isTouch) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * CONFIG.BOARD_W;
    // Offset touch drag upward slightly so thumb does not hide the trajectory line.
    const yOffset = isTouch ? -38 : 0;
    const y = ((clientY - rect.top) / rect.height) * CONFIG.BOARD_H + yOffset;
    return { x, y };
  }

  function updateAimFromPoint(pt) {
    const dx = pt.x - engine.launchX;
    const dy = pt.y - CONFIG.LAUNCH_Y;
    if (dy > -16) {
      aimCanceled = true;
      return;
    }
    aimCanceled = false;
    aimAngle = Math.max(-Math.PI + 0.17, Math.min(-0.17, Math.atan2(dy, dx)));
  }

  canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    if (paused || engine.phase !== 'aim' || e.button === 2) {
      aimActive = false;
      aimCanceled = true;
      return;
    }
    activePointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    aimActive = true;
    const pt = clientToBoard(e.clientX, e.clientY, e.pointerType === 'touch');
    updateAimFromPoint(pt);
    updateHUD();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!aimActive || e.pointerId !== activePointerId || paused || engine.phase !== 'aim') return;
    const pt = clientToBoard(e.clientX, e.clientY, e.pointerType === 'touch');
    updateAimFromPoint(pt);
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!aimActive || e.pointerId !== activePointerId) return;
    aimActive = false;
    activePointerId = null;
    if (!aimCanceled && !paused && engine.phase === 'aim') {
      engine.fireVolley(aimAngle);
    }
    aimCanceled = false;
    updateHUD();
  });

  canvas.addEventListener('pointercancel', () => {
    aimActive = false;
    aimCanceled = false;
    activePointerId = null;
  });

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (aimActive) {
      aimActive = false;
      aimCanceled = true;
      updateHUD();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') {
      toggleMute();
    } else if (e.key === 'p' || e.key === 'P') {
      togglePause();
    } else if (e.key === 'Escape') {
      if (aimActive) {
        aimActive = false;
        aimCanceled = true;
        updateHUD();
      }
    } else if (e.code === 'Space' && engine.phase === 'volley' && !paused) {
      e.preventDefault();
      if (engine.volleyTime >= CONFIG.FAST_FORWARD_DELAY) {
        engine.toggleSpeed();
        updateHUD();
      }
    } else if ((e.key === 'r' || e.key === 'R') && engine.phase === 'volley' && !paused) {
      if (engine.volleyTime >= CONFIG.RECALL_DELAY) {
        engine.triggerRecall();
        updateHUD();
      }
    }
  });

  // Prevent accidental Escape dismiss on state-locking dialogs.
  [els.titleDialog, els.draftDialog, els.victoryDialog, els.gameoverDialog].forEach((dlg) => {
    dlg.addEventListener('cancel', (e) => e.preventDefault());
  });
  els.pauseDialog.addEventListener('close', () => {
    paused = false;
  });

  els.btnMute.addEventListener('click', toggleMute);
  els.btnPause.addEventListener('click', togglePause);
  els.btnResume.addEventListener('click', togglePause);
  els.btnPauseMute.addEventListener('click', toggleMute);
  els.btnRestart.addEventListener('click', () => {
    audio.unlock();
    startNewRun();
  });
  els.btnStart.addEventListener('click', () => {
    audio.unlock();
    startNewRun();
  });
  els.btnPlayAgain.addEventListener('click', () => {
    audio.unlock();
    startNewRun();
  });
  els.btnVicReplay.addEventListener('click', () => {
    audio.unlock();
    startNewRun();
  });
  els.btnEndless.addEventListener('click', () => {
    audio.unlock();
    els.victoryDialog.close();
    engine.continueEndless();
  });
  els.btnReroll.addEventListener('click', () => {
    audio.unlock();
    engine.rerollDraft();
  });
  els.btnSpeed.addEventListener('click', () => {
    engine.toggleSpeed();
    updateHUD();
  });
  els.btnRecall.addEventListener('click', () => {
    engine.triggerRecall();
    updateHUD();
  });

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function render() {
    ctx.save();
    if (shakeMag > 0.2 && !prefersReducedMotion) {
      const ox = (Math.random() - 0.5) * shakeMag * 2;
      const oy = (Math.random() - 0.5) * shakeMag * 2;
      ctx.translate(ox, oy);
    }

    ctx.fillStyle = PALETTE.board;
    ctx.fillRect(0, 0, CONFIG.BOARD_W, CONFIG.BOARD_H);

    // Subtle column guides for spatial aiming clarity.
    ctx.strokeStyle = 'rgba(183, 192, 204, 0.05)';
    ctx.lineWidth = 1;
    for (let c = 1; c < CONFIG.COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * CONFIG.CELL_W, CONFIG.TOP_PAD);
      ctx.lineTo(c * CONFIG.CELL_W, CONFIG.DANGER_Y);
      ctx.stroke();
    }

    // Danger line.
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, CONFIG.DANGER_Y);
    ctx.lineTo(CONFIG.BOARD_W, CONFIG.DANGER_Y);
    ctx.stroke();
    ctx.restore();

    // Draw bricks and bumpers.
    for (let i = 0; i < engine.bricks.length; i++) {
      const b = engine.bricks[i];
      const r = engine.getBrickRect(b);

      if (b.type === 'bumper') {
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        ctx.fillStyle = b.hitFlash > 0 ? PALETTE.ink : PALETTE.amber;
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = PALETTE.board;
        ctx.stroke();
        ctx.fillStyle = PALETTE.board;
        ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(b.ttl), cx, cy + 0.5);
        continue;
      }

      const ratio = Math.max(0, Math.min(1, b.hp / b.maxHp));
      const color = getBrickHpColor(ratio, b.type);
      const scale = b.hitFlash > 0 ? 0.94 : 1;
      const dx = (r.w * (1 - scale)) / 2;
      const dy = (r.h * (1 - scale)) / 2;

      drawRoundedRect(r.x + dx, r.y + dy, r.w * scale, r.h * scale, b.type === 'boss' ? 8 : 5);
      ctx.fillStyle = b.hitFlash > 0 ? PALETTE.ink : color.bg;
      ctx.fill();

      ctx.lineWidth = b.marked ? 2.5 : b.type === 'boss' ? 3 : 1;
      ctx.strokeStyle = b.marked ? PALETTE.amber : b.type === 'boss' ? PALETTE.amber : 'rgba(20,24,31,0.45)';
      ctx.stroke();

      // Special brick marker label.
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      ctx.fillStyle = b.hitFlash > 0 ? PALETTE.board : color.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const hpText = b.hp % 1 === 0 ? String(b.hp) : b.hp.toFixed(1);
      ctx.font = b.type === 'boss'
        ? '800 22px ui-sans-serif, system-ui, sans-serif'
        : '800 15px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(hpText, cx, b.type === 'boss' ? cy - 4 : cy + (b.type === 'standard' ? 0 : -5));

      let badge = '';
      if (b.type === 'bomb') badge = 'BOMB';
      else if (b.type === 'laser_row') badge = 'ROW';
      else if (b.type === 'laser_col') badge = 'COL';
      else if (b.type === 'steel') badge = b.hp > b.maxHp * 0.5 ? 'ARMOR' : 'CRACK';
      else if (b.type === 'splitter') badge = 'SPLIT';
      else if (b.type === 'boss') badge = b.isFinal ? 'TARGET' : 'BOSS';

      if (badge) {
        ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText(badge, cx, b.type === 'boss' ? cy + 16 : cy + 12);
      }
    }

    // Active laser beams.
    for (let i = 0; i < engine.activeBeams.length; i++) {
      const beam = engine.activeBeams[i];
      const alpha = Math.max(0, beam.life / beam.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = PALETTE.amber;
      if (beam.isRow) {
        ctx.fillRect(0, beam.pos - 8, CONFIG.BOARD_W, 16);
      } else {
        ctx.fillRect(beam.pos - 8, 0, 16, CONFIG.BOARD_H);
      }
      ctx.restore();
    }

    // Aim trajectory preview.
    if (engine.phase === 'aim' && aimActive && !aimCanceled) {
      const preview = engine.computePreview(aimAngle);
      ctx.save();
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      preview.firstSeg.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      if (preview.bouncePoint) {
        ctx.setLineDash([]);
        ctx.strokeStyle = PALETTE.amber;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(preview.bouncePoint.x, preview.bouncePoint.y, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (preview.secondSeg.length > 1) {
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = 'rgba(242, 239, 233, 0.55)';
        ctx.beginPath();
        preview.secondSeg.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }
      ctx.restore();
    }

    // Launch anchor marker.
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(engine.launchX, CONFIG.LAUNCH_Y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (engine.phase === 'aim') {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`x${engine.deck.length}`, engine.launchX, CONFIG.LAUNCH_Y + 22);
    }

    // Balls + short trails.
    for (let i = 0; i < engine.balls.length; i++) {
      const ball = engine.balls[i];
      const def = BALL_DEFS[ball.type] || BALL_DEFS.standard;
      if (ball.trail.length > 1) {
        ctx.strokeStyle = def.color;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = ball.radius * 0.9;
        ctx.beginPath();
        ball.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = PALETTE.board;
      ctx.stroke();
    }

    // Particles.
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Floating damage/event popups.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 13px ui-sans-serif, system-ui, sans-serif';
    for (let i = 0; i < floaters.length; i++) {
      const f = floaters[i];
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  let lastTime = performance.now();
  let accumulator = 0;
  let hudTick = 0;

  function frame(now) {
    const dt = Math.min(CONFIG.MAX_FRAME_DT, (now - lastTime) / 1000);
    lastTime = now;

    if (!paused) {
      accumulator += dt;
      while (accumulator >= CONFIG.FIXED_DT) {
        engine.step(CONFIG.FIXED_DT);
        accumulator -= CONFIG.FIXED_DT;
      }

      for (let i = engine.bricks.length - 1; i >= 0; i--) {
        if (engine.bricks[i].hitFlash > 0) {
          engine.bricks[i].hitFlash = Math.max(0, engine.bricks[i].hitFlash - dt);
        }
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.y -= 28 * dt;
        f.life -= dt;
        if (f.life <= 0) floaters.splice(i, 1);
      }
      shakeMag = Math.max(0, shakeMag - dt * 28);

      hudTick += dt;
      if (hudTick >= 0.08) {
        hudTick = 0;
        updateHUD();
      }
    }

    render();
    requestAnimationFrame(frame);
  }

  function showTitle() {
    if (saveData && saveData.bestWave > 0) {
      els.titleSavedStats.hidden = false;
      els.statBestWave.textContent = String(saveData.bestWave);
      els.statHighScore.textContent = Number(saveData.highScore || 0).toLocaleString();
      els.statWins.textContent = String(saveData.wins || 0);
    } else {
      els.titleSavedStats.hidden = true;
    }
    els.titleDialog.showModal();
  }

  window.addEventListener('pagehide', syncHighScoreLive);
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  updateLoadoutUI();
  updateHUD();
  updateMuteButtons();
  showTitle();
  requestAnimationFrame(frame);
})();
