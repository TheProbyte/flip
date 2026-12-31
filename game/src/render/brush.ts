import type { Vec } from '../sim/body';

export type Ctx = CanvasRenderingContext2D;
export const SUN: Vec = { x: 0.74, y: 0.67 }; // where the light comes from, as the backdrop has it
export const SHADE = '#3b2355'; // what shadows lean toward

export const lerp = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const off = (p: Vec, d: Vec, n: number): Vec => ({ x: p.x + d.x * n, y: p.y + d.y * n });
export const ease01 = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

/** The outline of a tapered capsule: a circle at each end and the straight sides that touch both. */
export function capsule(c: Ctx, a: Vec, b: Vec, ra: number, rb: number): void {
  c.beginPath();
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d <= Math.abs(ra - rb) + 1e-6) c.arc(ra > rb ? a.x : b.x, ra > rb ? a.y : b.y, Math.max(ra, rb), 0, 7);
  else {
    const t = Math.atan2(b.y - a.y, b.x - a.x), q = Math.acos((ra - rb) / d);
    c.arc(a.x, a.y, ra, t + q, t - q + Math.PI * 2);
    c.arc(b.x, b.y, rb, t - q, t + q);
    c.closePath();
  }
}
export function limb(c: Ctx, color: string, a: Vec, b: Vec, ra: number, rb: number): void {
  c.fillStyle = color;
  capsule(c, a, b, ra, rb);
  c.fill();
}

/** A closed curve through the middles of the sides of a polygon. */
export function smooth(c: Ctx, p: Vec[]): void {
  c.beginPath();
  p.forEach((q, i) => {
    const next = p[(i + 1) % p.length], m = lerp(q, next, 0.5);
    if (!i) { const s = lerp(p[p.length - 1], q, 0.5); c.moveTo(s.x, s.y); }
    c.quadraticCurveTo(q.x, q.y, m.x, m.y);
  });
  c.closePath();
}

export function dot(c: Ctx, color: string, p: Vec, r: number): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, 7);
  c.fill();
}

export function poly(c: Ctx, color: string, p: Vec[]): void {
  c.fillStyle = color;
  c.beginPath();
  for (const q of p) c.lineTo(q.x, q.y);
  c.fill();
}

/** The outline round a set of points, as if a rubber band were let go around them. */
export function hull(p: Vec[]): Vec[] {
  const s = p.slice().sort((a, b) => a.x - b.x || a.y - b.y), out: Vec[] = [];
  const turn = (a: Vec, b: Vec, d: Vec) => (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
  for (const list of [s, s.slice().reverse()]) {
    const from = out.length;
    for (const q of list) {
      while (out.length - from > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
  }
  return out;
}

/** A shape about 1 across, round 0,0. */
export function glyph(c: Ctx, kind: string, x: number, y: number, r: number, turn = 0): void {
  const pt = (a: number, d: number) => c.lineTo(x + Math.cos(a + turn) * d, y + Math.sin(a + turn) * d);
  c.beginPath();
  if (kind === 'star') for (let i = 0; i < 10; i++) pt(-Math.PI / 2 + (i * Math.PI) / 5, i % 2 ? r * 0.45 : r);
  else if (kind === 'bolt') for (const [a, b] of [[0.15, -1], [-0.55, 0.15], [-0.05, 0.1], [-0.2, 1], [0.55, -0.2], [0.05, -0.15], [0.4, -1]]) c.lineTo(x + a * r, y + b * r);
  else if (kind === 'heart') {
    const ct = Math.cos(turn), st = Math.sin(turn), to = (a: number, b: number): [number, number] => [x + (a * ct - b * st) * r, y + (a * st + b * ct) * r];
    c.moveTo(...to(0, 0.95));
    c.bezierCurveTo(...to(-1.6, -0.1), ...to(-0.8, -1.25), ...to(0, -0.45));
    c.bezierCurveTo(...to(0.8, -1.25), ...to(1.6, -0.1), ...to(0, 0.95));
  } else if (kind === 'leaf') {
    const a = { x: x + Math.cos(turn) * r, y: y + Math.sin(turn) * r }, b = { x: 2 * x - a.x, y: 2 * y - a.y }, n = { x: -Math.sin(turn) * r * 0.75, y: Math.cos(turn) * r * 0.75 };
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(x + n.x, y + n.y, b.x, b.y);
    c.quadraticCurveTo(x - n.x, y - n.y, a.x, a.y);
  } else if (kind === 'flower') for (let i = 0; i < 5; i++) { const a = turn + i * 1.2566; c.moveTo(x, y); c.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.46, 0, 7); }
  else c.arc(x, y, r, 0, 7);
  c.fill();
}
