import { writeFileSync } from 'node:fs';
import { placeJoints, pose, shapeOf, JOINTS } from '../src/sim/body.ts';

// Finds a roundoff and a handspring that keep their hands and feet still on the floor, fall freely in between, keep their
// spin while nothing touches, and otherwise stay as smooth and as near the wished-for shapes as they can.
const DT = 0.02, G = 9.81;
const V = ['x', 'y', 'angle', 'hip', 'knee', 'shoulder', 'elbow', 'spine', 'split', 'kick', 'swing', 'apart', 'point', 'look'] as const;
const NV = V.length;
type Key = [t: number, want: Partial<Record<(typeof V)[number] | 'trunk', number>>, w?: number];
type Touch = [joint: string, on: number, off: number];
interface Spec { T: number; keys: Key[]; touch: Touch[]; twist: (t: number) => number; travel: number; loop: boolean; end?: number[][]; spin: number; slow: number; vx0?: number; init: (t: number) => number[] }
const MASS: [string, string, number][] = [['pelvis', 'neck', 33], ['head', 'head', 5.5], ...(['L', 'R'] as const).flatMap((s) => [['pelvis', 'knee' + s, 7.5], ['knee' + s, 'ankle' + s, 3.5], ['ankle' + s, 'toe' + s, 1], ['neck', 'elbow' + s, 2], ['elbow' + s, 'hand' + s, 1.6]] as [string, string, number][])];

function solve(sp: Spec, iters: number, name: string) {
  const N = Math.round(sp.T / DT); // loop: knots 0..N-1, knot N = knot 0 moved on. Otherwise 0..N-1 and `end` follows
  let q: number[][] = Array.from({ length: N }, (_, i) => sp.init(i * DT));
  const at = (Q: number[][], i: number): number[] | null => {
    if (i >= 0 && i < N) return Q[i];
    if (sp.loop) { const k = Math.floor(i / N), r = Q[i - k * N].slice(); r[0] += k * sp.travel; r[2] += k * 2 * Math.PI; return r; }
    return i >= N && sp.end && i - N < sp.end.length ? sp.end[i - N] : null;
  };
  const fk = (v: number[], i: number) => {
    const p: any = pose({}); for (let k = 3; k < NV; k++) p[V[k]] = v[k];
    return placeJoints(shapeOf(p), v[0], v[1], v[2], sp.twist(i * DT)) as any;
  };
  const touching = (i: number) => sp.touch.filter(([, a, b]) => { const t = (((sp.loop ? i % N : i) + N) % N) * DT; return t >= a - 1e-6 && t <= b + 1e-6; }).map((t) => t[0]);
  // Rows for knot i, looking at knots i-1..i+2.
  const rows = (g: (i: number) => { v: number[]; j: any } | null, i: number): number[] => {
    const r: number[] = [], c = g(i)!, a = g(i - 1), b = g(i + 1), d = g(i + 2), t = i * DT;
    if (i < N && i >= 0) {
      for (const [kt, want, w = 1] of sp.keys) if (Math.abs(kt - t) < DT / 2) for (const k in want) r.push(w * (k === 'trunk' ? (want as any)[k] - (c.v[2] + c.v[7] * (Math.cos(sp.twist(t)) < 0 ? -1 : 1)) : (want as any)[k] - c.v[V.indexOf(k as any)]) * (k === 'x' ? 6 : k === 'y' ? 9 : k === 'elbow' ? 2.2 : k === 'shoulder' ? 1.5 : 1));
      const s = c.v, low = (x: number, w: number) => r.push(Math.min(0, x) * w);
      const [hip, knee, sh, el, sp1, split, kick, sw, ap] = [s[3], s[4], s[5], s[6], s[7], s[8], s[9], s[10], s[11]];
      low(knee - kick - 0.03, 20); low(knee + kick - 0.03, 20); low(el - 0.04, 20); low(3.3 - sh - Math.abs(sw), 10); low(0.7 - Math.abs(sp1), 10); low(ap, 10); low(hip + Math.abs(split) + 1, 5);
      const on = touching(i);
      for (const j of JOINTS as readonly string[]) low(c.j[j].y - (on.includes(j) ? -1 : j === 'head' ? 0.2 : j.startsWith('ankle') ? 0.045 : j.startsWith('toe') || j.startsWith('hand') ? 0.012 : 0.1), 60);
      for (const j of on) r.push(c.j[j].y * 90);
      for (const j of on) if (j.startsWith('hand')) low(c.j[j].x === c.j[j].x ? 1 : 0, 0);
    }
    if (b) {
      const on = touching(i), next = i + 1 < N || sp.loop ? touching(i + 1) : on.filter((j) => sp.end && j.startsWith('toe'));
      for (const j of on) if (next.includes(j)) r.push((b.j[j].x - c.j[j].x) * 90);
    }
    if (b) r.push(Math.min(0, (b.v[0] - c.v[0]) / DT - sp.slow) * 1.5);
    if (b && i === 0 && sp.vx0) r.push(((b.v[0] - c.v[0]) / DT - sp.vx0) * 3);
    if (a && b) {
      const free = !touching(i).length, ax = (a.v[0] - 2 * c.v[0] + b.v[0]) / DT ** 2, ay = (a.v[1] - 2 * c.v[1] + b.v[1]) / DT ** 2;
      if (free) r.push(ax * 0.25, (ay + G) * 0.25);
      else r.push(ax * 0.014, ay * 0.01, Math.min(0, ay + G) * 0.2);
      for (let k = 2; k < NV; k++) r.push(((a.v[k] - 2 * c.v[k] + b.v[k]) / DT ** 2) * (k === 2 ? 0.0022 : k >= 12 ? 0.002 : 0.0011));
      for (const j of ['head', 'handL', 'handR', 'toeL', 'toeR', 'kneeL', 'kneeR'] as const) r.push(((a.j[j].x - 2 * c.j[j].x + b.j[j].x) / DT ** 2) * 0.0009, ((a.j[j].y - 2 * c.j[j].y + b.j[j].y) / DT ** 2) * 0.0009);
      if (d) {
        for (let k = 0; k < NV; k++) r.push(((d.v[k] - 3 * b.v[k] + 3 * c.v[k] - a.v[k]) / DT ** 3) * (k < 2 ? 0.0004 : 0.00004));
        if (free && !touching(i + 1).length && sp.spin) r.push((mom(b, d) - mom(c, b)) * sp.spin);
      }
    }
    return r;
  };
  const mom = (p: any, n: any) => { // spin about the middle between two knots, kg m2/s
    let L = 0;
    for (const [f, to, m] of MASS) {
      const px = (p.j[f].x + p.j[to].x) / 2 - p.v[0], py = (p.j[f].y + p.j[to].y) / 2 - p.v[1], nx = (n.j[f].x + n.j[to].x) / 2 - n.v[0], ny = (n.j[f].y + n.j[to].y) / 2 - n.v[1];
      L += (m * (((px + nx) / 2) * (ny - py) - ((py + ny) / 2) * (nx - px))) / DT;
    }
    return L;
  };
  const cost = (Q: number[][]) => { const J = Q.map(fk); let s = 0; const g = gett(Q, J); for (let i = 0; i < N; i++) for (const x of rows(g, i)) s += x * x; return s; };
  const gett = (Q: number[][], J: any[]) => (i: number) => {
    const v = at(Q, i); if (!v) return null;
    if (i >= 0 && i < N) return { v, j: J[i] };
    return { v, j: fk(v, sp.loop ? ((i % N) + N) % N : N - 1 + (sp.end ? 1 : 0)) };
  };
  let lam = 1e-2, now = cost(q);
  for (let it = 0; it < iters; it++) {
    const M = N * NV, H = Array.from({ length: M }, () => new Float64Array(M)), gvec = new Float64Array(M), J = q.map(fk), g0 = gett(q, J);
    const base = Array.from({ length: N }, (_, i) => rows(g0, i)), D: Map<number, number[]>[] = base.map(() => new Map());
    for (let i = 0; i < N; i++) for (let k = 0; k < NV; k++) {
      const e = 1e-5, keep = q[i][k], jk = J[i]; q[i][k] += e; J[i] = fk(q[i], i);
      for (let o = -2; o <= 1; o++) { let r = i + o; if (sp.loop) r = (r + N) % N; else if (r < 0 || r >= N) continue; const nr = rows(g0, r); D[r].set(i * NV + k, nr.map((x, n) => (x - base[r][n]) / e)); }
      q[i][k] = keep; J[i] = jk;
    }
    for (let r = 0; r < N; r++) { const es = [...D[r]]; for (const [a, da] of es) { let s = 0; for (let n = 0; n < da.length; n++) s += da[n] * base[r][n]; gvec[a] += s; for (const [b, db] of es) if (b <= a) { let h = 0; for (let n = 0; n < da.length; n++) h += da[n] * db[n]; H[a][b] += h; } } }
    let ok = false;
    for (let tries = 0; tries < 8 && !ok; tries++) {
      const L = H.map((row) => row.slice()), y = gvec.slice(); for (let a = 0; a < M; a++) L[a][a] += lam * (1 + 0.1 * L[a][a]);
      for (let a = 0; a < M; a++) { for (let b = 0; b <= a; b++) { let s = L[a][b]; const la = L[a], lb = L[b]; for (let c = 0; c < b; c++) s -= la[c] * lb[c]; if (a === b) la[a] = Math.sqrt(Math.max(1e-12, s)); else la[b] = s / lb[b]; } }
      for (let a = 0; a < M; a++) { let s = y[a]; for (let c = 0; c < a; c++) s -= L[a][c] * y[c]; y[a] = s / L[a][a]; }
      for (let a = M - 1; a >= 0; a--) { let s = y[a]; for (let c = a + 1; c < M; c++) s -= L[c][a] * y[c]; y[a] = s / L[a][a]; }
      const Q = q.map((v, i) => v.map((x, k) => x - y[i * NV + k])), c = cost(Q);
      if (c < now) { const gain = now - c; q = Q; now = c; lam = Math.max(1e-6, lam * 0.3); ok = true; if (gain < 1e-4 * c) it = iters; } else lam *= 6;
    }
    if (!ok) break;
  }
  // How well it keeps to the rules.
  const J = q.map(fk), g = gett(q, J); let slip = 0, sink = 0, fall = 0, turn: number[] = [];
  for (let i = 0; i < N; i++) { const c = g(i)!, b = g(i + 1), a = g(i - 1), on = touching(i); for (const j of on) { sink = Math.max(sink, Math.abs(c.j[j].y)); if (b && touching(i + 1).includes(j) && (i + 1 < N || sp.loop)) slip = Math.max(slip, Math.abs(b.j[j].x - c.j[j].x)); } if (a && b && !on.length) fall = Math.max(fall, Math.abs((a.v[1] - 2 * c.v[1] + b.v[1]) / DT ** 2 + G)); if (b) turn.push((b.v[0] - c.v[0]) / DT); }
  console.log(name, 'cost', now.toFixed(1), 'slip mm', (slip * 1000).toFixed(1), 'sink mm', (sink * 1000).toFixed(1), 'free fall off by', fall.toFixed(2), 'vx', Math.min(...turn).toFixed(2), Math.max(...turn).toFixed(2));
  return { q, J, N };
}
const vec = (o: any) => V.map((k) => o[k] ?? 0);
const blendKeys = (keys: Key[], t: number, x: (t: number) => [number, number, number]) => { // a first guess: straight between the keys
  const [X, Y, A] = x(t), out: any = { x: X, y: Y, angle: A };
  for (const k of V.slice(3)) { const ks = keys.filter((q) => k in q[1]); if (!ks.length) continue; let i = ks.findIndex((q) => q[0] >= t); if (i < 0) i = ks.length - 1; const b = ks[i], a = ks[Math.max(0, i - 1)]; const u = b[0] === a[0] ? 1 : Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))); out[k] = (a[1] as any)[k] * (1 - u) + (b[1] as any)[k] * u; }
  return vec(out);
};

const both = (j: string, a: number, b: number): Touch[] => [[j + 'L', a, b], [j + 'R', a, b]];
const touchPose = { hip: 0.42, knee: 0.3, shoulder: 2.35, elbow: 0.12, spine: 0.24, split: 0, kick: 0, swing: 0, apart: 0, point: 0.1, look: 0.15 };
const HK: Key[] = [
  [0, { ...touchPose, y: 0.93, trunk: -0.95 }, 1],
  [0.14, { hip: 0.62, knee: 0.95, shoulder: 2.3, elbow: 0.12, spine: 0.1, split: 0, kick: 0, swing: 0, apart: 0, point: 0, look: 0 }, 0.6],
  [0.28, { hip: -0.26, knee: 0.5, shoulder: 2.9, elbow: 0.06, spine: -0.36, split: 0, kick: 0, swing: 0, apart: 0, point: 0.8, look: -0.4 }, 1],
  [0.38, { hip: -0.45, knee: 0.5, shoulder: 3.05, elbow: 0.05, spine: -0.45, point: 1, look: -0.5 }, 0.7],
  [0.48, { hip: -0.55, knee: 0.6, shoulder: 3.05, elbow: 0.05, spine: -0.45, split: 0, kick: 0, swing: 0, apart: 0, point: 1, look: -0.5 }, 1],
  [0.52, { shoulder: 2.95, elbow: 0.05, y: 0.94 }, 1],
  [0.56, { hip: -0.16, knee: 0.3, shoulder: 2.9, elbow: 0.05, spine: -0.14, point: 1, look: -0.3, y: 1.02 }, 1],
  [0.62, { hip: 0.18, knee: 0.1, shoulder: 2.75, elbow: 0.05, spine: 0.12, y: 1.05 }, 1],
  [0.68, { y: 1.04, hip: 0.42, knee: 0.04, shoulder: 2.5, elbow: 0.06, spine: 0.3, split: 0, kick: 0, swing: 0, apart: 0, point: 0.9, look: 0.05 }, 1],
  [0.76, { hip: 0.5, knee: 0.08, shoulder: 2.4, elbow: 0.08, spine: 0.32, point: 0.5, look: 0.15 }, 0.6],
];
const TR = 2.1;
const hs = solve({ T: 0.82, keys: HK, loop: true, travel: TR, spin: 0.02, slow: 2, twist: () => Math.PI, touch: [...both('toe', 0, 0.26), ...both('hand', 0.48, 0.66)],
  init: (t) => blendKeys(HK, t, (t) => [TR * (t / 0.82), 0.92, -0.25 + 2 * Math.PI * (t < 0.2 ? 0.25 * t : 0.05 + 0.95 * (t - 0.2) / 0.62)]) }, 60, 'handspring');


const start = hs.q.slice(0, 3);
const RK: Key[] = [
  [0, { hip: 0.4, knee: 0.75, shoulder: 2.75, elbow: 0.15, spine: 0.06, split: -0.42, kick: 0.45, swing: 0, apart: 0, point: 0.2, look: 0.05, y: 0.96 }, 1],
  [0.16, { hip: 0.42, knee: 0.35, shoulder: 2.9, elbow: 0.08, spine: 0.16, split: -0.62, kick: 0.12, swing: 0, apart: 0, point: 0.3, look: 0.05 }, 0.8],
  [0.3, { hip: 0.5, knee: 0.3, shoulder: 2.9, elbow: 0.06, spine: 0.25, split: -1.05, kick: 0.2, swing: 0, apart: 0, point: 0.8, look: -0.05 }, 0.8],
  [0.42, { hip: 0.3, knee: 0.1, shoulder: 2.95, elbow: 0.05, spine: 0.12, split: -0.85, kick: 0.05, swing: 0, apart: 0.45, point: 1, look: -0.2 }, 0.8],
  [0.48, { shoulder: 3.0, elbow: 0.05, y: 1.0, knee: 0.04, kick: 0 }, 1],
  [0.54, { hip: 0.05, knee: 0.04, shoulder: 3.0, elbow: 0.05, spine: 0.03, split: -0.12, kick: 0, swing: 0, apart: 0.3, point: 1, look: -0.2, y: 1.06 }, 1],
  [0.64, { y: 1.04, hip: 0.42, knee: 0.04, shoulder: 2.6, elbow: 0.06, spine: 0.28, split: 0, kick: 0, swing: 0, apart: 0.05, point: 0.9, look: 0.05 }, 1],
  [0.74, { hip: 0.5, knee: 0.1, shoulder: 2.4, elbow: 0.08, spine: 0.3, split: 0, kick: 0, swing: 0, apart: 0, point: 0.4, look: 0.15 }, 0.6],
];
const smooth = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * u * (u * (6 * u - 15) + 10); };
const RT = 0.8, end = start.map((v) => { const r = v.slice(); r[2] += 2 * Math.PI; return r; }), RTR = 2.3;
const roundTwist = (t: number) => Math.PI * smooth((t - 0.2) / 0.56);
const ro = solve({ T: RT, keys: RK, loop: false, end, travel: 0, spin: 0, slow: 1.9, vx0: 3.5, twist: roundTwist,
  touch: [['toeL', 0, 0.2], ['toeR', 0.14, 0.36], ['handR', 0.38, 0.56], ['handL', 0.44, 0.64]],
  init: (t) => blendKeys(RK, t, (t) => [end[0][0] - RTR * (1 - t / RT), 0.92, 0.1 + (end[0][2] - 0.1) * Math.max(0, (t - 0.16) / (RT - 0.16)) ** 1.1]) }, 80, 'roundoff');

// Write them down for the game.
const d = { V, DT, hs: { q: hs.q, travel: TR }, ro: { q: ro.q } }, r3 = (v: number[]) => v.map((x) => +x.toFixed(3) + 0);
const move = (v: number[], dx: number, da: number) => { const r = v.slice(); r[0] += dx; r[2] += da; return r; };
const x0 = d.hs.q[0][0], H = d.hs.q.map((v) => move(v, -x0, 0)), W = d.hs.travel, T = 2 * Math.PI, n = H.length;
const hrows = [move(H[n - 1], -W, -T), ...H, move(H[0], W, T), move(H[1], W, T)];
const s = d.ro.q[0][0], R = d.ro.q.map((v) => move(v, -s, 0)), far = x0 - s;
const first = R[0].map((x, i) => 2 * x - R[1][i]);
const rrows = [first, ...R, move(H[0], far, T), move(H[1], far, T)];
const out = (rows: number[][]) => rows.map((v) => '    ' + JSON.stringify(r3(v)) + ',').join('\n');
writeFileSync(new URL('../src/sim/clips.ts', import.meta.url), `/**
 * Made by \`npm run tumble\`: a roundoff and a handspring worked out so that hands and feet stay still where they are on the
 * floor, the body falls freely in between, and the shapes match what has been measured of gymnasts. From feet down to feet
 * down, one row every 0.02 s with one more before and one after: x, y, angle, then ${d.V.slice(3).join(', ')}.
 */
export const CLIPS = {
  roundoff: [
${out(rrows)}
  ],
  handspring: [
${out(hrows)}
  ],
};
`);
console.log('ro steps', R.length, 'travel', far, 'hs steps', n, 'angle0', H[0][2], R[0][2]);
