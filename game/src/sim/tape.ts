import { Ragdoll } from './ragdoll';
import { STEP, Trampoline, type Controls, type GameEvent } from './trampoline';

/** What the game was told at one step, and for how many steps in a row. */
interface Note { c: Controls; armed: boolean; n: number }

/** One bounce: from touching down, through the jump, to touching down again. */
interface Bounce {
  start: Trampoline;
  notes: Note[];
  steps: number;
  cliff: boolean;
  joins: boolean; // carries straight on from the one before
  run: number; // bounces of one combo share this
  name: string; // the trick, the dive or the crash. '' for a plain bounce
  kind: Kind;
  at: number; // the step it was named at
}
export type Kind = 'trick' | 'dive' | 'crash' | 'pit';

/** Something to watch again. */
export interface Clip { name: string; start: Trampoline; notes: Note[]; steps: number; cliff: boolean; marks: number[] }

const KEEP = 40; // bounces
/** s to keep watching after it is over. */
const AFTER: Record<Kind, number> = { trick: 0.6, dive: 1.3, crash: 1.9, pit: 1.6 };

function copy(sim: Trampoline): Trampoline {
  const out = Object.assign(Object.create(Object.getPrototypeOf(sim) as object) as Trampoline, structuredClone({ ...sim, events: [] }));
  if (out.ragdoll) Object.setPrototypeOf(out.ragdoll, Ragdoll.prototype);
  return out;
}

/**
 * Remembers the last bounces. Nothing is filmed: the game plays the same way every time it is told the same things,
 * so a starting point and the touches are enough to see it all again from any moment, at any speed.
 */
export class Tape {
  private bounces: Bounce[] = [];
  private run = 0;
  private last: Bounce | null = null;

  /** Before each step. */
  note(sim: Trampoline, c: Controls, cliff: boolean): void {
    if (!this.bounces.length) this.cut(sim, cliff, false);
    const b = this.bounces[this.bounces.length - 1], was = b.notes[b.notes.length - 1], { armed } = sim;
    b.steps++;
    if (was && was.armed === armed && was.c.down === c.down && was.c.dx === c.dx && was.c.dy === c.dy && was.c.second === c.second && was.c.taps === c.taps && was.c.presses === c.presses) was.n++;
    else b.notes.push({ c: { ...c }, armed, n: 1 });
  }

  /** Takes back the step just noted: it moved the game somewhere else, which is no part of what it was doing. */
  undo(): void {
    const b = this.bounces[this.bounces.length - 1], was = b?.notes[b.notes.length - 1];
    if (!was) return;
    b.steps--;
    if (!--was.n) b.notes.pop();
  }

  /** A new bounce begins here. `joins` is false when the game was moved rather than played to this point. */
  cut(sim: Trampoline, cliff: boolean, joins = true): void {
    this.bounces.push({ start: copy(sim), notes: [], steps: 0, cliff, joins, run: this.run, name: '', kind: 'trick', at: 0 });
    if (this.bounces.length > KEEP) this.bounces.shift();
  }

  /** The bounce just now is worth watching. Something `small` is only shown as part of a combo. */
  name(name: string, kind: Kind, small = false): void {
    const b = this.bounces[this.bounces.length - 1];
    if (!b) return;
    Object.assign(b, { name, kind, at: b.steps, run: this.run });
    if (!small) this.last = b;
  }

  /** The combo is over. */
  endRun(): void {
    this.run++;
  }

  clear(): void {
    this.bounces = [];
    this.last = null;
  }

  /** The last thing done, and the whole combo it was part of if there was one. */
  clips(): Clip[] {
    const end = this.last ? this.bounces.indexOf(this.last) : -1;
    if (end < 0) return [];
    let from = end;
    while (from > 0 && this.bounces[from].joins && this.bounces[from - 1].name && this.bounces[from - 1].run === this.bounces[end].run) from--;
    return [this.clip(end, end), ...(from < end ? [this.clip(from, end)] : [])];
  }

  private clip(from: number, end: number): Clip {
    const part = this.bounces.slice(from, end + 1), notes = part.flatMap((b) => b.notes.map((n) => ({ ...n }))), marks: number[] = [];
    let steps = 0;
    for (const b of part) {
      marks.push(steps + b.at);
      steps += b.steps;
    }
    // A little of what came next. Asked for sooner than that, it carries on by itself with no thumb down.
    for (const b of this.bounces.slice(end + 1)) {
      if (!b.joins) break;
      notes.push(...b.notes.map((n) => ({ ...n })));
    }
    const last = this.bounces[end];
    return {
      name: from < end ? `${end - from + 1} trick combo` : last.name, start: part[0].start, notes, cliff: last.cliff, marks,
      steps: marks[marks.length - 1] + Math.round(AFTER[last.kind] / STEP),
    };
  }
}

const EVERY = 60; // steps between the points it can jump back to

/** Plays a clip, forward or to any moment of it. */
export class Playback {
  sim: Trampoline;
  at = 0;
  private saved = new Map<number, Trampoline>();
  private told: { c: Controls; armed: boolean }[] = [];

  constructor(readonly clip: Clip) {
    for (const { c, armed, n } of clip.notes) for (let i = 0; i < n && this.told.length < clip.steps; i++) this.told.push({ c, armed });
    const { c } = this.told[this.told.length - 1] ?? { c: { dx: 0, dy: 0 } };
    while (this.told.length < clip.steps) this.told.push({ c: { ...c, down: false }, armed: false });
    this.sim = copy(clip.start);
    this.saved.set(0, copy(clip.start));
  }

  get over(): boolean {
    return this.at >= this.told.length;
  }

  get length(): number {
    return this.told.length;
  }

  /** One step on. Returns what happened in it. */
  step(): GameEvent[] {
    if (this.over) return [];
    const { c, armed } = this.told[this.at++];
    this.sim.armed = armed;
    this.sim.step(c);
    const events = this.sim.events.splice(0);
    if (this.at % EVERY === 0 && !this.saved.has(this.at)) this.saved.set(this.at, copy(this.sim));
    return events;
  }

  /** To any moment. `passing` sees each step on the way there. */
  seek(to: number, passing?: (sim: Trampoline, at: number) => void): void {
    to = Math.max(0, Math.min(this.told.length, Math.round(to)));
    // Come from a little before, so whatever trails behind has something to trail from.
    let from = Math.max(0, Math.floor((to - EVERY) / EVERY) * EVERY);
    while (!this.saved.has(from)) from -= EVERY;
    this.sim = copy(this.saved.get(from)!);
    this.at = from;
    while (this.at < to) {
      this.step();
      passing?.(this.sim, this.at);
    }
  }
}
