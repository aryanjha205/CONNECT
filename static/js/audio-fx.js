/**
 * CONNECT OS — Web Audio API Sound Engine & Master Volume Controller
 */
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterVolume = 0.75;
    this.soundEffects = true;
    this.mediaElements = new Set();
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(pct) {
    this.masterVolume = Math.max(0, Math.min(1, Number(pct) / 100));
    this.mediaElements.forEach((el) => {
      try {
        el.volume = this.masterVolume;
      } catch {}
    });
  }

  setSoundEffects(enabled) {
    this.soundEffects = Boolean(enabled);
  }

  registerMedia(el) {
    if (!el) return;
    this.mediaElements.add(el);
    el.volume = this.masterVolume;
  }

  playTone(freq = 520, duration = 0.14, type = "sine", gainScale = 0.16) {
    if (!this.soundEffects || this.masterVolume <= 0) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainScale * this.masterVolume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playBootChime() {
    if (!this.soundEffects) return;
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.75, "triangle", 0.14), idx * 95);
    });
  }

  playNotify() {
    this.playTone(659.25, 0.16, "sine", 0.12);
    setTimeout(() => this.playTone(880, 0.22, "sine", 0.12), 110);
  }

  playAlarm() {
    [0, 220, 440].forEach((delay) => {
      setTimeout(() => this.playTone(880, 0.18, "triangle", 0.25), delay);
    });
  }
}

export const audioFX = new AudioEngine();
