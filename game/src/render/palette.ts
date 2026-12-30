type RGB = [number, number, number];
export interface Palette {
  sky: string[];
  hills: string[];
  sun: string;
  cloud: string;
}

/** One palette per layer of the climb, blended by altitude in metres. */
const LAYERS: { at: number; p: Palette }[] = [
  { at: 2, p: { sky: ['#17324d', '#1f5a6b', '#5fa59a', '#d6dfae'], hills: ['#4a978f', '#2b7078', '#1b4c5c', '#122f42'], sun: '#ff7a3d', cloud: '#eef0cf' } },
  { at: 11, p: { sky: ['#2a3566', '#6a5590', '#e0808a', '#ffd19a'], hills: ['#8c6b95', '#5f5488', '#403f73', '#262a55'], sun: '#ffb14a', cloud: '#ffe9d2' } },
  { at: 21, p: { sky: ['#060b1f', '#0e1740', '#292d6e', '#6b4f93'], hills: ['#4a417f', '#322f68', '#212352', '#14173a'], sun: '#ff8f6b', cloud: '#8f8cc4' } },
];

/** Front and back are different colours, so a half twist is easy to see. */
export const BODY = {
  skin: '#f0a77c', skinFar: '#b96f52', front: '#fff3d6', frontFar: '#cdbb98', back: '#ff5d4d', backFar: '#b83a35',
  shorts: '#1d4f63', shortsFar: '#143a4c', stripe: '#ffb14a', shoe: '#fff3d6', shoeFar: '#c3b391',
  hair: '#12202f', band: '#ffb14a', eye: '#12202f',
  long: false, // trousers instead of shorts
  tail: true, // ponytail
};
export const BED = {
  mat: '#10263a', matLand: '#6fd3ae', under: '#21475e', gap: '#0b1826', pad: '#ff5d4d', padFar: '#d64a42', padDark: '#a93834',
  leg: '#4b929a', legFar: '#2c646e', spring: '#8fb9b4', mark: '#f4d9b8', light: '#fff3d6', now: '#ffc55c', word: '#a8f0d0',
};
/** The trail has two sides as well, so it turns over with each half twist. */
export const RIBBON = ['#fff3d6', '#ff7a5c'];

const parse = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
export function mixColor(a: string, b: string, t: number): string {
  const x = parse(a), y = parse(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

export function paletteAt(altitude: number): Palette {
  let i = 0;
  while (i < LAYERS.length - 2 && altitude > LAYERS[i + 1].at) i++;
  const a = LAYERS[i], b = LAYERS[i + 1];
  const t = Math.max(0, Math.min(1, (altitude - a.at) / (b.at - a.at)));
  const mix = (x: string[], y: string[]) => x.map((c, n) => mixColor(c, y[n], t));
  return {
    sky: mix(a.p.sky, b.p.sky), hills: mix(a.p.hills, b.p.hills),
    sun: mixColor(a.p.sun, b.p.sun, t), cloud: mixColor(a.p.cloud, b.p.cloud, t),
  };
}
