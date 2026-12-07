window.VOLTYARD_AUDIO = (function () {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'triangle', gainVal = 0.08, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  return {
    setEnabled(val) {
      enabled = !!val;
    },
    isEnabled() {
      return enabled;
    },
    playBuild() {
      tone(320, 0.08, 'square', 0.06, 0);
      tone(480, 0.11, 'triangle', 0.07, 0.05);
    },
    playCoin() {
      tone(880, 0.07, 'sine', 0.06, 0);
      tone(1320, 0.14, 'sine', 0.06, 0.05);
    },
    playAlert() {
      tone(220, 0.14, 'sawtooth', 0.07, 0);
      tone(170, 0.18, 'sawtooth', 0.07, 0.14);
    },
    playClick() {
      tone(520, 0.04, 'triangle', 0.04, 0);
    }
  };
})();
