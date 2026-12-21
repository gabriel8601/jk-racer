// WebAudio 音效：引擎声 / 漂移摩擦声 / 提示音（无音频环境自动降级）
export class Sound {
  constructor() {
    this.ok = false;
    this.muted = false;
  }

  init() {
    if (this.ok) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      this.ctx = ctx;

      this.master = ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(ctx.destination);

      // ---- 引擎：锯齿波(主) + 方波(次低八度) ----
      this.engGain = ctx.createGain();
      this.engGain.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      this.engGain.connect(lp);
      lp.connect(this.master);

      this.osc1 = ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.g1 = ctx.createGain(); this.g1.gain.value = 0.6;
      this.osc1.connect(this.g1); this.g1.connect(this.engGain);

      this.osc2 = ctx.createOscillator();
      this.osc2.type = 'square';
      this.g2 = ctx.createGain(); this.g2.gain.value = 0.25;
      this.osc2.connect(this.g2); this.g2.connect(this.engGain);

      this.osc1.start(); this.osc2.start();

      // ---- 漂移/草地摩擦：循环白噪声 + 带通 ----
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2200;
      bp.Q.value = 0.8;
      this.noiseGain = ctx.createGain();
      this.noiseGain.gain.value = 0;
      noise.connect(bp); bp.connect(this.noiseGain); this.noiseGain.connect(this.master);
      noise.start();

      this.ok = true;
    } catch (e) { /* 静默降级 */ }
  }

  engine(speed, throttle, sliding) {
    if (!this.ok || this.muted) return;
    const t = this.ctx.currentTime;
    const f = 60 + speed * 6.2 + throttle * 22;
    this.osc1.frequency.setTargetAtTime(f, t, 0.06);
    this.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    this.engGain.gain.setTargetAtTime(0.06 + throttle * 0.12 + speed * 0.0018, t, 0.08);
    this.noiseGain.gain.setTargetAtTime(sliding ? 0.16 : 0, t, 0.05);
  }

  idleOff() {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(0, t, 0.15);
    this.noiseGain.gain.setTargetAtTime(0, t, 0.1);
  }

  beep(freq = 440, dur = 0.15, vol = 0.4) {
    if (!this.ok || this.muted) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(this.master);
    o.start();
    o.stop(ctx.currentTime + dur + 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.idleOff();
    return this.muted;
  }
}
