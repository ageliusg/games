export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
    this.engineGain = null;
    this.osc1 = null;
    this.osc2 = null;
    this.engineFilter = null;
    this.tireGain = null;
    this.tireFilter = null;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.35;
    this.masterGain.connect(this.ctx.destination);

    // Engine synth
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 360;
    this.engineFilter.Q.value = 2.4;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.osc1 = this.ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 65;

    this.osc2 = this.ctx.createOscillator();
    this.osc2.type = 'triangle';
    this.osc2.frequency.value = 32.5;

    this.osc1.connect(this.engineFilter);
    this.osc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.osc1.start();
    this.osc2.start();

    // Tire scrub noise
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    this.tireFilter = this.ctx.createBiquadFilter();
    this.tireFilter.type = 'bandpass';
    this.tireFilter.frequency.value = 1150;
    this.tireFilter.Q.value = 3.2;

    this.tireGain = this.ctx.createGain();
    this.tireGain.gain.value = 0;

    noiseSrc.connect(this.tireFilter);
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.masterGain);
    noiseSrc.start();

    this.initialized = true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.35, this.ctx.currentTime, 0.03);
    }
  }

  update(car, active) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!active || !car) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      this.tireGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const rpmRatio = Math.max(0, Math.min(1.1, car.rpm / car.spec.redlineRpm));
    const baseFreq = 44 + rpmRatio * 175;
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.02);
    this.osc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.02);

    const filterCutoff = 260 + rpmRatio * 1400 + car.throttle * 750;
    this.engineFilter.frequency.setTargetAtTime(filterCutoff, now, 0.03);

    const engVol = car.shiftTimer > 0 ? 0.04 : 0.14 + car.throttle * 0.14;
    this.engineGain.gain.setTargetAtTime(engVol, now, 0.02);

    const slipVol = car.lateralSlip > 0.22 ? Math.min(0.24, (car.lateralSlip - 0.22) * 0.35) : 0;
    this.tireGain.gain.setTargetAtTime(slipVol, now, 0.04);
  }

  playShift() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.06);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playBeep(high = false) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = high ? 880 : 440;
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (high ? 0.28 : 0.14));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (high ? 0.3 : 0.15));
  }
}
