import type { Held, Mixer } from './mixer';

/** Open chords in D, as notes. Any two in a row sound right, and none of them asks for anything. */
export const CHORDS = [[50, 57, 62, 66], [47, 54, 62, 66], [43, 55, 62, 69], [45, 57, 62, 64], [52, 59, 62, 67], [43, 57, 62, 66]] as const;
const MADE = [50, 62]; // the note each take of the pad was made on
const STAYS = 5; // s a chord lasts once nothing new comes

/** The take nearest a note, and how much faster to play it. */
export function pitched(note: number): { take: number; rate: number } {
  const take = Math.abs(note - MADE[0]) < Math.abs(note - MADE[1]) ? 0 : 1;
  return { take, rate: 2 ** ((note - MADE[take]) / 12) };
}

/** Hardly music: a warm chord that rises under a run of tricks, opens out with it, and is gone again when it is over. */
export class Music {
  private held: Held[] = [];
  private chord = -1;
  private left = 0; // s until it goes quiet
  private bright = 0;
  /** 0..1 how much is going on. */
  heat = 0;

  constructor(private mix: Mixer) {}

  private get cut(): number {
    return 380 + 700 * this.heat + 900 * this.bright;
  }

  private go(chord: number, up: number): void {
    if (!this.mix.ready) return; // still unpacking
    this.left = STAYS;
    if (chord === this.chord) return;
    this.chord = chord;
    for (const h of this.held) h.stop(1.1);
    this.held = CHORDS[chord].map((n, i) => {
      const h = this.mix.hold('pad', 'music', { ...pitched(n), tone: this.cut });
      h.level([0.5, 0.42, 0.36, 0.26][i] * (0.55 + 0.45 * this.heat), up);
      return h;
    });
  }

  /** One frame, `dt` s after the last and `up` 0..1 of the way to the sky. */
  follow(dt: number, up: number): void {
    if (!this.held.length) return;
    if ((this.left -= dt) < 0) {
      for (const h of this.held) h.stop(2);
      this.held = [];
      this.chord = -1;
      return;
    }
    if (Math.abs(up - this.bright) < 0.03) return;
    this.bright = up;
    for (const h of this.held) h.tone!.frequency.setTargetAtTime(this.cut, this.mix.now, 0.5);
  }

  /** The second trick in a row starts it, and each one after moves it on. */
  trick(run: number): void {
    if (run > 1) this.go((run - 2) % CHORDS.length, 0.7);
  }

  /** Something to be proud of. */
  cheer(): void {
    this.go(0, 0.4);
    this.left = STAYS + 2;
  }

  /** It all fell down. */
  fall(): void {
    this.left = 0;
  }
}
