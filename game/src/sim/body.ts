/**
 * The jumper's body. Bones live in a 3D body frame (up the spine, forward, sideways) and are
 * projected to 2D, so a twist genuinely turns while the art stays flat.
 */
export interface Pose {
  hip: number;
  knee: number;
  shoulder: number; // 0 = arms at the sides, PI = overhead
  elbow: number;
  spine: number;
  split: number; // one leg forward, the other back
  look: number; // head: forward to the chin, or back
  swing: number; // left arm this much higher, right arm lower
  kick: number; // right knee this much more bent, left less
  wide: number; // arms: 0 swinging front to back, 1 straight out to the sides
  point: number; // toes: 0 flat for the bed, 1 pointed
  apart: number; // legs opened out sideways, each by this much
}

/** A pose with anything not mentioned left at rest. */
export const pose = (p: Partial<Pose>): Pose => ({ hip: 0, knee: 0, shoulder: 0, elbow: 0, spine: 0, split: 0, look: 0, swing: 0, kick: 0, wide: 0, point: 0, apart: 0, ...p });

/** Bends the arms so the hands hold the shins, `t` of the way from knee to ankle. */
function grip(p: Partial<Pose>, t: number): Pose {
  const q = pose(p), leg = Math.PI - q.hip, shin = leg + q.knee, UPPER = 0.28, LOWER = 0.31; // the hand reaches a little past the wrist
  const up = Math.cos(leg) * 0.43 + Math.cos(shin) * 0.42 * t + Math.sin(shin) * 0.02 - Math.cos(q.spine) * 0.5;
  const fwd = Math.sin(leg) * 0.43 + Math.sin(shin) * 0.42 * t + 0.05 - Math.sin(q.spine) * 0.5;
  const d = Math.min(UPPER + LOWER - 0.01, Math.hypot(up, fwd));
  const corner = (a: number, b: number, c: number) => Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - c * c) / (2 * a * b))));
  const aim = Math.atan2(fwd, up) + corner(UPPER, d, LOWER); // elbows back, by the ribs
  return { ...q, shoulder: Math.PI + q.spine - aim, elbow: Math.PI - corner(UPPER, LOWER, d) };
}

export const POSES = {
  // Reaching up, ready to land. Everything else is measured against this one.
  open: pose({ hip: 0.12, knee: 0.08, shoulder: 2.85, elbow: 0.12, spine: -0.05, split: 0, look: 0.12 }),
  tuck: grip({ hip: 2.08, knee: 2.05, spine: 0.4, look: 0.3, point: 1 }, 0.3), // loose: knees up, hands on the shins
  tight: grip({ hip: 2.53, knee: 2.68, spine: 0.52, look: 0.8, point: 1 }, 0.55), // pulled into a ball: heels to the seat, chin in
  gather: pose({ hip: 1.2, knee: 0.8, shoulder: 1.5, elbow: 0.3, spine: 0.34, look: 0.2, point: 1 }), // on the way into either: knees rising, hands reaching for the shins
  pike: pose({ hip: 2.15, knee: 0.04, shoulder: 2.1, elbow: 0.1, spine: 0.55, split: 0, look: 0.3, point: 1 }),
  twist: pose({ hip: 0.03, knee: 0.03, shoulder: 0.75, elbow: 2.2, spine: 0, split: 0, look: 0, swing: 0.15, point: 1 }), // wrapped up tight: fast
  twistWide: pose({ hip: 0.02, knee: 0.03, shoulder: 0.42, elbow: 0.25, spine: -0.03, split: 0.02, look: -0.05, swing: 0.2, wide: 0.15, point: 1 }), // arms long at the sides: slow
  stall: pose({ wide: 0.45, hip: -0.2, knee: 0.12, shoulder: 1.75, elbow: 0.08, spine: -0.22, split: 0.05, look: -0.35, point: 1 }), // hung open mid-air
  arch: pose({ hip: -0.1, knee: 0.06, shoulder: 0.55, elbow: 0.2, spine: -0.12, split: 0.04, look: -0.38, point: 1 }), // back layout
  hollow: pose({ hip: 0.3, knee: 0.04, shoulder: 0.45, elbow: 0.2, spine: 0.16, split: 0.05, look: 0.25, point: 1 }), // front layout
  // The throw into a flip: arms up and back, or tall and then shot forward.
  setBack: pose({ hip: -0.18, knee: 0.06, shoulder: 3.12, elbow: 0.06, spine: -0.16, split: 0, look: -0.12, point: 1 }),
  reachUp: pose({ hip: 0, knee: 0.05, shoulder: 3.05, elbow: 0.12, spine: -0.1, split: 0, look: -0.2, point: 1 }), // tall, before a front
  setFront: pose({ hip: 0.42, knee: 0.06, shoulder: 2.2, elbow: 0.05, spine: 0.4, split: 0, look: 0.2, point: 1 }), // then the arms shoot forward
  // Coming down with the arms back, ready to swing.
  ready: pose({ hip: 0.35, knee: 0.45, shoulder: -0.75, elbow: 0.15, spine: 0.2, split: 0, look: 0.3 }),
  // The arms sweep low past the hips before a slanted throw, one knee already lifting.
  sweep: pose({ hip: 0.55, knee: 0.6, shoulder: 0.35, elbow: 0.15, spine: 0.12, split: 0.45, look: 0.1, swing: -0.5, kick: -0.3 }),
  meet: pose({ wide: 0.3, hip: 0.32, knee: 0.36, shoulder: 2.2, elbow: 0.25, spine: 0.02, look: 0.4 }), // soft knees, eyes on the bed
  heels: pose({ hip: -0.12, knee: 0.6, shoulder: 2.5, elbow: 0.3, spine: -0.12, split: 0, look: -0.3 }), // a kaboom's kick into the bed
  sides: pose({ wide: 0.4, hip: 0.1, knee: 0.16, shoulder: 0.75, elbow: 0.3, spine: 0.02, split: 0.08, look: 0.2 }), // coming down from a jump
  stand: pose({ hip: 0.12, knee: 0.18, shoulder: 0.6, elbow: 0.3, spine: 0.05, split: 0, look: 0 }),
  crouch: pose({ hip: 0.85, knee: 1.0, shoulder: -0.9, elbow: 0.35, spine: 0.36, split: 0, look: 0.15 }),
  seat: pose({ hip: 1.62, knee: 0.05, shoulder: -0.35, elbow: 0.15, spine: -0.05, split: 0, look: 0 }),
  onBack: pose({ hip: 0.75, knee: 0.06, shoulder: 2.3, elbow: 0.2, wide: 0.4, spine: 0.12, split: 0, look: 0.25 }),
  // Running off an edge: one knee drives up and out, the other leg pushes long behind, arms thrown at the horizon.
  leap: pose({ hip: 0.42, knee: 0.75, shoulder: 2.45, elbow: 0.2, spine: 0.16, split: 0.62, look: -0.1, swing: -0.4, kick: -0.6, point: 1 }),
  // A death dive: belly down, chest out, everything spread. Then folded at the last moment, hands and feet first.
  flat: pose({ hip: -0.3, knee: 0.85, shoulder: 3.45, elbow: 0.12, wide: 0.42, spine: -0.36, split: 0.1, look: -0.55, swing: 0.16, point: 1, apart: 0.35 }),
  shrimp: pose({ hip: 2.2, knee: 0.75, shoulder: 1.75, elbow: 0.12, spine: 0.62, look: 0.6, point: 0.4 }),
  float: pose({ hip: 0.35, knee: 0.7, shoulder: 1.5, elbow: 0.5, wide: 0.8, spine: 0, split: 0.3, look: -0.1, point: 1 }), // head out of the water
  onFront: pose({ hip: -0.05, knee: 1.2, shoulder: 2.1, elbow: 1.7, spine: -0.04, split: 0, look: -0.2, point: 1 }),
} satisfies Record<string, Pose>;

const KEYS = ['hip', 'knee', 'shoulder', 'elbow', 'spine', 'split', 'look', 'swing', 'kick', 'wide', 'point', 'apart'] as const;
/** Arms trail a little behind the body, which keeps the movement loose. */
const PACE: Pose = { hip: 1, knee: 1.1, shoulder: 0.72, elbow: 0.8, spine: 1.15, split: 0.9, look: 0.6, swing: 0.7, kick: 1, wide: 0.75, point: 0.8, apart: 1 };
/** Arms and head carry on a touch past where they are going, then settle. */
const LOOSE: Partial<Pose> = { shoulder: 1.45, elbow: 1.5, look: 1.5, swing: 1.4 };

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const out = { ...a };
  for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

/** Ease each joint toward a target at its own pace. `amount` is speed x time. */
export function easePose(a: Pose, b: Pose, amount: number, armPace = PACE.shoulder): Pose {
  const out = { ...a };
  for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * (1 - Math.exp(-amount * (k === 'shoulder' ? armPace : PACE[k])));
  return out;
}

export const STILL: Pose = pose({});

/** Like `easePose` but with weight: joints pick up speed and slow down instead of jerking. Changes both poses. */
export function springPose(a: Pose, vel: Pose, b: Pose, speed: number, dt: number, armPace = PACE.shoulder): void {
  for (const k of KEYS) {
    const w = 2 * speed * (k === 'shoulder' ? armPace : PACE[k]);
    vel[k] += ((b[k] - a[k]) * w * w - (LOOSE[k] ?? 2) * w * vel[k]) * dt;
    a[k] += vel[k] * dt;
  }
}

export interface Vec {
  x: number;
  y: number;
  z?: number; // toward us, where it is known
}

/** Joint order used everywhere: spine first, then left (l) and right (r) limbs. */
export const JOINTS = [
  'pelvis', 'neck', 'head',
  'kneeL', 'ankleL', 'toeL', 'elbowL', 'handL',
  'kneeR', 'ankleR', 'toeR', 'elbowR', 'handR',
] as const;
export type JointName = (typeof JOINTS)[number];
export type Joints = Record<JointName, Vec>;

type P = [up: number, fwd: number];
interface Limbs { knee: P; ankle: P; toe: P; elbow: P; hand: P }
export interface Shape {
  pelvis: P; neck: P; head: P; left: Limbs; right: Limbs;
  comUp: number;
  comFwd: number;
  inertia: number;
  wide: number;
  apart: number;
}

const along = (o: P, angle: number, len: number): P => [
  o[0] + Math.cos(angle) * len,
  o[1] + Math.sin(angle) * len,
];

/** Side-on shape for a pose, with its centre of mass and moment of inertia (kg·m²). */
export function shapeOf(p: Pose): Shape {
  const pelvis: P = [0, 0];
  const neck = along(pelvis, p.spine, 0.5);
  const head = along(neck, p.spine * 1.5 + p.look * 0.8, 0.17);
  const limbs = (side: number): Limbs => {
    const leg = Math.PI - p.hip - p.split * side;
    const knee = along(pelvis, leg, 0.43);
    const bend = Math.max(0, p.knee - p.kick * side);
    const ankle = along(knee, leg + bend, 0.42);
    const toe = along(ankle, leg + bend - 0.9 + 0.62 * p.point, 0.14);
    const arm = Math.PI + p.spine - p.shoulder + p.split * side * 0.55 - p.swing * side; // arms swing opposite the legs
    const elbow = along(neck, arm, 0.28);
    return { knee, ankle, toe, elbow, hand: along(elbow, arm - p.elbow, 0.27) };
  };
  const left = limbs(1), right = limbs(-1);

  const parts: [from: P, to: P, mass: number][] = [[pelvis, neck, 33], [head, head, 5.5]];
  for (const s of [left, right]) {
    parts.push([pelvis, s.knee, 7.5], [s.knee, s.ankle, 3.5], [s.ankle, s.toe, 1], [neck, s.elbow, 2], [s.elbow, s.hand, 1.6]);
  }
  let m = 0, up = 0, fwd = 0;
  for (const [a, b, w] of parts) {
    m += w;
    up += (w * (a[0] + b[0])) / 2;
    fwd += (w * (a[1] + b[1])) / 2;
  }
  up /= m;
  fwd /= m;
  let inertia = 0.43; // thickness of the torso and head
  for (const [a, b, w] of parts) {
    const du = (a[0] + b[0]) / 2 - up;
    const df = (a[1] + b[1]) / 2 - fwd;
    const len2 = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
    inertia += w * (du * du + df * df + len2 / 12);
  }
  return { pelvis, neck, head, left, right, comUp: up, comFwd: fwd, inertia, wide: p.wide, apart: p.apart };
}

const OPEN_INERTIA = shapeOf(POSES.open).inertia;
const REAL_RATIO = OPEN_INERTIA / shapeOf(POSES.tuck).inertia;

/** Inertia relative to an open body, eased so a full tuck spins exactly `tuckRatio` faster. */
export function relativeInertia(shape: Shape, tuckRatio: number): number {
  return (shape.inertia / OPEN_INERTIA) ** (Math.log(tuckRatio) / Math.log(REAL_RATIO));
}

const HIP_HALF = 0.085;
const SHOULDER_HALF = 0.17;

type V3 = [x: number, y: number, z: number]; // z toward us

/**
 * How the axis of a flip is tipped. `lean` is how far it points away from us, toward straight up when `side` is 0
 * and toward the right of the screen as that grows. A leaned axis is what makes a cork or a B-twist: the body goes
 * round flat instead of over the top.
 */
export interface Axis {
  lean: number;
  side: number;
  /** A path of its own through the first flip instead: how far along it, how much it counts, and -1 going the other way. */
  path?: PathName | '';
  at?: number;
  much?: number;
  way?: number;
}

type Quat = [w: number, x: number, y: number, z: number];
const times = (a: Quat, b: Quat): Quat => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
/** Part of the way from one turn to another, the short way round. */
function between(a: Quat, b: Quat, t: number): Quat {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t;
  const q = a.map((v, i) => v * (1 - t) + b[i] * s) as Quat, l = Math.hypot(...q) || 1;
  return q.map((v) => v / l) as Quat;
}

/**
 * Where the head points through a move that no single axis can describe, for a jumper facing right: how far round it
 * has gone, how far it is tipped from upright, and which way: 0 to the right, 90 toward us, 180 to the left. Degrees.
 */
type Path = [at: number, tip: number, toward: number][];
const PATHS = {
  // Lies right back behind a leg kicked at the sky, sinks below level without ever going straight upside down, and
  // comes up out of it chest first.
  cork: [[0, 0, 182], [0.12, 42, 182], [0.26, 84, 174], [0.38, 112, 152], [0.5, 124, 92], [0.62, 112, 34], [0.75, 84, 8], [0.88, 40, 0], [1, 0, 0]],
  // The chest dives to level, stays there for the whole twist while the body swings round, and comes up last.
  btwist: [[0, 14, 16], [0.1, 58, 14], [0.2, 90, 10], [0.32, 99, 8], [0.5, 99, 10], [0.66, 95, 20], [0.79, 74, 36], [0.91, 28, 52], [1, 0, 58]],
  // The same dive with no twist: the chest stays to the floor while the body swings right round to face the other way.
  bkick: [[0, 12, 32], [0.1, 56, 28], [0.2, 86, 22], [0.35, 97, 12], [0.5, 98, -4], [0.66, 88, -34], [0.8, 58, -82], [0.92, 20, -135], [1, 0, -180]],
} satisfies Record<string, Path>;
export type PathName = keyof typeof PATHS;

const POINTS = 96;
/** Each path as a row of turns. The body is kept from rolling just because its direction swings round. */
const TURNS = Object.fromEntries(Object.entries(PATHS as Record<string, Path>).map(([name, keys]) => {
  const read = (at: number, k: 1 | 2): number => { // a smooth curve through the keys
    const i = Math.max(1, keys.findIndex((q) => q[0] >= at)), [a, b] = [keys[i - 1], keys[i]], wide = b[0] - a[0], t = (at - a[0]) / wide;
    const slope = (n: number) => { const [p, q] = [keys[Math.max(0, n - 1)], keys[Math.min(keys.length - 1, n + 1)]]; return ((q[k] - p[k]) / (q[0] - p[0])) * wide; };
    return a[k] * (1 + 2 * t) * (1 - t) ** 2 + slope(i - 1) * t * (1 - t) ** 2 + b[k] * t * t * (3 - 2 * t) - slope(i) * t * t * (1 - t);
  };
  const tips: Quat[] = [], roll = [0];
  for (let i = 0; i <= POINTS; i++) {
    const tip = (read(i / POINTS, 1) * Math.PI) / 360, to = (read(i / POINTS, 2) * Math.PI) / 180;
    tips.push([Math.cos(tip), Math.sin(tip) * Math.sin(to), 0, -Math.sin(tip) * Math.cos(to)]);
    if (!i) continue;
    const [w, x, y, z] = tips[i - 1], step = times([w, -x, -y, -z], tips[i]);
    roll.push(roll[i - 1] - 2 * Math.atan2(step[2], step[0]));
  }
  // It has to end in whole turns, to stand facing the way it should.
  const whole = Math.round(roll[POINTS] / (2 * Math.PI)) * 2 * Math.PI, fit = roll[POINTS] ? whole / roll[POINTS] : 0;
  return [name, tips.map((q, i) => times(q, [Math.cos((roll[i] * fit) / 2), 0, Math.sin((roll[i] * fit) / 2), 0]))];
})) as Record<PathName, Quat[]>;

const LEVEL: Axis = { lean: 0, side: 0 };

/** What turning clockwise on screen by `angle` does to anything, about an axis or along a path. */
function tumbler(angle: number, axis: Axis): (v: V3) => V3 {
  const l = Math.sin(axis.lean), s = -Math.sin(angle / 2);
  let q: Quat = [Math.cos(angle / 2), s * l * Math.sin(axis.side), s * l * Math.cos(axis.side), s * Math.cos(axis.lean)];
  if (axis.path && axis.much) {
    const row = TURNS[axis.path], at = Math.max(0, Math.min(1, axis.at ?? 0)) * POINTS, i = Math.min(POINTS - 1, Math.floor(at));
    const [w, x, y, z] = between(row[i], row[i + 1], at - i), m = axis.way ?? 1;
    q = between(q, [w, x, y * m, z * m], axis.much);
  }
  const [w, x, y, z] = q;
  return (v) => [
    v[0] * (1 - 2 * (y * y + z * z)) + v[1] * 2 * (x * y - w * z) + v[2] * 2 * (x * z + w * y),
    v[0] * 2 * (x * y + w * z) + v[1] * (1 - 2 * (x * x + z * z)) + v[2] * 2 * (y * z - w * x),
    v[0] * 2 * (x * z - w * y) + v[1] * 2 * (y * z + w * x) + v[2] * (1 - 2 * (x * x + y * y)),
  ];
}

/** The twist an untilted body would need to look the same from here. Equal to `twist` when there is no tilt. */
export function seenTwist(angle: number, twist: number, axis: Axis): number {
  if (!axis.lean && !(axis.path && axis.much)) return twist;
  const turn = tumbler(angle, axis), up = turn([0, 1, 0]), fwd = turn([Math.cos(twist), 0, -Math.sin(twist)]);
  const len = Math.hypot(up[0], up[1]) || 1;
  const seen = Math.atan2(-fwd[2], (fwd[0] * up[1] - fwd[1] * up[0]) / len);
  return twist + Math.atan2(Math.sin(seen - twist), Math.cos(seen - twist));
}

/** World joints. `angle` is clockwise on screen, `twist` turns about the spine (0 faces right). */
export function placeJoints(s: Shape, x: number, y: number, angle: number, twist: number, axis: Axis = LEVEL): Joints {
  const ct = Math.cos(twist), st = Math.sin(twist), turn = tumbler(angle, axis);
  const put = (p: P, side: number): Vec => {
    const fwd = p[1] - s.comFwd;
    const v = turn([fwd * ct + side * st, p[0] - s.comUp, side * ct - fwd * st]);
    return { x: x + v[0], y: y + v[1], z: v[2] };
  };
  const h = HIP_HALF, sh = SHOULDER_HALF;
  // Opening the arms sideways shortens them from the side and spreads them toward and away from us.
  const open = Math.max(0, Math.min(1, s.wide)) * 1.45, inwards = Math.cos(open), out = Math.sin(open);
  const arm = (p: P, reach: number, side: number): Vec =>
    put([s.neck[0] + (p[0] - s.neck[0]) * inwards, s.neck[1] + (p[1] - s.neck[1]) * inwards], side * (sh + out * reach));
  // Legs opened sideways swing out from the hips, so they get shorter from the side.
  const shut = Math.cos(s.apart), spread = Math.sin(s.apart);
  const leg = (p: P, side: number): Vec => put([p[0] * shut, p[1] * shut], side * (h + spread * Math.hypot(p[0], p[1])));
  return {
    pelvis: put(s.pelvis, 0), neck: put(s.neck, 0), head: put(s.head, 0),
    kneeL: leg(s.left.knee, -1), ankleL: leg(s.left.ankle, -1), toeL: leg(s.left.toe, -1),
    elbowL: arm(s.left.elbow, 0.27, -1), handL: arm(s.left.hand, 0.5, -1),
    kneeR: leg(s.right.knee, 1), ankleR: leg(s.right.ankle, 1), toeR: leg(s.right.toe, 1),
    elbowR: arm(s.right.elbow, 0.27, 1), handR: arm(s.right.hand, 0.5, 1),
  };
}

/** Where the legs and the arms join the body, and which way is up it and out of its front. */
export function sockets(s: Shape, x: number, y: number, angle: number, twist: number, axis: Axis = LEVEL): Record<'L' | 'R', { hip: V3; shoulder: V3 }> & { up: V3; front: V3 } {
  const ct = Math.cos(twist), st = Math.sin(twist), turn = tumbler(angle, axis);
  const put = (p: P, side: number): V3 => {
    const fwd = p[1] - s.comFwd, v = turn([fwd * ct + side * st, p[0] - s.comUp, side * ct - fwd * st]);
    return [x + v[0], y + v[1], v[2]];
  };
  const at = (side: number) => ({ hip: put(s.pelvis, side * HIP_HALF), shoulder: put(s.neck, side * SHOULDER_HALF) });
  return { L: at(-1), R: at(1), up: turn([0, 1, 0]), front: turn([ct, 0, -st]) };
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Bends a limb at its middle joint so that its end gets to `to`, or near it. `soft` (0..1) keeps it from ever locking out
 * straight. Knees bend to the front of the body it hangs from and elbows to the back.
 */
export function reach(from: V3, middle: Vec, end: Vec, to: V3, body: { up: V3; front: V3 }, knee: boolean, soft: number): { middle: Vec; end: Vec } {
  const m: V3 = [middle.x - from[0], middle.y - from[1], (middle.z ?? 0) - from[2]], e: V3 = [end.x - middle.x, end.y - middle.y, (end.z ?? 0) - (middle.z ?? 0)];
  const a = Math.hypot(...m), b = Math.hypot(...e), d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], far = Math.hypot(...d) || 1e-6;
  const full = (a + b) * 0.9995, near = full * (1 - 0.05 * soft), room = full - near;
  const long = Math.max(Math.abs(a - b) + 0.01, far < near || !room ? Math.min(full, far) : near + room * (1 - Math.exp((near - far) / room)));
  const way = d.map((v) => v / far) as V3, down = (a * a - b * b + long * long) / (2 * long), out = Math.sqrt(Math.max(0, a * a - down * down));
  const old: V3 = [m[0] + e[0], m[1] + e[1], m[2] + e[2]], along = dot(m, old) / (dot(old, old) || 1e-6), cu = dot(old, body.up), cf = dot(old, body.front), k = (knee ? 0.03 : -0.03) / (Math.hypot(cu, cf) || 1);
  let side = m.map((v, i) => v - old[i] * along + k * (body.up[i] * cf - body.front[i] * cu)) as V3; // the way it bends now, never undecided
  const lean = dot(side, way);
  side = side.map((v, i) => v - way[i] * lean) as V3;
  const sl = Math.hypot(...side) || 1e-6;
  const at = (n: 0 | 1 | 2) => from[n] + way[n] * down + (side[n] / sl) * out;
  return { middle: { x: at(0), y: at(1), z: at(2) }, end: { x: from[0] + way[0] * long, y: from[1] + way[1] * long, z: from[2] + way[2] * long } };
}

export function lowest(j: Joints): number {
  let low = Infinity;
  for (const k of JOINTS) low = Math.min(low, j[k].y);
  return low;
}

export function mixJoints(a: Joints, b: Joints, t: number): Joints {
  const out = {} as Joints;
  for (const k of JOINTS) {
    out[k] = { x: a[k].x + (b[k].x - a[k].x) * t, y: a[k].y + (b[k].y - a[k].y) * t };
    const from = a[k].z ?? b[k].z, to = b[k].z ?? a[k].z;
    if (from !== undefined) out[k].z = from + (to! - from) * t;
  }
  return out;
}
