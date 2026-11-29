// Tumbleworks — audio.js: all sounds are synthesised with WebAudio, so the
// game ships no audio files and makes no network request.

const Sfx = {
  ctx: null,
  master: null,
  lastThud: 0,

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.35;
        this.master.connect(this.ctx.destination);
      } catch (e) { /* no audio: the game still plays */ }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || !G.sound) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },

  noise(dur, vol, freq) {
    if (!this.ctx || !G.sound) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = freq || 800;
    const g = this.ctx.createGain();
    g.gain.value = vol || 0.2;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  },

  click() { this.ensure(); this.tone(660, 0.06, 'triangle', 0.12); },
  thud(v) {
    const now = performance.now();
    if (now - this.lastThud < 90) return; // avoid machine-gun thuds
    this.lastThud = now;
    this.ensure();
    this.noise(0.09, 0.12 + 0.25 * (v || 0.3), 300);
    this.tone(90, 0.1, 'sine', 0.18, 45);
  },
  snap() { this.ensure(); this.noise(0.05, 0.2, 2400); this.tone(220, 0.05, 'square', 0.06, 90); },
  pop() { this.ensure(); this.tone(520, 0.12, 'sine', 0.2, 980); },
  boom() {
    this.ensure();
    this.noise(0.7, 0.5, 220);
    this.tone(70, 0.6, 'sine', 0.5, 28);
  },
  win() {
    this.ensure();
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => setTimeout(() => this.tone(n, 0.22, 'triangle', 0.22), i * 110));
  },
  place() { this.ensure(); this.tone(440, 0.05, 'triangle', 0.1, 330); },
};
