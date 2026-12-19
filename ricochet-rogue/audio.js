(function (root) {
  'use strict';

  const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

  class RicochetAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.hitStreak = 0;
      this.lastTickAt = 0;
    }

    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
    }

    resetVolley() {
      this.hitStreak = 0;
    }

    playHit(kind) {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      if (kind === 'normal' && now - this.lastTickAt < 0.028) return;
      this.lastTickAt = now;

      if (kind === 'heavy') {
        this.tone('triangle', 120, 48, 0.14, 0.16);
        return;
      }
      if (kind === 'steel' || kind === 'crit') {
        this.tone('square', 980, 1480, 0.07, 0.055);
        this.tone('sine', 1620, 1220, 0.09, 0.045);
        return;
      }
      if (kind === 'bumper') {
        this.tone('sine', 420, 680, 0.08, 0.09);
        return;
      }

      const idx = Math.min(PENTATONIC.length - 1, Math.floor(this.hitStreak / 2));
      const freq = PENTATONIC[idx] * (1 + Math.min(0.25, this.hitStreak * 0.004));
      this.hitStreak = Math.min(60, this.hitStreak + 1);
      this.tone('triangle', freq, freq * 1.04, 0.06, 0.07);
    }

    playBreak() {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.tone('sawtooth', 260, 95, 0.11, 0.07);
    }

    playBomb() {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.noiseBurst(0.22, 420, 0.18);
      this.tone('sine', 130, 36, 0.24, 0.18);
    }

    playLaser() {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.tone('sawtooth', 920, 220, 0.18, 0.09);
      this.tone('sine', 1280, 340, 0.16, 0.06);
    }

    playDraft() {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.chord([392.0, 493.88, 587.33], 0.06, 0.22, 0.06);
    }

    playClear() {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.chord([523.25, 659.25, 783.99, 1046.5], 0.055, 0.3, 0.065);
    }

    playGameOver() {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.chord([293.66, 261.63, 220.0], 0.11, 0.32, 0.07);
    }

    tone(type, startFreq, endFreq, duration, volume) {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    }

    noiseBurst(duration, cutoff, volume) {
      const now = this.ctx.currentTime;
      const sampleRate = this.ctx.sampleRate;
      const frameCount = Math.floor(sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.01);
    }

    chord(freqs, stagger, duration, volume) {
      const now = this.ctx.currentTime;
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const start = now + idx * stagger;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(volume, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      });
    }
  }

  root.RicochetAudio = RicochetAudio;
})(typeof window !== 'undefined' ? window : globalThis);
