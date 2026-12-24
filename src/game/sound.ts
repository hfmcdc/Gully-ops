class FpsSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public enabled = true;

  private ensure(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensure();
  }

  public playGunshot(distanceScale = 1, weapon: 'pistol' | 'ak47' = 'ak47') {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.05, Math.min(1, distanceScale));
    const isAk = weapon === 'ak47';

    // Punchy crack burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isAk ? 1280 : 2100, now);
    filter.frequency.exponentialRampToValueAtTime(isAk ? 260 : 520, now + (isAk ? 0.16 : 0.09));
    filter.Q.value = isAk ? 0.75 : 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime((isAk ? 0.46 : 0.34) * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isAk ? 0.19 : 0.1));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + (isAk ? 0.2 : 0.11));

    // Low thump body
    const osc = ctx.createOscillator();
    osc.type = isAk ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isAk ? 165 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(isAk ? 42 : 76, now + (isAk ? 0.11 : 0.065));
    const og = ctx.createGain();
    og.gain.setValueAtTime((isAk ? 0.34 : 0.22) * vol, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + (isAk ? 0.12 : 0.075));
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isAk ? 0.13 : 0.08));
  }

  public playCountdownBeep(finalFight = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = finalFight ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(finalFight ? 880 : 480, now);
    if (finalFight) {
      osc.frequency.exponentialRampToValueAtTime(1174, now + 0.12);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(finalFight ? 0.2 : 0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (finalFight ? 0.34 : 0.14));
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (finalFight ? 0.36 : 0.15));
  }

  public playReload() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const click = (t: number, f: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.06, now + t);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.055);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + 0.06);
    };
    click(0.08, 420);
    click(0.62, 680);
    click(0.95, 920);
  }

  public playHitmarker(headshot = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1680 : 1240, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 980 : 720, now + 0.065);
    const g = ctx.createGain();
    g.gain.setValueAtTime(headshot ? 0.22 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playKill() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523, 784, 1046].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.23);
    });
  }

  public playHurt() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playFootstep(sprinting = false) {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = sprinting ? 360 : 250;
    const g = ctx.createGain();
    g.gain.setValueAtTime(sprinting ? 0.07 : 0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.08);
  }
}

export const fpsSound = new FpsSoundEngine();
