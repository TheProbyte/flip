import type { Grade } from './trampoline';
import type { TrickInput } from './tricks';

/** Points for a pass down the tumble track. Each new move is worth more the longer the pass is; the same one again is worth half as much each time. */
export class PassScore {
  total = 0;
  /** What the last move brought in. */
  last = 0;
  moves = 0;
  private done = new Map<string, number>();
  private ways = new Set<string>();

  /** `flight` is left out for a move on the hands, `pit` is set for the last one, into the foam. */
  add(name: string, flight?: { did: TrickInput; flips: number; halfTwists: number; grade: Grade }, pit = false): number {
    const { did, flips, halfTwists, grade } = flight ?? {};
    const worth = did ? 100 * flips! + 90 * Math.max(0, flips! - 1) + 45 * halfTwists! + (did.style ? 50 : 0) + (did.shape === 'layout' && flips ? 20 : 0) : 25;
    const times = this.done.get(name) ?? 0, how = grade ? { stomped: 1.3, clean: 1, sketchy: 0.6, flop: 0 }[grade] : 1;
    this.done.set(name, times + 1);
    this.last = Math.round((worth * how * (1 + 0.12 * this.moves) * 0.5 ** times * (pit ? 1.5 : 1)) / 5) * 5;
    this.moves++;
    this.total += this.last;
    return this.last;
  }

  /** A way from one trick to the next that hasn't been used yet this time is worth something too. */
  link(way: string): number {
    if (this.ways.has(way) || !this.moves) return 0;
    this.ways.add(way);
    const more = 20 * (this.ways.size + 1);
    this.total += more;
    return more;
  }

  clear(): void {
    this.ways.clear();
    this.total = this.last = this.moves = 0;
    this.done.clear();
  }
}
