import { glyph, type Ctx } from './brush';

const T = 64;
type Tile = (c: Ctx, ink: string) => void;
const each = (spots: [number, number][], f: (x: number, y: number, i: number) => void) => spots.forEach(([x, y], i) => { for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) f(x + dx, y + dy, i); });
const blobs = (c: Ctx, color: string, spots: [number, number, number, number, number][]) => {
  c.fillStyle = color;
  each(spots.map(([x, y]) => [x, y]), (x, y, i) => { const [, , a, b, t] = spots[i]; c.beginPath(); c.ellipse(x, y, a, b, t, 0, 7); c.fill(); });
};
const rows = (kind: string, r: number, colors: string[]): Tile => (c, ink) => each([[16, 16], [48, 48]], (x, y, i) => { c.fillStyle = colors[i % colors.length] || ink; glyph(c, kind, x, y, r, i * 0.3); });
const lines = (c: Ctx, color: string, wide: number, at: number[], down: boolean) => { c.fillStyle = color; for (const x of at) if (down) c.fillRect(x, 0, wide, T); else c.fillRect(0, x, T, wide); };

/** Patterns to lay over plain cloth, each a square that repeats. The ink is the trim colour unless a print has its own. */
const TILES: Record<string, Tile> = {
  stripes: (c, ink) => lines(c, ink, 10, [4, 36], true),
  hoops: (c, ink) => lines(c, ink, 13, [6, 38], false),
  pins: (c, ink) => lines(c, ink, 3, [6, 22, 38, 54], true),
  gingham: (c, ink) => { c.globalAlpha = 0.45; lines(c, ink, 16, [0, 32], true); lines(c, ink, 16, [0, 32], false); },
  checker: (c, ink) => { c.fillStyle = ink; for (let i = 0; i < 16; i++) if ((i + (i >> 2)) % 2) c.fillRect((i % 4) * 16, (i >> 2) * 16, 16, 16); },
  plaid: (c, ink) => { c.globalAlpha = 0.5; lines(c, ink, 20, [8], true); lines(c, ink, 20, [8], false); c.globalAlpha = 0.9; lines(c, '#fff3d6', 2, [46], true); lines(c, '#fff3d6', 2, [46], false); c.globalAlpha = 0.35; lines(c, '#12202f', 5, [52], true); lines(c, '#12202f', 5, [52], false); },
  argyle: (c, ink) => { c.fillStyle = ink; each([[32, 32]], (x, y) => { c.beginPath(); c.moveTo(x, y - 30); c.lineTo(x + 17, y); c.lineTo(x, y + 30); c.lineTo(x - 17, y); c.fill(); }); c.strokeStyle = '#ffffffb0'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(T, T); c.moveTo(T, 0); c.lineTo(0, T); c.stroke(); },
  dots: rows('dot', 9, ['']),
  stars: rows('star', 15, ['']),
  hearts: rows('heart', 11, ['']),
  bolts: rows('bolt', 17, ['']),
  flowers: (c) => { rows('flower', 17, ['#ffffff', '#ffd34f'])(c, ''); each([[48, 16], [16, 48]], (x, y) => { c.fillStyle = '#3fae7a'; glyph(c, 'leaf', x, y, 12, 0.8); }); each([[16, 16], [48, 48]], (x, y) => { c.fillStyle = '#ff8a4c'; glyph(c, 'dot', x, y, 5); }); },
  cherries: (c) => { c.strokeStyle = '#3f9a55'; c.lineWidth = 3; each([[16, 18], [48, 50]], (x, y) => { c.beginPath(); c.moveTo(x - 7, y + 6); c.quadraticCurveTo(x - 4, y - 8, x + 4, y - 13); c.quadraticCurveTo(x + 6, y - 6, x + 8, y + 5); c.stroke(); c.fillStyle = '#e0283f'; glyph(c, 'dot', x - 7, y + 8, 7); glyph(c, 'dot', x + 8, y + 7, 7); }); },
  bananas: (c) => { c.strokeStyle = '#ffd53d'; c.lineCap = 'round'; c.lineWidth = 9; each([[18, 14], [48, 46]], (x, y, i) => { c.beginPath(); c.arc(x, y, 13, i ? 0.3 : 3.6, i ? 2.4 : 5.7); c.stroke(); }); },
  smileys: (c) => each([[18, 18], [50, 50]], (x, y) => { c.fillStyle = '#ffd53d'; glyph(c, 'dot', x, y, 13); c.fillStyle = c.strokeStyle = '#3a2408'; glyph(c, 'dot', x - 4, y - 3, 2); glyph(c, 'dot', x + 4, y - 3, 2); c.lineWidth = 2; c.beginPath(); c.arc(x, y + 1, 6.5, 0.4, 2.75); c.stroke(); }),
  camo: (c) => { blobs(c, '#3e5a34', [[14, 14, 17, 8, 0.4], [48, 40, 16, 10, -0.5], [20, 52, 10, 6, 1]]); blobs(c, '#2a3428', [[40, 12, 11, 6, -0.4], [10, 36, 10, 6, 0.7], [56, 58, 9, 6, 0.2]]); blobs(c, '#a48a5c', [[30, 30, 9, 5, 0.9], [58, 24, 7, 4, 0]]); },
  leopard: (c) => { const at: [number, number, number, number, number][] = [[12, 12, 8, 6, 0.3], [40, 8, 7, 6, 1], [28, 32, 9, 7, -0.4], [56, 34, 7, 6, 0.8], [12, 52, 7, 7, 0], [44, 56, 8, 6, 0.5]]; blobs(c, '#3a2012', at); blobs(c, '#b8743a', at.map(([x, y, a, b, t]) => [x + 1, y + 1, a * 0.5, b * 0.5, t])); },
  cow: (c) => blobs(c, '#23222b', [[14, 16, 15, 10, 0.5], [48, 44, 14, 12, -0.3], [50, 8, 7, 5, 0], [12, 50, 7, 8, 0.4]]),
  tiger: (c) => { c.fillStyle = '#2a1712'; for (const [y, s] of [[8, 1], [24, -1], [40, 1], [56, -1]]) for (const x of [0, T]) { c.beginPath(); c.moveTo(s > 0 ? 0 : T, y - 5); c.quadraticCurveTo(32, y - 4, s > 0 ? 46 : 18, y + 4); c.quadraticCurveTo(32, y + 5, s > 0 ? 0 : T, y + 4); c.fill(); if (x) break; } },
  tiedye: (c) => { ['#ff5d7a', '#ffb14a', '#ffe45c', '#4fcf9f', '#3f9bff', '#a45cff'].forEach((q, i) => { c.strokeStyle = q; c.lineWidth = 7; c.beginPath(); for (let a = 0; a < 7; a += 0.2) c.lineTo(32 + Math.cos(a) * (33 - i * 5.8), 32 + Math.sin(a) * (33 - i * 5.8)); c.stroke(); }); c.fillStyle = '#ff5d7a'; for (const x of [0, T]) for (const y of [0, T]) glyph(c, 'dot', x, y, 15); },
  galaxy: (c) => { c.fillStyle = '#1a1548'; c.fillRect(0, 0, T, T); c.globalAlpha = 0.6; blobs(c, '#7a3fc0', [[18, 20, 18, 9, 0.6]]); blobs(c, '#2f7fd0', [[48, 46, 16, 8, 0.6]]); c.globalAlpha = 1; c.fillStyle = '#fff'; [[8, 40, 1.6], [22, 8, 2.4], [38, 26, 1.4], [54, 12, 2], [30, 54, 2.2], [58, 34, 1.2], [12, 58, 1.2], [46, 60, 1.5]].forEach(([x, y, r]) => glyph(c, r > 2 ? 'star' : 'dot', x, y, r > 2 ? r * 2 : r)); },
  flames: (c) => { for (const [q, k] of [['#ff6a2b', 1], ['#ffd04a', 0.62]] as const) { c.fillStyle = q; for (const x of [0, 32]) { c.beginPath(); c.moveTo(x, 2); c.quadraticCurveTo(x + 2, 30 * k, x + 10, 58 * k); c.quadraticCurveTo(x + 14, 34 * k, x + 18, 26 * k); c.quadraticCurveTo(x + 22, 38 * k, x + 25, 44 * k); c.quadraticCurveTo(x + 28, 20 * k, x + 32, 2); c.fill(); } } },
  confetti: (c) => ['#ff5d7a', '#ffd34f', '#4fcf9f', '#3f9bff', '#b06bff', '#ff8a4c', '#ffffff', '#ff5d7a'].forEach((q, i) => { c.save(); c.translate(((i * 23) % 58) + 4, ((i * 37) % 56) + 5); c.rotate(i * 1.1); c.fillStyle = q; c.fillRect(-6, -2.4, 12, 4.8); c.restore(); }),
  clouds: (c) => blobs(c, '#ffffffe0', [[16, 18, 13, 6, 0], [13, 13, 7, 6, 0], [21, 13, 6, 5, 0], [48, 50, 13, 6, 0], [45, 45, 7, 6, 0], [53, 46, 6, 5, 0]]),
  rainbow: (c) => ['#ff5d5d', '#ffa24a', '#ffe15c', '#5ecf7a', '#4a9bff', '#a56bff'].forEach((q, i) => { c.fillStyle = q; c.fillRect(0, (i * T) / 6, T, T / 6 + 1); }),
};
export type Print = 'plain' | (string & {});

const made = new Map<string, CanvasPattern>();
/** The print as a paint, scaled to metres. `at` and `turn` say how the cloth lies. */
export function printed(c: Ctx, print: Print, ink: string, x: number, y: number, turn: number, size = 0.17): CanvasPattern | null {
  if (!TILES[print]) return null;
  const key = `${print}${ink}`;
  let p = made.get(key);
  if (!p) {
    const t = document.createElement('canvas');
    t.width = t.height = T;
    TILES[print](t.getContext('2d')!, ink);
    made.set(key, (p = c.createPattern(t, 'repeat')!));
  }
  p.setTransform(new DOMMatrix().translate(x, y).rotate((turn * 180) / Math.PI).scale(size / T, -size / T));
  return p;
}
