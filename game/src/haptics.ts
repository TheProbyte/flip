import { bridge } from './native';

/** What a good motor can do: short knocks of different kinds, each `[kind, how strong, ms after the one before]`. */
export type Knock = [kind: 'click' | 'tick' | 'low' | 'thud' | 'rise' | 'fall', strength: number, after?: number];
/** `wave` is a buzz whose strength changes instead: ms and 0..255. `old` is for phones and browsers that can only go on and off. */
export interface Feel { knocks?: Knock[]; wave?: [ms: number, strength: number][]; old: number | number[] }

const at = (v: number) => Math.max(0.05, Math.min(1, v));
export const FEELS = {
  tap: (): Feel => ({ knocks: [['tick', 0.45]], old: 6 }),
  pick: (): Feel => ({ knocks: [['tick', 0.75]], old: 10 }),
  /** Down on something, by how hard. */
  touch: (v: number): Feel => ({ knocks: [['low', at(0.25 + 0.6 * v)]], old: 0 }),
  /** The lowest point, to feel the moment by. */
  lowest: (): Feel => ({ knocks: [['low', 0.6]], old: 8 }),
  perfect: (row: number): Feel => ({ knocks: [['click', 0.9], ['tick', at(0.35 + 0.08 * row), 45], ...(row > 2 ? [['tick', 0.9, 45] as Knock] : [])], old: 16 }),
  good: (): Feel => ({ knocks: [['click', 0.45]], old: 0 }),
  kick: (): Feel => ({ knocks: [['tick', 0.8]], old: 6 }),
  /** Once round, felt but hardly noticed. */
  turn: (n: number): Feel => ({ knocks: [['low', at(0.18 + 0.09 * n)]], old: 0 }),
  /** Another half twist, to count by and let go on. */
  half: (): Feel => ({ knocks: [['tick', 0.3]], old: 0 }),
  stomp: (size: number): Feel => ({ knocks: [['thud', at(0.6 + 0.1 * size)], ['click', 0.7, 30], ['tick', 0.4, 60]], old: 22 }),
  clean: (): Feel => ({ knocks: [['click', 0.75], ['low', 0.4, 40]], old: 10 }),
  sketchy: (): Feel => ({ knocks: [['tick', 0.8], ['tick', 0.5, 50], ['tick', 0.7, 35]], old: 10 }),
  link: (): Feel => ({ knocks: [['click', 0.6]], old: 8 }),
  slam: (v: number): Feel => ({ wave: [[14 + 22 * v, 90 + 140 * v], [40, 40 * v]], old: 12 + 25 * v }),
  crash: (v: number): Feel => ({ wave: [[45 + 45 * v, 170 + 85 * v], [30, 0], [40 + 40 * v, 90 + 100 * v], [60, 60 * v], [90, 25 * v]], old: [40 + 70 * v, 35, 30 + 30 * v] }),
  foam: (): Feel => ({ knocks: [['thud', 1], ['fall', 0.6, 20], ['low', 0.4, 70], ['low', 0.25, 90]], old: [30, 40, 20] }),
  slit: (): Feel => ({ knocks: [['click', 1], ['fall', 0.7, 10], ['low', 0.4, 90], ['low', 0.25, 110], ['low', 0.15, 130]], old: [30, 40, 30] }),
  plunge: (): Feel => ({ knocks: [['thud', 0.9], ['fall', 0.5, 20], ['low', 0.3, 90]], old: 18 }),
  slap: (): Feel => ({ wave: [[60, 255], [25, 0], [50, 190], [110, 60]], old: [90, 30, 60] }),
  send: (): Feel => ({ knocks: [['rise', 0.8], ['tick', 0.7, 30]], old: [8, 40, 12] }),
  cheer: (): Feel => ({ knocks: [['tick', 0.4], ['tick', 0.55, 70], ['tick', 0.7, 70], ['click', 0.9, 70], ['thud', 0.8, 90]], old: [10, 50, 10, 50, 26] }),
};

/** The way it is told to the app. */
export const spell = ({ knocks, wave }: Feel): string => (wave ? `~${wave.map(([ms, s]) => `${Math.round(ms)}:${Math.round(s)}`)}` : knocks!.map(([k, s, after = 0]) => `${k}:${s.toFixed(2)}:${after}`).join());

export function feel(what: Feel): void {
  if (bridge()?.feel?.(spell(what))) return;
  if (what.old) navigator.vibrate?.(what.old);
}
