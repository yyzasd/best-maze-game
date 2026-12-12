// audio-synth.js — every sound in Lantern Deep is synthesised with
// WebAudio: soft boot-steps on stone, a brass key chime, the gate
// unlocking, a sentry sting, and a little descent jingle. No audio
// files, no network. Created lazily on the first user gesture.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.stepFlip = false;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startCaveBed();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, seconds, type = 'sine', volume = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + seconds);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  noise(seconds, volume, filterFreq, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t0);
  }

  // A barely-there cave bed: two detuned low sines through a slow swell.
  startCaveBed() {
    const gain = this.ctx.createGain();
    gain.gain.value = 0.035;
    const swell = this.ctx.createOscillator();
    swell.frequency.value = 0.07;
    const swellGain = this.ctx.createGain();
    swellGain.gain.value = 0.02;
    swell.connect(swellGain).connect(gain.gain);
    for (const freq of [55, 82.4]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start();
    }
    gain.connect(this.master);
    swell.start();
  }

  step(sprinting) {
    this.stepFlip = !this.stepFlip;
    this.noise(0.07, sprinting ? 0.10 : 0.06, this.stepFlip ? 420 : 340);
  }

  bump() { this.noise(0.09, 0.12, 180); this.tone(72, 0.12, 'sine', 0.10, 48); }
  pickupGem() { this.tone(1318, 0.16, 'sine', 0.16); this.tone(1975, 0.22, 'sine', 0.12, null, 0.05); }
  pickupKey() {
    this.tone(988, 0.14, 'triangle', 0.2);
    this.tone(1318, 0.2, 'triangle', 0.2, null, 0.09);
    this.noise(0.08, 0.05, 4000, 0.02);
  }
  pickupTool() { this.tone(660, 0.12, 'triangle', 0.16, 880); }
  lockedGate() { this.tone(196, 0.2, 'square', 0.07); this.noise(0.12, 0.1, 900); }
  gateOpens() {
    this.noise(0.5, 0.14, 500);
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.16, null, i * 0.11));
  }
  flare() { this.noise(0.35, 0.16, 2400); this.tone(440, 0.3, 'sine', 0.08, 880); }
  compassPing() { this.tone(1568, 0.35, 'sine', 0.14, 1175); }
  sentrySting() {
    this.tone(740, 0.3, 'sawtooth', 0.14, 233);
    this.tone(466, 0.34, 'sawtooth', 0.10, 155, 0.03);
    this.noise(0.2, 0.12, 1600);
  }
  levelComplete() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.18, null, i * 0.13));
    this.tone(1318, 0.9, 'sine', 0.14, null, 0.55);
  }
  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.16, null, i * 0.2));
  }
  uiClick() { this.tone(880, 0.06, 'triangle', 0.08); }
}
