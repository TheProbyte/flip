import closeFile from './close.ogg?url';
import wideFile from './wide.ogg?url';
import { LIST, type SoundName, type Take } from './list';

const RATE = 48000; // what the list counts in
const VOICES = 40;
/** Where a sound goes: out in the world, into the music, around everything, or straight to the ear whatever else is going on. */
export type Bus = 'world' | 'music' | 'far' | 'near';
export interface How {
  gain?: number;
  rate?: number;
  pan?: number; // -1..1
  after?: number; // s from now
  from?: number; // s into it to begin
  wet?: number; // how much of it echoes
  bus?: Bus;
  take?: number; // which one, or else any but the last
}
/** A sound that goes on for as long as it is wanted. */
export interface Held { level(to: number, slowly?: number): void; rate(to: number): void; tone?: BiquadFilterNode; stop(slowly: number): void }

let files: Promise<[AudioBuffer, AudioBuffer]> | null = null;
/** Unpacks the recordings. No touch is needed for that, so it is done long before the first sound is. */
export function fetchSounds(): Promise<[AudioBuffer, AudioBuffer]> {
  return files ??= Promise.all([closeFile, wideFile].map(async (f) =>
    new OfflineAudioContext(1, 1, RATE).decodeAudioData(await (await fetch(f)).arrayBuffer()))) as Promise<[AudioBuffer, AudioBuffer]>;
}

/** Plays the recordings, and says how each part of the whole sounds together. */
export class Mixer {
  readonly ctx = new AudioContext({ latencyHint: 'interactive' });
  readonly buses: Record<Bus, GainNode>;
  private packs: [AudioBuffer, AudioBuffer] | null = null;
  private out = this.ctx.createGain();
  private lid = this.ctx.createBiquadFilter(); // under water, or with the ears ringing, only the low part comes through
  private room = this.ctx.createConvolver();
  private last: Partial<Record<SoundName, number>> = {};
  private live = 0;

  constructor(ready: () => void) {
    const { ctx } = this, limit = ctx.createDynamicsCompressor(), wet = ctx.createGain(), bus = (to: AudioNode) => { const g = ctx.createGain(); g.connect(to); return g; };
    limit.threshold.value = -9;
    limit.knee.value = 8;
    limit.ratio.value = 8;
    limit.attack.value = 0.002;
    limit.release.value = 0.16;
    this.lid.type = 'lowpass';
    this.lid.frequency.value = 20000;
    this.lid.Q.value = 0.4;
    this.lid.connect(this.out);
    this.out.connect(limit).connect(ctx.destination);
    this.buses = { world: bus(this.lid), music: bus(this.lid), far: bus(this.lid), near: bus(this.out) };
    this.room.buffer = this.valley();
    this.room.connect(wet).connect(this.out);
    wet.gain.value = 0.9;
    void fetchSounds().then((p) => { this.packs = p; ready(); }, () => { /* no sound is better than no game */ });
  }

  get ready(): boolean {
    return !!this.packs;
  }
  get now(): number {
    return this.ctx.currentTime;
  }

  /** Open air with hills round it: a few late echoes in a soft tail. */
  private valley(): AudioBuffer {
    const { sampleRate: sr } = this.ctx, n = Math.round(sr * 1.7), b = this.ctx.createBuffer(2, n, sr);
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        low += (Math.random() * 2 - 1 - low) * (0.5 * Math.exp(-t * 1.6) + 0.06); // the top goes first
        d[i] = low * Math.min(1, t / 0.02) * Math.exp(-t * 4) * 0.5;
      }
      for (const [t, g] of [[0.031, 0.3], [0.067, 0.22], [0.113, 0.17], [0.19, 0.1]]) d[Math.round((t + k * 0.007) * sr)] += g;
    }
    return b;
  }

  private source(name: SoundName, take: number, rate: number): { node: AudioBufferSourceNode; from: number; long: number; wide: boolean } {
    const { takes, wide } = LIST[name] as Take, [from, n] = takes[take % takes.length], node = this.ctx.createBufferSource();
    node.buffer = this.packs![wide ? 1 : 0];
    node.playbackRate.value = rate;
    return { node, from: from / RATE, long: n / RATE, wide: !!wide };
  }

  play(name: SoundName, { gain = 1, rate = 1, pan = 0, after = 0, from = 0, wet = 0.12, bus = 'world', take }: How = {}): void {
    if (!this.packs || gain < 0.004 || this.live >= VOICES || this.ctx.state !== 'running') return;
    const n = (LIST[name] as Take).takes.length;
    // Never the same one twice running.
    if (take === undefined) take = n < 2 ? 0 : ((this.last[name] ?? 0) + 1 + Math.floor(Math.random() * (n - 1))) % n;
    this.last[name] = take;
    const { ctx } = this, s = this.source(name, take, rate), g = ctx.createGain(), at = ctx.currentTime + after;
    if (from >= s.long) return;
    g.gain.value = gain;
    if (from > 0) { // begun partway in, so it must not click
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain, at + 0.03);
    }
    let end: AudioNode = s.node.connect(g);
    if (pan && !s.wide) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      end = end.connect(p);
    }
    end.connect(this.buses[bus]);
    if (wet > 0) {
      const w = ctx.createGain();
      w.gain.value = wet;
      end.connect(w).connect(this.room);
    }
    this.live++;
    s.node.onended = () => { this.live--; end.disconnect(); };
    s.node.start(at, s.from + from, s.long - from);
  }

  /** Starts it from silence. */
  hold(name: SoundName, bus: Bus, { rate = 1, take = 0, tone }: { rate?: number; take?: number; tone?: number } = {}): Held {
    const { ctx } = this, s = this.source(name, take, rate), g = ctx.createGain(), filter = tone ? ctx.createBiquadFilter() : undefined;
    s.node.loop = true;
    s.node.loopStart = s.from;
    s.node.loopEnd = s.from + s.long;
    g.gain.value = 0;
    (filter ? s.node.connect(filter) : s.node).connect(g).connect(this.buses[bus]);
    if (filter) filter.frequency.value = tone!;
    s.node.start(0, s.from + Math.random() * s.long);
    return {
      tone: filter,
      level: (to, slowly = 0.1) => { g.gain.setTargetAtTime(to, ctx.currentTime, slowly); },
      rate: (to) => { s.node.playbackRate.setTargetAtTime(to, ctx.currentTime, 0.08); },
      stop: (slowly) => {
        g.gain.setTargetAtTime(0, ctx.currentTime, slowly);
        s.node.stop(ctx.currentTime + slowly * 6);
        s.node.onended = () => g.disconnect();
      },
    };
  }

  /** How loud all of it is, or one part of it. */
  level(to: number, slowly = 0.05, bus?: Bus): void {
    const g = (bus ? this.buses[bus] : this.out).gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, slowly);
  }
  /** Quickly down, then `rest` s later slowly back up. */
  duck(bus: Bus, to: number, rest: number, back: number, up: number): void {
    const { gain } = this.buses[bus], t = this.ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(to, t, 0.03);
    gain.setTargetAtTime(up, t + rest, back);
  }
  /** Lets through only what is lower than this. */
  close(hz: number, slowly: number, after = 0): void {
    const { frequency } = this.lid, t = this.ctx.currentTime;
    if (!after) frequency.cancelScheduledValues(t);
    frequency.setTargetAtTime(hz, t + after, slowly);
  }
}
