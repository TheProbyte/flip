/** All sound is made here in code: a soft bed thump, a note per bounce, and wind while spinning. */
const SCALE = [0, 2, 4, 7, 9];

export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private wind!: GainNode;
  private windTone!: BiquadFilterNode;
  private noise!: AudioBuffer;
  enabled = true;

  /** Browsers only allow audio after a touch, so call this from one. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && this.enabled) void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = (this.ctx = new AudioContext());
    this.out = ctx.createGain();
    this.out.gain.value = this.enabled ? 0.55 : 0;
    this.out.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    this.noise = noise;
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    this.windTone = ctx.createBiquadFilter();
    this.windTone.type = 'bandpass';
    this.windTone.Q.value = 0.8;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    src.connect(this.windTone).connect(this.wind).connect(this.out);
    src.start();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.ctx) this.out.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.05);
  }

  pause(paused: boolean): void {
    if (this.ctx) void (paused ? this.ctx.suspend() : this.ctx.resume());
  }

  /** Air rushing past: louder with spin and speed. */
  air(spin: number, speed: number): void {
    if (!this.ctx) return;
    const v = Math.min(1, spin / 9 + speed / 40);
    this.wind.gain.setTargetAtTime(v * v * 0.16, this.ctx.currentTime, 0.06);
    this.windTone.frequency.setTargetAtTime(280 + v * 900, this.ctx.currentTime, 0.06);
  }

  thump(strength: number): void {
    this.tone(120, 46, 0.28, 0.25 + strength * 0.35, 'sine');
  }

  /** Higher bounces play higher notes, always in key. */
  note(height: number, soft: boolean): void {
    const step = Math.min(14, Math.floor(height * 0.9));
    const semis = SCALE[step % 5] + 12 * Math.floor(step / 5);
    const f = 196 * 2 ** (semis / 12);
    this.tone(f, f, soft ? 0.7 : 1.3, 0.15, 'triangle');
    if (!soft) this.tone(f * 2, f * 2, 0.9, 0.045, 'sine', 0.07);
  }

  /** A clear bell for a perfect release, stepping up the scale with each one in a row. */
  perfect(row: number): void {
    const step = Math.min(row + 3, 14);
    const f = 392 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5) - 12) / 12);
    this.tone(f, f, 0.9, 0.16, 'sine');
    this.tone(f * 1.5, f * 1.5, 0.7, 0.07, 'sine', 0.05);
  }

  /** A leg snapping out. */
  kick(): void {
    this.tone(520, 170, 0.1, 0.1, 'triangle');
  }

  /** A slap, a boom under it, and the springs complaining. */
  crash(force: number): void {
    this.slap(0.09 + 0.05 * force, 2600, 0.55 + 0.4 * force);
    this.slap(0.4, 420, 0.5 * force);
    this.tone(150, 30, 0.55 + 0.25 * force, 0.5 + 0.3 * force, 'sine');
    this.tone(210, 58, 0.22, 0.25, 'triangle');
    for (let i = 0; i < 2 + Math.round(4 * force); i++) {
      const f = 330 + ((i * 197) % 260);
      this.tone(f, f * (i % 2 ? 1.5 : 0.62), 0.16, 0.05 * (1 - i / 8), 'triangle', 0.09 + i * 0.075);
    }
  }

  /** Into the water: a deep plunge and bubbles, or a slap like a door. */
  splash(kind: 'column' | 'plain' | 'sheet', force: number): void {
    if (kind === 'sheet') {
      this.slap(0.12, 3800, 0.95);
      this.slap(0.5, 1300, 0.5 + 0.3 * force);
      this.tone(170, 40, 0.3, 0.5, 'sine');
      return;
    }
    this.tone(260, 38, 0.5, 0.55, 'sine');
    this.slap(kind === 'column' ? 1.3 : 0.9, 1700, 0.5);
    this.slap(0.3, 500, 0.6);
    for (let i = 0; i < 7; i++) this.tone(240 + ((i * 137) % 260), 520 + ((i * 211) % 400), 0.09, 0.05, 'sine', 0.35 + i * 0.09);
  }

  /** Down again, softer. */
  slam(force: number): void {
    this.slap(0.08, 1500, 0.3 + 0.4 * force);
    this.tone(120, 34, 0.35, 0.25 + 0.3 * force, 'sine');
  }

  private slap(len: number, cut: number, vol: number): void {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), g = this.ctx.createGain(), low = this.ctx.createBiquadFilter();
    s.buffer = this.noise;
    low.type = 'lowpass';
    low.frequency.setValueAtTime(cut, t);
    low.frequency.exponentialRampToValueAtTime(cut / 5, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(low).connect(g).connect(this.out);
    s.start(t, Math.random());
    s.stop(t + len + 0.02);
  }

  private tone(from: number, to: number, len: number, vol: number, type: OscillatorType, delay = 0): void {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + len * 0.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + len + 0.05);
  }
}
