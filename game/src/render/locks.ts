import type { Vec } from '../sim/body';
import { dot, hull, lerp, limb, off, smooth, SHADE, SUN, type Ctx } from './brush';
import type { Rope, Ropes, Vec3 } from './hair';
import { BODY, mixColor } from './palette';

const between = (a: Vec3, b: Vec3, t: number): Vec3 => ({ ...lerp(a, b, t), z: a.z + (b.z - a.z) * t });

/** One smooth shape along a strand, as wide as it is at each joint. */
function ribbon(c: Ctx, color: string, run: Vec3[], width: number[], k = 1, shift = 0): void {
  const left: Vec[] = [], right: Vec[] = [];
  run.forEach((p, i) => {
    const a = run[Math.max(0, i - 1)], b = run[Math.min(run.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const n = { x: -(b.y - a.y) / d, y: (b.x - a.x) / d }, w = width[i] * k, q = off(p, SUN, width[i] * shift);
    left.push(off(q, n, w));
    right.push(off(q, n, -w));
  });
  c.fillStyle = color;
  smooth(c, [...left, ...right.reverse()]);
  c.fill();
  dot(c, color, off(run[0], SUN, width[0] * shift), width[0] * k);
}

/** The loose hair behind the head's middle, or in front of it. */
export function drawLocks(c: Ctx, ropes: Ropes, front: boolean, flat: string): void {
  const { hair } = BODY, deep = mixColor(hair, SHADE, 0.3), lit = mixColor(hair, '#ffffff', 0.2);
  const groups: { rope: Rope; run: Vec3[] }[][] = [];
  ropes.each((rope, run) => { if (rope.joined) groups[groups.length - 1].push({ rope, run }); else groups.push([{ rope, run }]); });
  for (const g of groups) {
    if (g.length > 1) sheet(c, g, front, flat, hair, deep);
    else strand(c, g[0].rope, g[0].run, front, flat, deep, lit);
  }
}

function strand(c: Ctx, rope: Rope, run: Vec3[], front: boolean, flat: string, deep: string, lit: string): void {
  const { width: w } = rope, color = rope.cloth ? BODY.hat : BODY.hair, mid = run[run.length >> 1];
  if (rope.cloth || rope.loc) { // narrow enough to change sides link by link
    for (let i = 1; i < run.length; i++) {
      const z = run[i - 1].z + run[i].z;
      if (z > 0.004 === front) limb(c, flat || mixColor(color, SHADE, (rope.loc === 2 ? 0.16 : 0) + Math.max(0, Math.min(0.24, 0.1 - z * 0.7))), run[i - 1], run[i], w[i - 1], w[i]);
    }
    if (rope.bead && !flat) { const b = run[run.length - 2]; if (b.z > 0 === front) dot(c, BODY.hat, b, w[1] * 0.85); }
    return;
  }
  if (run[0].z * 0.6 + mid.z * 0.4 > 0 !== front) return;
  if (rope.plait) { // lobes over one another, left and right by turns
    const n = (run.length - 1) * 2;
    for (let i = 0; i < n; i++) {
      const at = i / 2, k = Math.floor(at), a = run[k], b = run[k + 1], p = between(a, b, at - k), r = w[k] + (w[k + 1] - w[k]) * (at - k);
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, along = { x: (b.x - a.x) / d, y: (b.y - a.y) / d }, side = { x: -along.y * (i % 2 ? 1 : -1), y: along.x * (i % 2 ? 1 : -1) };
      const from = off(off(p, side, r * 0.5), along, -r * 0.5), to = off(off(p, side, -r * 0.15), along, r * 0.75);
      if (!flat) limb(c, deep, from, to, r * 0.76, r * 0.56);
      limb(c, flat || BODY.hair, flat ? from : off(from, SUN, r * 0.12), flat ? to : off(to, SUN, r * 0.12), r * (flat ? 0.76 : 0.6), r * (flat ? 0.56 : 0.42));
    }
    const end = run[run.length - 1], tie = between(run[run.length - 2], end, 0.75);
    limb(c, flat || deep, tie, off(end, { x: end.x - tie.x, y: end.y - tie.y }, 1.6), 0.02, 0.028);
    dot(c, flat || BODY.hat, tie, 0.026);
    return;
  }
  ribbon(c, flat || deep, run, w);
  if (flat) return;
  ribbon(c, BODY.hair, run, w, 0.76, 0.2);
  const n = Math.min(4, run.length - 2);
  ribbon(c, lit, run.slice(1, n), w.slice(1, n).map((q) => q * 0.14), 1, 3);
  if (rope.bead) dot(c, BODY.hat, run[0], 0.034);
}

/** Many strands as one body of hair: rows across them joined up, so the outline is a clean curve down to the hem. */
function sheet(c: Ctx, g: { rope: Rope; run: Vec3[] }[], front: boolean, flat: string, hair: string, deep: string): void {
  const rows = g[0].run.length, { width, ragged } = g[0].rope, whole = ragged ? rows - 1 : rows;
  /** The parts of every row that are on this side, as runs of neighbours. Cut exactly where the hair turns the corner. */
  const parts: Vec3[][][] = [];
  let open = false;
  const seen = (k: number) => g[k].run[1].z > 0;
  for (let k = 0; k < g.length; k++) {
    const here = !front || seen(k), col = (q: number, t = 0) => Array.from({ length: rows }, (_, i) => (t ? between(g[q].run[i], g[q + 1].run[i], t) : g[q].run[i]));
    if (here && !open) { parts.push([]); if (k) parts[parts.length - 1].push(col(k - 1, cut(g[k - 1].run[1].z, g[k].run[1].z))); }
    if (here) parts[parts.length - 1].push(col(k));
    if (!here && open) parts[parts.length - 1].push(col(k - 1, cut(g[k - 1].run[1].z, g[k].run[1].z)));
    open = here;
  }
  for (const cols of parts) {
    const body = (color: string, thick: number, shift: number) => {
      c.fillStyle = c.strokeStyle = color;
      for (let i = 1; i < whole; i++) {
        const w = (width[i - 1] + width[i]) / 2, edge = hull(cols.flatMap((q) => [off(q[i - 1], SUN, w * shift), off(q[i], SUN, w * shift)]));
        c.lineWidth = w * 2 * thick;
        c.beginPath();
        for (const p of edge) c.lineTo(p.x, p.y);
        c.closePath();
        c.fill();
        c.stroke();
      }
      if (ragged) for (const q of cols) limb(c, color, q[rows - 2], q[rows - 1], width[rows - 2] * thick, width[rows - 1]);
    };
    body(flat || deep, 1, 0);
    if (flat || !front) continue;
    body(hair, 0.76, 0.2);
    if (cols.length < 3) continue;
    // Partings running down to the ends, every other one longer.
    c.strokeStyle = mixColor(hair, SHADE, 0.24);
    c.lineWidth = 0.008;
    c.beginPath();
    for (let k = 1; k < cols.length - 1; k++) {
      const q = cols[k], from = Math.max(1, whole - (k % 2 ? 3 : 4));
      if (from >= whole - 1) continue;
      const a = between(q[from], q[from + 1], 0.5);
      c.moveTo(a.x, a.y);
      for (let i = from + 1; i < whole; i++) c.lineTo(q[i].x, q[i].y);
    }
    c.stroke();
  }
}
/** How far along from `a` to `b` the hair passes from one side to the other. */
const cut = (a: number, b: number) => Math.max(0, Math.min(1, a / (a - b || 1e-6)));
