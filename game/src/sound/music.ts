import type { SoundName } from './list';
import type { Held, How, Mixer } from './mixer';

/** Chords in D, as notes: the low one, what is held under everything, and the ladder that tunes climb. Any two in a row sound right. */
export const CHORDS = [
  { bass: 38, held: [50, 57, 66, 76], ladder: [62, 66, 69, 74, 76, 78, 81, 86] }, // D
  { bass: 35, held: [47, 57, 62, 66], ladder: [59, 62, 66, 69, 74, 78, 81, 86] }, // B minor
  { bass: 31, held: [43, 59, 62, 66], ladder: [62, 66, 67, 71, 74, 78, 81, 83] }, // G
  { bass: 33, held: [45, 57, 62, 64], ladder: [57, 62, 64, 69, 74, 76, 81, 88] }, // A, waiting
  { bass: 40, held: [52, 55, 62, 66], ladder: [59, 62, 66, 67, 71, 74, 78, 83] }, // E minor
  { bass: 31, held: [43, 57, 59, 66], ladder: [62, 66, 69, 71, 74, 78, 81, 86] }, // G again, brighter
] as const;
/** Notes that go with every one of them, for the bells that count perfects in a row. */
const STEPS = [62, 66, 69, 74, 76, 78, 81, 83, 86, 88, 90, 93];

/** Which note each take of an instrument was made on. */
const MADE: Partial<Record<SoundName, number[]>> = { kalimba: [62, 74, 86], mallet: [50, 57, 62], bell: [74, 86], harp: [50, 62, 74], bass: [38], pad: [50, 62, 74], glass: [74], back: [74] };
/** The take nearest a note, and how much faster to play it. */
export function pitched(name: SoundName, note: number): { take: number; rate: number } {
  const made = MADE[name]!, take = made.reduce((best, m, i) => (Math.abs(m - note) < Math.abs(made[best] - note) ? i : best), 0);
  return { take, rate: 2 ** ((note - made[take]) / 12) };
}

/** The tune a jump makes: beats as shares of the time in the air, and how far up the ladder each one is. It climbs and falls as the jumper does. */
export function tune(time: number, heat: number): { at: number; step: number }[] {
  const beats = Math.max(2, Math.min(16, 2 * Math.round(time / 0.52))), every = heat < 0.2 ? beats / 2 : heat < 0.55 ? 2 : 1, out = [];
  for (let i = every < beats / 2 ? every : 0; i < beats; i += every) {
    const at = i / beats, arc = 1 - (2 * at - 1) ** 2;
    out.push({ at, step: Math.round(arc * (3 + 4 * Math.min(1, time / 2.4))) + (i % 2) });
  }
  return out;
}

/** The music is made by the jumping: each bounce is a beat, each trick a new chord, and a run of them fills it out. */
export class Music {
  private chord = 0;
  private held: Held[] = [];
  private bounces = 0;
  private notes: { at: number; step: number }[] = [];
  private bright = 0;
  /** 0..1 how much is going on. */
  heat = 0;

  constructor(private mix: Mixer) {}

  note(name: SoundName, note: number, how: How = {}): void {
    this.mix.play(name, { bus: 'music', wet: 0.3, ...pitched(name, note), ...how });
  }

  /** On to a chord. The last one melts away under it. */
  private go(chord: number, slowly = 0.5): void {
    if (this.held.length && chord === this.chord) return;
    this.chord = chord;
    if (!this.mix.ready) return; // still unpacking: the start will play it
    for (const h of this.held) h.stop(slowly);
    this.held = CHORDS[chord].held.map((n, i) => {
      const { take, rate } = pitched('pad', n), h = this.mix.hold('pad', 'music', { take, rate, tone: this.cut });
      h.level([0.5, 0.42, 0.36, 0.26][i], slowly);
      return h;
    });
  }
  private get cut(): number {
    return 420 + 2600 * this.bright ** 1.5;
  }

  start(): void {
    this.go(this.chord, 0.9);
    [0, 2, 3, 5, 7].forEach((s, i) => this.note('harp', CHORDS[0].ladder[s], { after: 0.05 + i * 0.09, gain: 0.5 - i * 0.04, pan: (i - 2) * 0.2 }));
  }

  /** Down on the bed: the low note under everything. */
  land(strength: number, trick: boolean): void {
    this.notes = [];
    if (!trick && ++this.bounces % 2 === 0) this.go((this.chord + 1) % 4);
    this.note('bass', CHORDS[this.chord].bass + 12 * +(CHORDS[this.chord].bass < 34), { gain: 0.45 + 0.4 * strength, wet: 0.05 });
  }

  /** Off it again, for this many seconds. */
  leave(time: number): void {
    this.notes = time > 0.5 ? tune(time, this.heat) : [];
  }

  /** `past` is the share of the jump gone, `soon` how much of it goes by before this is asked again, and `time` all of it in s. */
  fly(past: number, soon: number, time: number, slow: number): void {
    while (this.notes.length && this.notes[0].at < past + soon) {
      const { at, step } = this.notes.shift()!;
      if (at < past - 0.1) continue; // missed, so better left out
      const note = this.up(step), high = this.heat > 0.55 && step % 2 === 1;
      this.note(high ? 'kalimba' : 'harp', note, { after: Math.max(0, ((at - past) * time) / slow), gain: (high ? 0.3 : 0.42) + 0.14 * this.heat, pan: Math.sin(step * 2.4) * 0.45, wet: 0.4 });
    }
  }

  private up(step: number): number {
    const { ladder } = CHORDS[this.chord], n = ladder.length;
    return ladder[step % n] + 12 * Math.floor(step / n);
  }

  /** A trick landed: a new chord, rolled, with more notes the bigger it was. */
  trick(run: number, size: number, grade: number): void {
    this.go((run * 1) % CHORDS.length, 0.25);
    const n = 3 + Math.min(4, Math.round(size)), from = Math.min(4, Math.floor(run / 2));
    for (let i = 0; i < n; i++) this.note('kalimba', this.up(from + i), { after: 0.02 + i * (0.034 + 0.02 * (1 - grade)), gain: (0.34 + 0.3 * grade) * (1 - i * 0.05), pan: (i / n - 0.4) * 0.7 });
    this.note('mallet', CHORDS[this.chord].held[1], { gain: 0.5, after: 0.02 });
    if (grade === 1) this.note('bell', this.up(from + n), { after: 0.05 + n * 0.034, gain: 0.34, wet: 0.5 });
  }

  /** One more done on the way: a single note up. */
  step(run: number, gain = 0.6): void {
    this.note('kalimba', STEPS[Math.min(STEPS.length - 1, run)], { gain });
    this.note('mallet', STEPS[Math.min(STEPS.length - 1, run)] - 12, { gain: gain * 0.6 });
  }

  /** A clear bell, one step higher for each in a row. */
  perfect(row: number): void {
    const n = STEPS[Math.min(STEPS.length - 1, row + 2)];
    this.note('bell', n, { gain: 0.75, wet: 0.45, bus: 'near' });
    this.note('bell', n + 7, { gain: 0.22, wet: 0.5, after: 0.055, bus: 'near' });
  }

  /** Something to be proud of. */
  cheer(): void {
    this.go(0, 0.3);
    [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => {
      this.note('kalimba', n, { after: i * 0.075, gain: 0.6, bus: 'near', pan: (i - 3) * 0.16 });
      if (i % 2 === 0) this.note('bell', n + 12, { after: i * 0.075 + 0.03, gain: 0.3, bus: 'near', wet: 0.5 });
    });
    for (const n of [50, 57, 62, 66]) this.note('mallet', n, { after: 0.56, gain: 0.5, bus: 'near' });
    this.mix.play('spark', { after: 0.5, gain: 1.2, bus: 'near', wet: 0.3 });
  }

  /** It all fell down. */
  fall(): void {
    this.notes = [];
    this.bounces = 0;
    this.go(1, 0.6);
    this.note('mallet', 47, { gain: 0.4, after: 0.12, bus: 'near' });
    this.note('mallet', 42, { gain: 0.45, after: 0.3, bus: 'near' });
  }

  /** Higher up is brighter. */
  height(share: number): void {
    if (Math.abs(share - this.bright) < 0.02) return;
    this.bright = share;
    for (const h of this.held) h.tone!.frequency.setTargetAtTime(this.cut, this.mix.now, 0.25);
  }
}
