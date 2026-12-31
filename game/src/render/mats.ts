import type { Ctx } from './brush';

/** A patch of colour on the trampoline: corners as [u, v], -1..1 from end to end and from near to far. */
export interface Patch { color: string; at: [number, number][] }
const PI = Math.PI;
const oval = (color: string, u: number, v: number, r: number, turn = 0, n = 14, squash = 1): Patch => ({ color, at: Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI + turn; return [u + Math.cos(a) * r, v + Math.sin(a) * r * 2.9 * squash]; }) });
const wedge = (color: string, a: number, b: number, r: number, from = 0): Patch => ({ color, at: [...Array.from({ length: 7 }, (_, i): [number, number] => { const t = a + ((b - a) * i) / 6; return [Math.cos(t) * r, Math.sin(t) * Math.min(0.94, r * 1.2)]; }), ...(from ? Array.from({ length: 7 }, (_, i): [number, number] => { const t = b + ((a - b) * i) / 6; return [Math.cos(t) * from, Math.sin(t) * from * 1.2]; }) : [[0, 0] as [number, number]])] });
const shape = (color: string, u: number, v: number, s: number, pts: [number, number][]): Patch => ({ color, at: pts.map(([x, y]) => [u + x * s, v + y * s * 2.9]) });
const STAR: [number, number][] = Array.from({ length: 10 }, (_, i) => { const a = PI / 2 + (i * PI) / 5, r = i % 2 ? 0.45 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; });
const HEART: [number, number][] = Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * 2 * PI; return [Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]; });
const box = (color: string, u: number, v: number, U: number, V: number): Patch => { const n = Math.max(1, Math.ceil((U - u) * 5)); return { color, at: [...Array.from({ length: n + 1 }, (_, i): [number, number] => [u + ((U - u) * i) / n, V]), ...Array.from({ length: n + 1 }, (_, i): [number, number] => [U - ((U - u) * i) / n, v])] }; };
const many = <T>(n: number, f: (i: number) => T | T[]): T[] => Array.from({ length: n }, (_, i) => f(i)).flat() as T[];
const spread = (i: number): [number, number] => [((i * 0.618) % 1) * 1.8 - 0.9, ((i * 0.381 + 0.2) % 1) * 1.6 - 0.8];

const ART: Record<string, () => Patch[]> = {
  candy: () => many(7, (i) => ({ color: '#ffffff', at: [[-1.1 + i * 0.32, -0.96], [-0.94 + i * 0.32, -0.96], [-0.8 + i * 0.32, 0.96], [-0.96 + i * 0.32, 0.96]] })).map((q) => ({ ...q, at: q.at.map(([u, v]): [number, number] => [Math.max(-0.97, Math.min(0.97, u)), v]) })),
  melon: () => [oval('#fff0d8', 0, 0, 0.93, 0, 24, 0.35), oval('#ff5f6e', 0, 0, 0.88, 0, 24, 0.335), ...many(11, (i) => { const a = i * 0.571 * 2, r = i % 2 ? 0.62 : 0.3; return oval('#2a1a20', Math.cos(a) * r, Math.sin(a) * r * 1.02, 0.026, 0, 7); })],
  donut: () => [oval('#ff8fbc', 0, 0, 0.82, 0, 24, 0.38), ...many(18, (i) => { const a = i * 2.4, r = 0.42 + 0.28 * ((i * 0.37) % 1), u = Math.cos(a) * r, v = Math.sin(a) * r * 1.1, t = i * 1.3, x = Math.cos(t) * 0.035, y = Math.sin(t) * 0.1; return { color: ['#ffffff', '#ffe15c', '#5fd0c0', '#a06bff'][i % 4], at: [[u - x, v - y], [u - x + 0.018, v - y + 0.03], [u + x + 0.018, v + y + 0.03], [u + x, v + y]] as [number, number][] }; }), oval('#e8b070', 0, 0, 0.26, 0, 16, 0.42), oval('#3a2a40', 0, 0, 0.17, 0, 14, 0.42)],
  checker: () => many(32, (i) => { const x = i % 8, y = i >> 3; return (x + y) % 2 ? [] : box('#ffffff', -0.96 + x * 0.24, -0.92 + y * 0.46, -0.72 + x * 0.24, -0.46 + y * 0.46); }),
  galaxy: () => [oval('#4a2a9c', -0.3, 0.1, 0.5, 0, 18, 0.4), oval('#2a5ac0', 0.45, -0.15, 0.4, 0, 18, 0.4), oval('#9c4ad0', -0.15, 0.05, 0.26, 0, 14, 0.4), ...many(16, (i) => { const [u, v] = spread(i); return i % 3 ? oval('#ffffff', u, v, 0.012, 0, 6) : shape('#ffe9a0', u, v, 0.045, STAR); })],
  lava: () => { // cracks from end to end, hotter in the middle
    const run = (y: number, k: number): [number, number][] => Array.from({ length: 13 }, (_, i) => [-0.96 + i * 0.16, y + 0.24 * Math.sin(i * 2.3 + k) + 0.12 * Math.sin(i * 4.1 + k * 2)]);
    const strip = (color: string, r: [number, number][], w: number): Patch => ({ color, at: [...r.map(([u, v], i): [number, number] => [u, v + w * (0.6 + 0.4 * Math.sin(i * 1.7))]), ...r.slice().reverse().map(([u, v], i): [number, number] => [u, v - w * (0.6 + 0.4 * Math.sin(i * 1.3))])] });
    const lines = [run(0.46, 0), run(-0.44, 2)];
    return [...lines.map((r) => strip('#ff5a1f', r, 0.12)), ...lines.map((r) => strip('#ffd04a', r, 0.05))];
  },
  retro: () => [['#e2493d', 0.5, 0.26], ['#ff9a3f', 0.24, 0], ['#ffd873', -0.02, -0.26], ['#3fa8a0', -0.28, -0.52]].map(([q, a, b]) => box(q as string, -0.97, b as number, 0.97, a as number)),
  ice: () => many(6, (i) => { const u = -0.8 + i * 0.32; return { color: i % 2 ? '#ffffff' : '#bfeaff', at: [[u, -0.9], [u + 0.1, -0.9], [u + 0.3, 0.9], [u + 0.24, 0.9]] as [number, number][] }; }),
  bee: () => many(5, (i) => box('#23202b', -0.86 + i * 0.4, -0.94, -0.68 + i * 0.4, 0.94)),
  pizza: () => [oval('#d8913f', 0, 0, 0.93, 0, 24, 0.35), oval('#ffd466', 0, 0, 0.85, 0, 24, 0.335), ...many(9, (i) => { const a = i * 2.3, r = i ? 0.3 + 0.32 * ((i * 0.41) % 1) : 0; return oval('#d8402f', Math.cos(a) * r, Math.sin(a) * r * 1.1, 0.085, 0, 10, 0.9); }), ...many(8, (i) => { const a = i * 1.7 + 0.8, r = 0.5; return oval('#3f8f4a', Math.cos(a) * r, Math.sin(a) * r * 1.2, 0.034, i, 6, 0.7); })],
  rainbow: () => ['#ff5d5d', '#ffa24a', '#ffe15c', '#5ecf7a', '#4a9bff', '#a56bff'].map((q, i) => box(q, -0.97, -0.97 + i * 0.323, 0.97, -0.97 + (i + 1) * 0.323)),
  tiki: () => many(7, (i) => { const u = -0.84 + i * 0.28; return [{ color: i % 2 ? '#ff9a3f' : '#2fb0a0', at: [[u - 0.13, -0.9], [u + 0.13, -0.9], [u, 0]] as [number, number][] }, { color: i % 2 ? '#2fb0a0' : '#ff9a3f', at: [[u - 0.13, 0.9], [u + 0.13, 0.9], [u, 0]] as [number, number][] }]; }),
  neon: () => many(4, (i) => { const k = 0.94 - i * 0.22, w = 0.035, q = i % 2 ? '#3ff0ff' : '#ff3fc8'; return [box(q, -k, k - w * 2, k, k), box(q, -k, -k, k, -k + w * 2), box(q, -k, -k, -k + w, k), box(q, k - w, -k, k, k)]; }),
  hearts: () => many(10, (i) => { const [u, v] = [-0.82 + (i % 5) * 0.41, i < 5 ? 0.45 : -0.45]; return shape(i % 2 ? '#ff5d8a' : '#ffffff', u + (i < 5 ? 0 : 0.0), v, 0.1, HEART); }),
  stars: () => many(12, (i) => { const u = -0.84 + (i % 6) * 0.336, v = i < 6 ? 0.45 : -0.45; return shape(i % 2 ? '#ffe15c' : '#ffffff', u, v, 0.105, STAR); }),
  lily: () => [oval('#5fbf5a', 0, 0, 0.92, 0.12, 26, 0.35), wedge('#1f6f8a', -0.12, 0.2, 0.95), ...many(6, (i) => { const a = 0.6 + i * 0.9; return { color: '#8fe07a', at: [[Math.cos(a) * 0.12, Math.sin(a) * 0.14], [Math.cos(a - 0.03) * 0.76, Math.sin(a - 0.03) * 0.8], [Math.cos(a + 0.03) * 0.76, Math.sin(a + 0.03) * 0.8]] as [number, number][] }; }), ...many(5, (i) => { const a = i * 1.257; return oval('#ffb0d0', -0.55 + Math.cos(a) * 0.06, 0.25 + Math.sin(a) * 0.17, 0.05, a, 8); }), oval('#ffe15c', -0.55, 0.25, 0.035, 0, 8)],
  cow: () => many(8, (i) => { const [u, v] = spread(i * 2 + 1); return oval('#23222b', u * 0.95, v * 0.85, 0.1 + 0.06 * ((i * 0.7) % 1), i, 9, 0.75); }),
  target: () => [['#ffffff', 0.92], ['#e0303f', 0.72], ['#ffffff', 0.52], ['#e0303f', 0.32]].map(([q, r]) => oval(q as string, 0, 0, r as number, 0, 24, 0.35)),
  gold: () => many(5, (i) => { const u = -0.72 + i * 0.36; return shape('#fff3b8', u, 0, 0.12, [[0, 1], [0.6, 0], [0, -1], [-0.6, 0]]); }),
  smile: () => [oval('#ffd53d', 0, 0, 0.9, 0, 26, 0.35), oval('#3a2408', -0.28, 0.3, 0.06, 0, 10, 1.3), oval('#3a2408', 0.28, 0.3, 0.06, 0, 10, 1.3), { color: '#3a2408', at: [...Array.from({ length: 9 }, (_, i): [number, number] => { const a = PI * (1.12 + (i / 8) * 0.76); return [Math.cos(a) * 0.56, Math.sin(a) * 0.72]; }), ...Array.from({ length: 9 }, (_, i): [number, number] => { const a = PI * (1.88 - (i / 8) * 0.76); return [Math.cos(a) * 0.48, Math.sin(a) * 0.52]; })] }],
};
const made = new Map<string, Patch[]>();
export function matArt(kind: string): Patch[] | undefined {
  if (!ART[kind]) return undefined;
  if (!made.has(kind)) made.set(kind, ART[kind]());
  return made.get(kind);
}

/** Decoration along a padded edge: from x to X, `y` its middle and `h` its height. */
export function padArt(c: Ctx, kind: string, colors: string[], x: number, X: number, y: number, h: number, step = 0.3): void {
  const lo = y - h / 2, hi = y + h / 2, n = Math.round((X - x) / step), w = (X - x) / n;
  for (let i = 0; i < n; i++) {
    const at = x + i * w, q = colors[i % colors.length];
    c.fillStyle = q;
    c.beginPath();
    if (kind === 'stripes') { c.moveTo(at, lo); c.lineTo(at + w * 0.5, lo); c.lineTo(Math.min(X, at + w * 0.8), hi); c.lineTo(at + w * 0.3, hi); }
    else if (kind === 'blocks') c.rect(at, lo, w + 0.004, h);
    else if (kind === 'checks') { c.rect(at, y, w / 2, h / 2); c.rect(at + w / 2, lo, w / 2, h / 2); }
    else if (kind === 'dots') c.arc(at + w / 2, y, h * 0.24, 0, 7);
    else if (kind === 'sprinkles') { const a = i * 1.9, dx = Math.cos(a) * h * 0.26, dy = Math.sin(a) * h * 0.26; c.moveTo(at + w / 2 - dx, y - dy); c.lineTo(at + w / 2 - dx + 0.02, y - dy + 0.014); c.lineTo(at + w / 2 + dx + 0.02, y + dy + 0.014); c.lineTo(at + w / 2 + dx, y + dy); }
    else if (kind === 'drips') { c.moveTo(at, hi); c.lineTo(at + w, hi); c.quadraticCurveTo(at + w, lo + h * (0.2 + 0.35 * ((i * 0.37) % 1)), at + w / 2, lo + h * (0.2 + 0.35 * ((i * 0.37) % 1))); c.quadraticCurveTo(at, lo + h * 0.5, at, hi); }
    c.fill();
  }
}

/** What a tumble track is laid with, painted on a length `W` long that repeats. `lo` and `hi` are its near and far edges. */
export function laneArt(c: Ctx, kind: string, colors: string[], W: number, lo: number, hi: number): void {
  const H = hi - lo, [a, b = a, d = b] = colors;
  const rect = (q: string, x: number, y: number, w: number, h: number, alpha = 1) => { c.globalAlpha = alpha; c.fillStyle = q; c.fillRect(x, y, w, h); c.globalAlpha = 1; };
  switch (kind) {
    case 'panels': for (let i = 0; i < 4; i++) { if (i % 2) rect(a, (i * W) / 4, lo, W / 4, H, 0.13); rect(a, (i * W) / 4 - 0.006, lo, 0.012, H, 0.4); } break;
    case 'checker': for (let i = 0; i < 16; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2) rect(a, (i * W) / 16, lo + (k * H) / 3, W / 16, H / 3); break;
    case 'rainbow': colors.forEach((q, i) => rect(q, 0, lo + (i * H) / colors.length, W, H / colors.length + 0.004)); break;
    case 'keys': for (let i = 0; i < 16; i++) { rect('#ffffff', (i * W) / 16, lo, W / 16 - 0.014, H); if (![2, 6, 9, 13].includes(i)) rect('#1d1c26', ((i + 0.7) * W) / 16, lo + H * 0.4, (W / 16) * 0.58, H * 0.6); } break;
    case 'planks': for (let i = 0; i < 24; i++) { rect([a, b, d][(i * 5) % 3], (i * W) / 24, lo, W / 24, H); rect('#3a2010', (i * W) / 24, lo, 0.014, H, 0.55); rect('#3a2010', (i * W) / 24 + 0.08, lo + 0.05, 0.016, 0.014, 0.6); rect('#3a2010', (i * W) / 24 + 0.08, hi - 0.06, 0.016, 0.01, 0.6); } break;
    case 'lanes': for (let k = 1; k < 4; k++) rect('#ffffff', 0, lo + (k * H) / 4 - 0.008, W, 0.012 + 0.005 * (3 - k), 0.85); for (let i = 0; i < 4; i++) rect('#ffffff', (i * W) / 4, lo, 0.016, H * 0.24, 0.8); break;
    case 'road': for (let i = 0; i < 8; i++) if (i % 2) rect('#ffe15c', (i * W) / 8, lo + H * 0.44, W / 8, 0.04); rect('#ffffff', 0, lo + 0.03, W, 0.018); rect('#ffffff', 0, hi - 0.035, W, 0.012); break;
    case 'pitch': for (let i = 0; i < 8; i += 2) rect(a, (i * W) / 8, lo, W / 8, H); rect('#ffffff', 0, lo + 0.03, W, 0.02, 0.9); rect('#ffffff', 0, hi - 0.04, W, 0.014, 0.9); for (let i = 0; i < 4; i++) rect('#ffffff', (i * W) / 4 - 0.01, lo, 0.02, H, 0.9); break;
    case 'swirl': for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? a : b; const x = (i * W) / 8; for (const k of [-W, 0, W]) { c.beginPath(); c.moveTo(x + k, lo); c.lineTo(x + k + W / 8, lo); c.lineTo(x + k + W / 8 + 0.3, hi); c.lineTo(x + k + 0.3, hi); c.fill(); } } break;
    case 'grid': c.strokeStyle = a; for (const [w, al] of [[0.05, 0.3], [0.014, 1]]) { c.lineWidth = w; c.globalAlpha = al; c.beginPath(); for (let i = 0; i <= 16; i++) { c.moveTo((i * W) / 16, lo); c.lineTo((i * W) / 16, hi); } for (const k of [0.02, 0.38, 0.7, 0.96]) { c.moveTo(0, lo + k * H); c.lineTo(W, lo + k * H); } c.stroke(); } c.globalAlpha = 1; break;
    case 'cracks': case 'ice': {
      let s = 9; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647);
      const runs = Array.from({ length: 9 }, () => { let x = r() * W, y = lo + r() * H; return Array.from({ length: 6 }, (): [number, number] => { const p: [number, number] = [x, y]; x += 0.1 + r() * 0.2; y = Math.max(lo + 0.03, Math.min(hi - 0.03, y + (r() - 0.5) * 0.24)); return p; }); });
      for (const [q, w] of (kind === 'cracks' ? [[a, 0.06], [b, 0.024]] : [[a, 0.02]]) as [string, number][]) { c.strokeStyle = q; c.lineWidth = w; c.lineJoin = 'round'; c.beginPath(); for (const line of runs) for (const k of [-W, 0]) line.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x + k, y)); c.stroke(); }
      if (kind === 'ice') for (let i = 0; i < 6; i++) { const x = (i * W) / 6; c.globalAlpha = 0.3; c.fillStyle = '#ffffff'; for (const k of [-W, 0]) { c.beginPath(); c.moveTo(x + k, lo); c.lineTo(x + k + 0.2, lo); c.lineTo(x + k + 0.6, hi); c.lineTo(x + k + 0.46, hi); c.fill(); } } c.globalAlpha = 1;
      break;
    }
    case 'spots': case 'hearts': case 'stars': case 'gum': for (let i = 0; i < 20; i++) { const x = ((i + 0.5) * W) / 20, y = lo + H * (i % 2 ? 0.68 : 0.3); c.fillStyle = colors[i % colors.length]; c.beginPath(); if (kind === 'spots' || kind === 'gum') c.ellipse(x, y, kind === 'gum' ? 0.07 : 0.11, kind === 'gum' ? 0.06 : 0.09, 0, 0, 7); else for (const [px, py] of kind === 'hearts' ? HEART : STAR) c.lineTo(x + px * 0.11, y + py * 0.095); c.fill(); } break;
    case 'clouds': for (let i = 0; i < 10; i++) { const x = ((i + 0.5) * W) / 10, y = lo + H * (i % 2 ? 0.62 : 0.24); c.fillStyle = a; for (const [dx, r] of [[-0.12, 0.07], [0, 0.1], [0.12, 0.07]]) { c.beginPath(); c.ellipse(x + dx, y + r * 0.5, r * 1.3, r, 0, 0, 7); c.fill(); } } break;
  }
}
