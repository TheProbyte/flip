import { writeFileSync } from 'node:fs';
import { mixPose, placeJoints, pose, shapeOf, type Pose } from '../src/sim/body';

// Finds how the body turns through the tricks that go round off axis. Each starts leaning off one leg with some spin, turns
// freely while its shape changes, and has to come round upright. The shapes are drawn from watching people do them, and the
// solver moves them, the lean and the spin as little as it can. `npm run tricks` writes src/sim/offaxis.ts.
type V = number[]; type Q = number[]; // w x y z
const dot = (a: V, b: V) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross = (a: V, b: V) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const mul = (a: Q, b: Q): Q => [a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3], a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2], a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1], a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
const norm = (q: Q): Q => { const l = Math.hypot(...q); return q.map((v) => v / l); };
const rot = (q: Q, v: V): V => { const u = q.slice(1), t = cross(u, v).map((x) => 2 * x), c = cross(u, t); return [0,1,2].map((i) => v[i] + q[0] * t[i] + c[i]); };
const conj = (q: Q): Q => [q[0], -q[1], -q[2], -q[3]];
const exp = (w: V): Q => { const a = Math.hypot(...w); if (a < 1e-9) return [1, w[0]/2, w[1]/2, w[2]/2]; const s = Math.sin(a/2)/a; return [Math.cos(a/2), w[0]*s, w[1]*s, w[2]*s]; };
const ry = (a: number): Q => [Math.cos(a/2), 0, Math.sin(a/2), 0];
const inv3 = (m: V[], b: V): V => { const [r0, r1, r2] = m, d = dot(r0, cross(r1, r2)); return [dot(b, cross(r1, r2)) / d, dot(b, cross(r2, r0)) / d, dot(b, cross(r0, r1)) / d]; }; // symmetric m
const MASS: [string, string, number][] = [['pelvis', 'neck', 33], ['head', 'head', 5.5], ...(['L', 'R'] as const).flatMap((s) => [['pelvis', 'knee'+s, 7.5], ['knee'+s, 'ankle'+s, 3.5], ['ankle'+s, 'toe'+s, 1], ['neck', 'elbow'+s, 2], ['elbow'+s, 'hand'+s, 1.6]] as [string, string, number][])];
type Frames = [at: number, p: Pose][];
function along(f: Frames, at: number): Pose {
  if (at <= f[0][0]) return { ...f[0][1] };
  for (let i = 1; i < f.length; i++) if (at < f[i][0]) { const t = (at - f[i-1][0]) / (f[i][0] - f[i-1][0]); return mixPose(f[i-1][1], f[i][1], t*t*(3-2*t)); }
  return { ...f[f.length-1][1] };
}
const N = 48;
const SUB = 3;
/** Points standing for each segment, about the true centre of mass, in the body's own frame. */
function points(p: Pose): V[] {
  const j = placeJoints(shapeOf(p), 0, 0, 0, 0) as any, out: V[] = [];
  let m = 0; const c = [0,0,0];
  for (const [a, b, w] of MASS) for (const k of [0.21, 0.79]) { const q = ['x','y','z'].map((e) => j[a][e]*(1-k) + j[b][e]*k); out.push([...q, w/2]); m += w/2; for (let i=0;i<3;i++) c[i] += q[i]*w/2; }
  return out.map((q) => [q[0]-c[0]/m, q[1]-c[1]/m, q[2]-c[2]/m, q[3]]);
}
/** Turns freely from q0 with angular momentum L, while the body changes shape. */
function fly(f: Frames, q0: Q, L: V, D: V = [0,0,0]): Q[] {
  const n = N * SUB, dt = 1 / n, P = Array.from({ length: n + 1 }, (_, i) => points(along(f, i * dt)));
  let q = norm(q0); const out = [q];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[i+1], h = [0,0,0], I = [[0.6,0,0],[0,0.35,0],[0,0,0.6]]; // flesh round the bones
    for (let k = 0; k < a.length; k++) {
      const m = a[k][3], r = [0,1,2].map((e) => (a[k][e]+b[k][e])/2), v = [0,1,2].map((e) => (b[k][e]-a[k][e])/dt), c = cross(r, v), r2 = dot(r, r);
      for (let e = 0; e < 3; e++) { h[e] += m*c[e]; for (let g = 0; g < 3; g++) I[e][g] += m*((e===g ? r2 : 0) - r[e]*r[g]); }
    }
    const step = (at: Q) => { const l = rot(conj(at), L.map((x, e) => x + D[e] * (i / n - 0.5))); return inv3(I, l.map((x, e) => x - h[e])); };
    const w0 = step(q), half = norm(mul(q, exp(w0.map((x) => x*dt/2)))), w = step(half);
    q = norm(mul(q, exp(w.map((x) => x*dt))));
    if ((i+1) % SUB === 0) out.push(q);
  }
  return out;
}
interface Want { at: number; of: 'up' | 'fwd'; to: V; w: number }
interface Trick { name: string; frames: Frames; start: Q; startW: number; L: V; wants: Want[]; end: Q; free: (keyof Pose)[]; roll: number; drift?: number; half: number; when: [number, number] }
const unit = (v: V) => { const l = Math.hypot(...v); return v.map((x) => x/l); };
function solve(t: Trick, iters = 26) {
  const nk = t.frames.length, np = 9 + nk * t.free.length;
  const build = (x: V): [Frames, Q, V, V] => [t.frames.map(([at, p], i) => { const o = { ...p }; t.free.forEach((k, m) => { o[k] += x[9 + i*t.free.length + m]; }); o.knee = Math.max(0.02, o.knee); o.wide = Math.max(0, Math.min(1, o.wide)); o.elbow = Math.max(0.03, o.elbow); return [at, o]; }), mul(t.start, exp(x.slice(0,3))), t.L.map((l, i) => l + 60*x[3+i]), [60*x[6], 60*x[7], 60*x[8]]];
  const cost = (x: V): V => {
    const [f, q0, L, D] = build(x), Q = fly(f, q0, L, D), r: V = [];
    for (let i = 0; i < 3; i++) r.push(x[i] * t.startW);
    const e = mul(conj(t.end), Q[N]); if (e[0] < 0) for (let i=0;i<4;i++) e[i]*=-1; r.push(e[1]*24, e[2]*14, e[3]*24);
    r.push((rolls(Q).pop()! - t.roll) * 1.2);
    for (const w of t.wants) { const v = rot(Q[Math.round(w.at*N)], w.of === 'up' ? [0,1,0] : [1,0,0]), u = unit(w.to); for (let i=0;i<3;i++) r.push((v[i]-u[i])*w.w); }
    for (let i = 6; i < 9; i++) r.push(x[i]*(t.drift ?? 4));
    for (let i = 9; i < np; i++) r.push(x[i]*1.5);
    return r;
  };
  let x = new Array(np).fill(0), r = cost(x), c = r.reduce((s, v) => s+v*v, 0), lam = 0.1;
  for (let it = 0; it < iters; it++) {
    const J = x.map((_, k) => { const y = x.slice(), d = 1e-4; y[k] += d; return cost(y).map((v, i) => (v - r[i]) / d); });
    let ok = false;
    for (let tr = 0; tr < 8 && !ok; tr++) {
      const A = J.map((a, i) => J.map((b, k) => { let s = 0; for (let m = 0; m < a.length; m++) s += a[m]*b[m]; return s + (i===k ? lam*(1+s) : 0); })), g = J.map((a) => -a.reduce((s, v, m) => s + v*r[m], 0));
      for (let i = 0; i < np; i++) { let p = i; for (let k=i+1;k<np;k++) if (Math.abs(A[k][i])>Math.abs(A[p][i])) p=k; [A[i],A[p]]=[A[p],A[i]]; [g[i],g[p]]=[g[p],g[i]]; for (let k=i+1;k<np;k++){ const m=A[k][i]/A[i][i]; if(m){ for(let l=i;l<np;l++) A[k][l]-=m*A[i][l]; g[k]-=m*g[i]; } } }
      const d = new Array(np).fill(0); for (let i=np-1;i>=0;i--) { let s=g[i]; for(let k=i+1;k<np;k++) s-=A[i][k]*d[k]; d[i]=s/A[i][i]; }
      const y = x.map((v, i) => v + Math.max(-0.35, Math.min(0.35, d[i]))), ry2 = cost(y), cy = ry2.reduce((s, v) => s+v*v, 0);
      if (cy < c) { ok = true; const done = c - cy < 1e-5*c; [x, r, c] = [y, ry2, cy]; lam *= 0.4; if (done) it = iters; } else lam *= 4;
    }
    if (!ok) break;
  }
  const [f, q0, L, D] = build(x);
  return { frames: f, Q: fly(f, q0, L, D), D, L, c, x };
}
/** How far it has rolled about its own spine by each eighth, leaving out what comes of the spine swinging round. */
function rolls(Q: number[][]): number[] { let a = 0; const out = [0]; for (let i = 1; i < Q.length; i++) { const p = Q[i-1], d = mul([p[0], -p[1], -p[2], -p[3]], Q[i]); a += 2*Math.atan2(d[2]*Math.sign(d[0]||1), Math.abs(d[0])); if (i % 6 === 0) out.push(a); } return out; }

const D = Math.PI/180;
/** Upright facing `face` (degrees left of the way we set off), then leaned `tip` toward `to` (0 = ahead, 90 = left, 180 = back). */
const lean = (tip: number, to: number, face = 0) => { const a = to*D, u = [ -Math.sin(a), 0, -Math.cos(a) ]; const s = Math.sin(tip*D/2); return mul([Math.cos(tip*D/2), u[0]*s, 0, u[2]*s], ry(face*D)); };
const dir = (tip: number, to: number) => [Math.sin(tip*D)*Math.cos(to*D), Math.cos(tip*D), -Math.sin(tip*D)*Math.sin(to*D)];
const TRICKS: Trick[] = [
  { name: 'cork', roll: 470*D, half: 2, when: [0.1, 0.9], free: ['hip','split','spine','shoulder','wide','swing'], startW: 5, start: lean(24, 172, 22), L: [-5, 25, 55], end: ry(2*Math.PI),
    wants: [{ at: 0.25, of: 'up', to: dir(86, 192), w: 3 }, { at: 0.5, of: 'up', to: dir(118, 245), w: 4 }, { at: 0.77, of: 'up', to: dir(85, 335), w: 3 }],
    frames: [
      [0, pose({ hip: 0.42, knee: 0.08, shoulder: 2.0, elbow: 0.25, spine: -0.08, split: 1.15, look: -0.15, point: 1, swing: 0.3, kick: 0.04, wide: 0.5 })],
      [0.15, pose({ hip: 0.62, knee: 0.45, shoulder: 1.7, elbow: 0.7, spine: -0.1, split: 1.1, look: -0.3, point: 1, swing: 0.3, kick: 0.42, wide: 0.55 })],
      [0.32, pose({ hip: 0.75, knee: 0.95, shoulder: 1.05, elbow: 1.8, spine: -0.02, split: 0.1, look: -0.2, point: 1, swing: 0.15, kick: 0.9, wide: 0.15 })],
      [0.52, pose({ hip: 0.62, knee: 0.95, shoulder: 0.95, elbow: 2.1, spine: 0.02, split: -0.5, look: -0.1, point: 1, swing: 0.05, kick: 0.8 })],
      [0.7, pose({ hip: 0.35, knee: 0.55, shoulder: 1.0, elbow: 1.1, spine: 0, split: -0.85, look: -0.2, point: 1, swing: 0.3, wide: 0.7, kick: 0.05 })],
      [0.86, pose({ hip: 0.2, knee: 0.45, shoulder: 0.9, elbow: 0.35, spine: 0.35, split: -0.9, look: -0.25, point: 0.9, swing: 0.4, wide: 0.9, kick: -0.3 })],
      [1, pose({ hip: -0.18, knee: 0.42, shoulder: 0.8, elbow: 0.3, spine: 0.62, split: -0.62, look: -0.3, point: 0.4, swing: 0.4, wide: 0.9, kick: -0.18 })],
    ] },
  { name: 'btwist', roll: 360*D, half: 3, when: [0.1, 0.94], free: ['elbow','hip','split','spine','shoulder','wide','swing'], startW: 5, start: lean(42, 28, 30), L: [5, 42, -20], end: ry(3*Math.PI),
    wants: [{ at: 0.2, of: 'up', to: dir(88, 50), w: 4 }, { at: 0.5, of: 'up', to: dir(100, 110), w: 5 }, { at: 0.75, of: 'up', to: dir(82, 165), w: 3 }],
    frames: [
      [0, pose({ hip: 0.2, knee: 0.1, shoulder: 1.5, elbow: 0.15, spine: 0.55, split: 0.95, look: -0.25, point: 0.9, swing: 0.4, wide: 1 })],
      [0.14, pose({ hip: 0, knee: 0.1, shoulder: 1.5, elbow: 0.25, spine: 0.2, split: 0.95, look: -0.35, point: 1, swing: 0.1, wide: 1 })],
      [0.3, pose({ hip: 0.02, knee: 0.08, shoulder: 1.1, elbow: 1.5, spine: 0.04, split: 0.4, look: -0.15, point: 1, wide: 0.4 })],
      [0.42, pose({ hip: 0.08, knee: 0.3, shoulder: 0.95, elbow: 1.7, spine: 0.06, split: 0.08, look: 0, point: 1 })],
      [0.6, pose({ hip: 0.08, knee: 0.3, shoulder: 0.95, elbow: 1.7, spine: 0.06, split: -0.05, look: 0, point: 1 })],
      [0.76, pose({ hip: 0.28, knee: 0.15, shoulder: 1.4, elbow: 0.4, spine: 0.0, split: -0.7, look: -0.2, point: 1, wide: 0.9, kick: -0.1 })],
      [1, pose({ hip: -0.16, knee: 0.38, shoulder: 1.2, elbow: 0.2, spine: 0.5, split: -0.62, look: 0, point: 0.4, wide: 0.95, kick: -0.26 })],
    ] },
  { name: 'bkick', roll: 0, half: 1, drift: 0.6, when: [0.3, 1], free: ['hip','split','spine','shoulder','wide','swing'], startW: 5, start: lean(46, 25, 25), L: [5, 40, -20], end: ry(Math.PI),
    wants: [{ at: 0.2, of: 'up', to: dir(85, 45), w: 4 }, { at: 0.5, of: 'up', to: dir(98, 95), w: 5 }, { at: 0.25, of: 'fwd', to: [0,-1,0], w: 3 }, { at: 0.5, of: 'fwd', to: [0,-1,0], w: 4 }, { at: 0.72, of: 'fwd', to: [0,-1,0], w: 4 }, { at: 0.75, of: 'up', to: dir(80, 150), w: 4 }],
    frames: [
      [0, pose({ hip: 0.2, knee: 0.1, shoulder: 1.5, elbow: 0.1, spine: 0.5, split: 0.95, look: -0.25, point: 0.9, swing: 0.3, wide: 1 })],
      [0.16, pose({ hip: 0, knee: 0.08, shoulder: 1.5, elbow: 0.08, spine: 0.05, split: 0.95, look: -0.45, point: 1, wide: 1 })],
      [0.36, pose({ hip: -0.1, knee: 0.05, shoulder: 1.55, elbow: 0.08, spine: -0.2, split: 0.45, look: -0.5, point: 1, wide: 1, apart: 0.45 })],
      [0.58, pose({ hip: -0.05, knee: 0.05, shoulder: 1.55, elbow: 0.08, spine: -0.2, split: -0.3, look: -0.5, point: 1, wide: 1, apart: 0.5 })],
      [0.8, pose({ hip: 0.25, knee: 0.1, shoulder: 1.5, elbow: 0.12, spine: -0.05, split: -0.8, look: -0.3, point: 1, wide: 1, apart: 0.15 })],
      [1, pose({ hip: -0.14, knee: 0.36, shoulder: 1.2, elbow: 0.2, spine: 0.55, split: -0.62, look: 0, point: 0.4, wide: 0.95, kick: -0.26 })],
    ] },
  { name: 'raiz', roll: 170*D, half: 2, when: [0.1, 0.95], free: ['hip','split','spine','shoulder','wide','swing'], startW: 5, start: lean(40, 190, 30), L: [0, 40, 25], end: ry(2*Math.PI),
    wants: [{ at: 0.25, of: 'up', to: dir(84, 215), w: 4 }, { at: 0.5, of: 'up', to: dir(100, 265), w: 5 }, { at: 0.28, of: 'fwd', to: [0,1,0], w: 3 }, { at: 0.5, of: 'fwd', to: [0,1,0], w: 4 }, { at: 0.76, of: 'up', to: dir(84, 325), w: 4 }],
    frames: [
      [0, pose({ hip: 0.4, knee: 0.25, shoulder: 1.4, elbow: 0.2, spine: -0.1, split: 1.05, look: -0.2, point: 0.9, swing: 0.3, kick: -0.1, wide: 0.9 })],
      [0.2, pose({ hip: 0.6, knee: 0.15, shoulder: 1.5, elbow: 0.15, spine: -0.15, split: 1.05, look: -0.3, point: 1, swing: 0.3, wide: 1, kick: 0.1 })],
      [0.42, pose({ hip: 0.5, knee: 0.1, shoulder: 1.55, elbow: 0.15, spine: -0.15, split: 0.35, look: -0.3, point: 1, wide: 1, apart: 0.6 })],
      [0.64, pose({ hip: 0.4, knee: 0.15, shoulder: 1.5, elbow: 0.15, spine: -0.08, split: -0.3, look: -0.2, point: 1, wide: 1, apart: 0.45 })],
      [0.84, pose({ hip: 0.2, knee: 0.3, shoulder: 1.3, elbow: 0.2, spine: 0.05, split: -0.65, look: 0, point: 0.9, swing: -0.2, wide: 0.95, kick: -0.1 })],
      [1, pose({ hip: -0.16, knee: 0.4, shoulder: 1.0, elbow: 0.25, spine: 0.45, split: -0.55, look: 0.05, point: 0.4, wide: 0.9, kick: -0.25 })],
    ] },
];

/** Other first guesses for the spin, as some lead nowhere. */
const GUESSES = [[1, 0, 0, 0], [0.7, 0, 0, 0], [1.3, 0, 0, 0], [1, 0, 12, 0], [1, 0, -12, 0], [1, 0, 0, 14], [1, 0, 0, -14], [1, 12, 0, 0], [1, -12, 0, 0]];
const n = (x: number, d: number) => +x.toFixed(d) + 0;
const KEYS: (keyof Pose)[] = ['hip','knee','shoulder','elbow','spine','split','look','swing','kick','wide','point','apart'];
let text = `import type { Pose } from './body';

/**
 * Made by \`npm run tricks\`: how the body turns through the tricks that go round off axis, worked out from its shape. It leaves
 * the bed with some spin and keeps it, so tucking a leg or wrapping the arms is what makes it twist, as it is for people.
 * \`turns\` are w, x, y, z evenly along the first flip for a jumper facing right, twist and all. \`halves\` of twist come with it,
 * between the parts of the flip in \`when\`. \`flat\` of them are the body swinging round flat, which nobody counts as twist.
 */
export interface OffAxis { halves: number; flat: number; when: [from: number, to: number]; frames: [at: number, pose: Pose][]; turns: [w: number, x: number, y: number, z: number][] }
export type PathName = 'cork' | 'btwist' | 'raiz' | 'bkick';
export const OFF_AXIS: Record<PathName, OffAxis> = {
`;
const flat: Record<string, number> = { cork: 0, btwist: 1, raiz: 1, bkick: 0 };
for (const t of TRICKS) {
  const base = t.L, tried = GUESSES.map((k) => { const L = base.map((v, e) => v * k[0] + k[e + 1]); return { L, c: solve({ ...t, L }, 9).c }; });
  const s = solve({ ...t, L: tried.reduce((a, b) => (b.c < a.c ? b : a)).L }, 30);
  console.log(t.name, 'cost', s.c.toFixed(2), 'poses moved', Math.max(...s.x.slice(9).map(Math.abs)).toFixed(2));
  text += `  ${t.name}: {\n    halves: ${t.half}, flat: ${flat[t.name]}, when: [${t.when}],\n    frames: [\n` + s.frames.map(([a, p]) => `      [${a}, { ${KEYS.map((q) => `${q}: ${n(p[q], 3)}`).join(', ')} }],`).join('\n') + '\n    ],\n    turns: [\n';
  let last: Q | null = null;
  const rows = s.Q.map((q) => {
    if (last && q.reduce((a, v, i) => a + v * last![i], 0) < 0) q = q.map((v) => -v);
    last = q;
    return `[${q.map((v) => n(v, 4)).join(', ')}]`;
  });
  for (let i = 0; i < rows.length; i += 4) text += '      ' + rows.slice(i, i + 4).join(', ') + ',\n';
  text += '    ],\n  },\n';
}
writeFileSync('src/sim/offaxis.ts', text + '};\n');
