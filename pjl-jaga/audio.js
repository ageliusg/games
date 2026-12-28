export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.volume = 0.85;
    this.sirenMode = 'kai'; // 'kai' | 'lonceng'

    this.clips = { toa: null, shout: null, ht_as_panas: null, ht_no_s21: null, ht_darurat: null };
    this.clipsLoading = false;

    this.sirenNodes = null;
    this.sirenTimer = null;
    this.sirenOn = false;

    this.bellTimer = null;
    this.bellOn = false;

    this.ambTimer = null;
    this.ambOn = false;
    this.ambStep = 0;

    this.trainNodes = null;
    this.clackAccum = 0;

    this.rainNode = null;
    this.cricketTimer = null;
    this.thunderTimer = null;
    this.currentAmbience = 'pagi';
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(2);
      this.preloadClips();
    }
    if (this.ctx.state === 'suspended') {
      return this.ctx.resume().catch(() => {});
    }
    return Promise.resolve();
  }

  runReady(fn) {
    if (this.muted) return;
    const p = this.unlock();
    if (!this.ctx) return;
    if (this.ctx.state === 'running') {
      fn();
    } else if (p) {
      p.then(() => {
        if (!this.muted && this.ctx && this.ctx.state === 'running') fn();
      });
    }
  }

  buildNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Blend brown-ish and white spectrum for versatile noise filters
      last = (last + 0.08 * white) / 1.08;
      data[i] = last * 2.4 + white * 0.35;
    }
    return buf;
  }

  preloadClips() {
    if (this.clipsLoading || !this.ctx) return;
    this.clipsLoading = true;
    const files = {
      toa: './assets/audio/toa.mp3',
      shout: './assets/audio/shout.mp3',
      ht_as_panas: './assets/audio/ht_as_panas.mp3',
      ht_no_s21: './assets/audio/ht_no_s21.mp3',
      ht_darurat: './assets/audio/ht_darurat.mp3',
    };
    for (const [key, url] of Object.entries(files)) {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
        .then((decoded) => {
          if (decoded) this.clips[key] = decoded;
        })
        .catch(() => {});
    }
  }

  setVolume(norm) {
    this.volume = Math.max(0, Math.min(1, norm));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  setSirenMode(mode) {
    this.sirenMode = mode === 'lonceng' ? 'lonceng' : 'kai';
    if (this.sirenOn) {
      this.stopSiren();
      this.startSiren();
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
    if (muted) {
      this.stopSiren();
      this.stopBell();
      this.stopAmbulance();
      this.stopTrainAudio();
      this.setAmbience('none');
      window.speechSynthesis?.cancel?.();
    } else {
      this.setAmbience(this.currentAmbience);
    }
  }

  playBuffer(buf, gainVal = 1.0, delaySec = 0) {
    if (!this.ctx || !this.master || !buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = gainVal;
    src.connect(g);
    g.connect(this.master);
    src.start(this.ctx.currentTime + delaySec);
    return true;
  }

  speakFallback(text, rate = 1.05, pitch = 1.0) {
    if (this.muted || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'id-ID';
      u.rate = rate;
      u.pitch = pitch;
      u.volume = this.volume;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  tone(freq, duration, type = 'sine', gainPeak = 0.14, slideTo = null, delaySec = 0) {
    if (!this.ctx || !this.master) return;
    const start = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  // Metallic bell overtone synthesis (ratios 1 : 2.0 : 2.76 : 4.07)
  strikeBell(baseFreq, duration = 0.75, gainPeak = 0.22, delaySec = 0) {
    const partials = [
      [1.0, 1.0, duration],
      [2.0, 0.45, duration * 0.72],
      [2.76, 0.28, duration * 0.5],
      [4.07, 0.14, duration * 0.3],
    ];
    for (const [ratio, amp, dur] of partials) {
      this.tone(baseFreq * ratio, dur, 'sine', gainPeak * amp, baseFreq * ratio * 0.996, delaySec);
    }
  }

  // Semboyan 55 crossing genta bell codes (1x Timur, 2x Barat, 4x Pembatalan, 8x Bahaya)
  playGentaCode(beats) {
    this.runReady(() => {
      const gap = beats >= 8 ? 0.24 : 0.38;
      for (let i = 0; i < beats; i++) {
        this.strikeBell(690, 0.85, 0.28, i * gap);
      }
    });
  }

  startBell(urgent = false) {
    if (this.bellOn) this.stopBell();
    this.bellOn = true;
    const ring = () => {
      if (!this.bellOn) return;
      this.runReady(() => {
        this.strikeBell(urgent ? 1240 : 1040, 0.26, 0.18, 0);
        this.strikeBell(urgent ? 1480 : 1240, 0.26, 0.15, 0.15);
      });
    };
    ring();
    this.bellTimer = setInterval(ring, urgent ? 1200 : 1950);
  }

  stopBell() {
    this.bellOn = false;
    if (this.bellTimer) {
      clearInterval(this.bellTimer);
      this.bellTimer = null;
    }
  }

  // Selectable Indonesian crossing gate alarm: Sirene Mengayun KAI or Lonceng Klasik
  startSiren() {
    if (this.sirenOn) return;
    this.sirenOn = true;
    this.runReady(() => {
      if (!this.sirenOn) return;
      if (this.sirenMode === 'kai') {
        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        const bp = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.value = 650;
        lfo.type = 'sine';
        lfo.frequency.value = 1.05;
        lfoGain.gain.value = 135;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        bp.type = 'bandpass';
        bp.frequency.value = 1250;
        bp.Q.value = 1.6;
        gain.gain.value = 0.13;

        osc.connect(bp);
        bp.connect(gain);
        gain.connect(this.master);
        osc.start();
        lfo.start();
        this.sirenNodes = { osc, lfo, gain };

        // Sync metallic crossing bell strike with the sweeping KAI siren
        this.strikeBell(920, 0.45, 0.16, 0);
        this.sirenTimer = setInterval(() => {
          if (this.sirenOn && this.ctx?.state === 'running') {
            this.strikeBell(920, 0.45, 0.16, 0);
          }
        }, 580);
      } else {
        // Classic Indonesian metallic gong crossing bell (teng-teng-teng)
        let flip = 0;
        const hit = () => {
          if (!this.sirenOn || this.ctx?.state !== 'running') return;
          this.strikeBell(flip % 2 === 0 ? 780 : 755, 0.52, 0.24, 0);
          flip += 1;
        };
        hit();
        this.sirenTimer = setInterval(hit, 520);
      }
    });
  }

  stopSiren() {
    this.sirenOn = false;
    if (this.sirenTimer) {
      clearInterval(this.sirenTimer);
      this.sirenTimer = null;
    }
    if (this.sirenNodes) {
      try {
        this.sirenNodes.osc.stop();
        this.sirenNodes.lfo.stop();
        this.sirenNodes.gain.disconnect();
      } catch {}
      this.sirenNodes = null;
    }
  }

  // Continuous spatial train engine rumble + rail-joint clack (dug-dug, dug-dug)
  updateTrainAudio(closestDist, speed, approaching, dt) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || closestDist > 125) {
      this.stopTrainAudio();
      return;
    }
    if (!this.trainNodes) {
      const rumbleSrc = this.ctx.createBufferSource();
      rumbleSrc.buffer = this.noiseBuffer;
      rumbleSrc.loop = true;
      const rumbleFilter = this.ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 180;
      const rumbleGain = this.ctx.createGain();
      rumbleGain.gain.value = 0.001;
      rumbleSrc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(this.master);
      rumbleSrc.start();

      const dieselOsc = this.ctx.createOscillator();
      dieselOsc.type = 'sawtooth';
      dieselOsc.frequency.value = 46;
      const dieselFilter = this.ctx.createBiquadFilter();
      dieselFilter.type = 'lowpass';
      dieselFilter.frequency.value = 140;
      const dieselGain = this.ctx.createGain();
      dieselGain.gain.value = 0.001;
      dieselOsc.connect(dieselFilter);
      dieselFilter.connect(dieselGain);
      dieselGain.connect(this.master);
      dieselOsc.start();

      this.trainNodes = { rumbleSrc, rumbleFilter, rumbleGain, dieselOsc, dieselGain };
    }

    const proximity = Math.max(0, 1 - closestDist / 115);
    const curved = proximity * proximity;
    const now = this.ctx.currentTime;
    const doppler = approaching ? 1.04 : 0.94;

    this.trainNodes.rumbleGain.gain.setTargetAtTime(curved * 0.44, now, 0.08);
    this.trainNodes.rumbleFilter.frequency.setTargetAtTime(140 + curved * 720, now, 0.08);
    this.trainNodes.dieselGain.gain.setTargetAtTime(curved * 0.16, now, 0.08);
    this.trainNodes.dieselOsc.frequency.setTargetAtTime((42 + speed * 0.45) * doppler, now, 0.08);

    // Rhythmic bogie rail-joint double clack (dug-dug ... dug-dug) when close
    if (closestDist < 68 && speed > 2) {
      const interval = Math.max(0.32, 11.5 / speed);
      this.clackAccum += dt;
      if (this.clackAccum >= interval) {
        this.clackAccum = 0;
        const vol = Math.min(0.28, curved * 0.32);
        this.tone(92 * doppler, 0.075, 'triangle', vol, 42, 0);
        this.tone(86 * doppler, 0.075, 'triangle', vol * 0.9, 38, 0.11);
      }
    }
  }

  stopTrainAudio() {
    if (!this.trainNodes) return;
    try {
      this.trainNodes.rumbleSrc.stop();
      this.trainNodes.dieselOsc.stop();
      this.trainNodes.rumbleGain.disconnect();
      this.trainNodes.dieselGain.disconnect();
    } catch {}
    this.trainNodes = null;
    this.clackAccum = 0;
  }

  // Authentic KAI Semboyan 35 multi-chord brass air horn (CC203/CC206)
  playHorn(klb = false) {
    this.runReady(() => {
      const freqs = klb ? [349, 440, 523] : [311, 392, 466];
      const now = this.ctx.currentTime;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1350;
      filter.Q.value = 2.2;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.22, now + 0.09);
      env.gain.setValueAtTime(0.2, now + 0.95);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
      filter.connect(env);
      env.connect(this.master);

      for (const f of freqs) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f * 0.96, now);
        osc.frequency.exponentialRampToValueAtTime(f, now + 0.08);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + 1.4);
      }
    });
  }

  // Toa Pos: 3-note KAI station chime followed by processed Indonesian megaphone voice clip
  playToaAnnouncement() {
    this.runReady(() => {
      this.strikeBell(659, 0.42, 0.2, 0);
      this.strikeBell(831, 0.42, 0.2, 0.22);
      this.strikeBell(988, 0.55, 0.22, 0.44);
      if (!this.playBuffer(this.clips.toa, 1.15, 0.72)) {
        setTimeout(() => {
          this.speakFallback('Perhatian! Kereta api akan segera melintas. Mohon berhenti di belakang palang pintu!', 1.0, 1.05);
        }, 700);
      }
    });
  }

  // Dedicated G Teriak! voice clip ("GOBLOK LU ANJING!!!") with aggressive punch & fallback
  playShoutImpact() {
    this.runReady(() => {
      if (!this.playBuffer(this.clips.shout, 1.45, 0)) {
        this.speakFallback('Goblok! Lu anjing!', 1.25, 0.85);
      }
    });
  }

  // HT Push-To-Talk key-up chirp when starting an HT hold
  playHtKeyUp() {
    this.runReady(() => {
      this.tone(1750, 0.055, 'square', 0.12, 1980, 0);
      this.tone(2100, 0.05, 'sine', 0.1, null, 0.06);
    });
  }

  // HT anomaly & emergency report radio transmission + Roger squelch
  playHtReport(kind) {
    this.runReady(() => {
      this.playRadioSquelch();
      const key = kind === 'as_panas' ? 'ht_as_panas' : kind === 'no_s21' ? 'ht_no_s21' : 'ht_darurat';
      const fallbackText =
        kind === 'as_panas'
          ? 'JPL 412 lapor PPKA! Terlihat percikan api as panas pada rangkaian kereta!'
          : kind === 'no_s21'
            ? 'JPL 412 lapor PPKA! Semboyan 21 belakang kereta tidak menyala!'
            : 'Darurat! JPL 412 minta henti luar biasa, ada halangan di rel!';
      const played = this.playBuffer(this.clips[key], 1.25, 0.16);
      if (played && this.clips[key]) {
        const endMs = Math.round((this.clips[key].duration + 0.22) * 1000);
        setTimeout(() => this.playRadioSquelch(), endMs);
      } else {
        setTimeout(() => this.speakFallback(fallbackText, 1.08, 1.0), 180);
      }
    });
  }

  // Realistic trilling brass pea-whistle (28 Hz FM modulation + air burst)
  playWhistle() {
    this.runReady(() => {
      const now = this.ctx.currentTime;
      const playBlast = (offset, dur) => {
        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 2780;
        lfo.type = 'sine';
        lfo.frequency.value = 29;
        lfoGain.gain.value = 175;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.linearRampToValueAtTime(0.22, now + offset + 0.02);
        g.gain.setValueAtTime(0.2, now + offset + dur - 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

        osc.connect(g);
        g.connect(this.master);
        osc.start(now + offset);
        lfo.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
        lfo.stop(now + offset + dur + 0.02);
      };
      playBlast(0, 0.22);
      playBlast(0.26, 0.28);
    });
  }

  // Crisp HT radio squelch static burst + roger pip on Warta radio callouts
  playRadioSquelch() {
    this.runReady(() => {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2200;
      bp.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start(now);
      src.stop(now + 0.16);
      this.tone(1480, 0.055, 'sine', 0.08, null, 0.13);
    });
  }

  // Ambient soundscape (rain + distant thunder on sore, night crickets on malam)
  setAmbience(kind) {
    if (kind !== 'none') this.currentAmbience = kind;
    if (this.rainNode) {
      try { this.rainNode.stop(); } catch {}
      this.rainNode = null;
    }
    if (this.cricketTimer) {
      clearInterval(this.cricketTimer);
      this.cricketTimer = null;
    }
    if (this.thunderTimer) {
      clearInterval(this.thunderTimer);
      this.thunderTimer = null;
    }
    if (this.muted || kind === 'none' || kind === 'pagi') return;

    this.runReady(() => {
      if (kind === 'sore') {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1150;
        const g = this.ctx.createGain();
        g.gain.value = 0.12;
        src.connect(bp);
        bp.connect(g);
        g.connect(this.master);
        src.start();
        this.rainNode = src;

        this.thunderTimer = setInterval(() => {
          if (Math.random() < 0.45 && !this.muted) this.playThunder();
        }, 12000);
      } else if (kind === 'malam') {
        this.cricketTimer = setInterval(() => {
          if (this.muted || this.ctx?.state !== 'running') return;
          for (let i = 0; i < 3; i++) {
            this.tone(4350, 0.045, 'sine', 0.024, 4280, i * 0.07);
          }
        }, 2800);
      }
    });
  }

  playThunder() {
    this.runReady(() => {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(160, now);
      lp.frequency.exponentialRampToValueAtTime(52, now + 1.8);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.15);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      src.start(now);
      src.stop(now + 2.1);
    });
  }

  startAmbulance() {
    if (this.ambOn) return;
    this.ambOn = true;
    this.ambStep = 0;
    const tick = () => {
      if (!this.ambOn) return;
      this.runReady(() => {
        const hi = this.ambStep % 2 === 0;
        this.tone(hi ? 940 : 660, 0.35, 'triangle', 0.12, hi ? 890 : 630);
        this.ambStep += 1;
      });
    };
    tick();
    this.ambTimer = setInterval(tick, 380);
  }

  stopAmbulance() {
    this.ambOn = false;
    if (this.ambTimer) {
      clearInterval(this.ambTimer);
      this.ambTimer = null;
    }
  }

  playBecakAlert() {
    this.runReady(() => {
      this.strikeBell(2250, 0.16, 0.22, 0);
      this.strikeBell(2550, 0.18, 0.22, 0.12);
      this.strikeBell(2250, 0.16, 0.2, 0.28);
    });
  }

  playEngineRev() {
    this.runReady(() => {
      this.tone(115, 0.26, 'sawtooth', 0.13, 310, 0);
      this.tone(310, 0.2, 'sawtooth', 0.09, 130, 0.25);
    });
  }

  playCoffeeSip() {
    this.runReady(() => this.tone(540, 0.16, 'sine', 0.14, 820));
  }

  playGateSnap() {
    this.runReady(() => {
      this.tone(140, 0.38, 'sawtooth', 0.26, 42);
      this.tone(420, 0.18, 'square', 0.18, 92);
    });
  }

  playBrakeScreech() {
    this.runReady(() => {
      this.tone(1520, 0.9, 'sawtooth', 0.14, 620);
      this.tone(1610, 0.85, 'triangle', 0.1, 590, 0.04);
    });
  }

  playPowerDown() {
    this.runReady(() => this.tone(260, 0.55, 'sawtooth', 0.18, 52));
  }

  playCrank() {
    this.runReady(() => this.tone(340, 0.07, 'square', 0.1, 210));
  }

  playClick() {
    this.runReady(() => this.tone(460, 0.07, 'square', 0.1, 280));
  }

  playLog() {
    this.runReady(() => this.tone(720, 0.12, 'triangle', 0.14, 980));
  }

  playError() {
    this.runReady(() => this.tone(195, 0.3, 'sawtooth', 0.18, 125));
  }
}
