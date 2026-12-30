import { mixPose, pose, POSES, type Axis, type Pose } from './body';

/**
 * How each throw is danced: poses along the first flip, from 0 leaving the bed to 1 once round.
 * The left leg is the one that kicks; `kick` bends the other so its foot comes up behind.
 */
type Frames = [at: number, pose: Pose][];

// Tall through the take-off, arms up until the hips are over, straight as a line past upside down, then spot the bed.
const BACK: Frames = [
  [0.02, POSES.setBack],
  [0.2, pose({ hip: -0.16, knee: 0.05, shoulder: 2.85, elbow: 0.06, spine: -0.15, split: 0.03, look: -0.08, point: 1 })],
  [0.44, pose({ hip: -0.08, knee: 0.04, shoulder: 1.85, elbow: 0.08, spine: -0.08, split: 0.05, look: -0.4, point: 1, wide: 0.35, swing: -0.08 })],
  [0.58, pose({ hip: 0, knee: 0.04, shoulder: 0.55, elbow: 0.12, spine: -0.03, split: 0.05, look: -0.5, point: 1, wide: 0.3 })],
  [0.72, pose({ hip: 0.06, knee: 0.04, shoulder: 0.45, elbow: 0.15, spine: 0.02, split: 0.04, look: -0.3, point: 1, wide: 0.2, swing: 0.08 })],
  [0.88, pose({ hip: 0.2, knee: 0.1, shoulder: 1.4, elbow: 0.2, spine: 0.08, split: 0.04, look: 0.2, point: 0.7 })],
];
// The heels drive up behind while the arms stay long overhead, a swan's shape, then a ruler, then reach for the bed.
const FRONT: Frames = [
  [0.03, POSES.setFront],
  [0.2, pose({ hip: -0.05, knee: 0.08, shoulder: 2.7, elbow: 0.08, spine: -0.1, split: 0.05, look: 0.05, point: 1 })],
  [0.44, pose({ hip: -0.06, knee: 0.05, shoulder: 2.0, elbow: 0.1, spine: -0.08, split: 0.06, look: 0.1, point: 1, wide: 0.45, swing: 0.08 })],
  [0.58, pose({ hip: 0, knee: 0.03, shoulder: 0.6, elbow: 0.15, spine: -0.02, split: 0.05, look: 0.05, point: 1, wide: 0.35 })],
  [0.72, pose({ hip: -0.02, knee: 0.05, shoulder: 0.5, elbow: 0.2, spine: -0.06, split: 0.05, look: -0.05, point: 1, wide: 0.3, swing: -0.1 })],
  [0.88, pose({ hip: 0.04, knee: 0.14, shoulder: 1.9, elbow: 0.2, spine: -0.06, split: 0.04, look: 0.1, point: 0.5, wide: 0.3 })],
];
// After film of a real one: the leg kicks to the sky before any twist, the body folds at the hips and wraps
// upside down, then comes out chest low with one long leg reaching for the bed, the other foot up behind and
// both arms swept back.
const CORK: Frames = [
  [0.02, pose({ hip: 0.3, knee: 0.15, shoulder: 1.9, elbow: 0.7, spine: -0.1, split: 0.75, look: -0.1, point: 0.8, swing: -0.4, kick: 0.15 })],
  [0.17, pose({ hip: 0.42, knee: 0.35, shoulder: 2.3, elbow: 0.7, spine: -0.18, split: 1.2, look: -0.35, point: 1, swing: 0.45, kick: 0.4 })],
  [0.34, pose({ hip: 0.35, knee: 0.7, shoulder: 1.1, elbow: 1.9, spine: -0.02, split: 0.55, look: -0.2, point: 1, swing: 0.3, kick: 0.6 })],
  [0.52, pose({ hip: 0.62, knee: 0.6, shoulder: 1.15, elbow: 2.1, spine: 0.2, split: 0.12, look: 0.05, point: 1, swing: -0.1, kick: 0.2 })],
  [0.7, pose({ hip: 0.3, knee: 0.6, shoulder: 0.5, elbow: 0.7, spine: 0.35, split: -0.5, look: -0.1, point: 1, swing: 0.35, wide: 0.8, kick: -0.6 })],
  [0.86, pose({ hip: -0.05, knee: 0.62, shoulder: -0.35, elbow: 0.35, spine: 0.5, split: -0.62, look: -0.3, point: 0.8, swing: 0.2, wide: 0.75, kick: -0.62 })],
];
// The chest dives low with the arms out like wings, the back leg whips up dead straight and the other follows, so
// the hips are the highest part. Flat in the air, arms and legs snap shut and it spins like a log. Then it opens and
// the first leg up is the first one down.
const BTWIST: Frames = [
  [0.02, pose({ hip: 0.9, knee: 0.35, shoulder: 1.5, elbow: 0.15, spine: 0.35, split: 0.45, look: -0.1, point: 0.6, swing: -0.5, kick: -0.2, wide: 0.9 })],
  [0.18, pose({ hip: 0.55, knee: 0.1, shoulder: 1.5, elbow: 0.1, spine: 0.1, split: -0.95, look: -0.35, point: 1, swing: 0.5, wide: 1 })],
  [0.33, pose({ hip: 0.02, knee: 0.05, shoulder: 1.3, elbow: 1.2, spine: -0.16, split: -0.4, look: -0.3, point: 1, swing: 0.3, wide: 0.5 })],
  [0.45, pose({ hip: 0, knee: 0.03, shoulder: 0.8, elbow: 2.1, spine: -0.06, split: 0.03, look: -0.05, point: 1 })],
  [0.6, pose({ hip: 0, knee: 0.03, shoulder: 0.8, elbow: 2.1, spine: -0.06, split: 0.03, look: -0.05, point: 1 })],
  [0.76, pose({ hip: 0.05, knee: 0.15, shoulder: 1.4, elbow: 0.25, spine: -0.12, split: -0.55, look: -0.2, point: 1, swing: 0.3, wide: 0.9, kick: -0.15 })],
  [0.92, pose({ hip: -0.05, knee: 0.45, shoulder: 1.1, elbow: 0.25, spine: 0.15, split: -0.5, look: 0, point: 0.6, swing: 0.25, wide: 0.9, kick: -0.42 })],
];
// A B-twist with no twist: chest to the floor the whole way, legs slicing over one after the other.
const BKICK: Frames = [
  [0.02, pose({ hip: 0.9, knee: 0.35, shoulder: 1.5, elbow: 0.15, spine: 0.35, split: 0.45, look: -0.1, point: 0.6, swing: -0.5, kick: -0.2, wide: 0.9 })],
  [0.2, pose({ hip: 0.5, knee: 0.08, shoulder: 1.5, elbow: 0.1, spine: 0.05, split: -0.9, look: -0.4, point: 1, swing: 0.3, wide: 1 })],
  [0.45, pose({ hip: -0.05, knee: 0.05, shoulder: 1.55, elbow: 0.1, spine: -0.3, split: -0.55, look: -0.5, point: 1, wide: 1, apart: 0.5 })],
  [0.65, pose({ hip: 0.05, knee: 0.08, shoulder: 1.5, elbow: 0.1, spine: -0.25, split: 0.45, look: -0.45, point: 1, wide: 1, apart: 0.45 })],
  [0.9, pose({ hip: 0.2, knee: 0.35, shoulder: 1.2, elbow: 0.2, spine: 0.2, split: 0.5, look: 0, point: 0.6, wide: 0.9, kick: 0.3 })],
];
// Leant right back with the chest to the sky, one leg swung up and over and the other chasing it, arms wide.
const RAIZ: Frames = [
  [0.02, pose({ hip: 0.3, knee: 0.4, shoulder: 1.2, elbow: 0.2, spine: -0.1, split: 0.8, look: -0.2, point: 0.8, swing: 0.4, kick: -0.3, wide: 0.8 })],
  [0.2, pose({ hip: 0.55, knee: 0.2, shoulder: 1.6, elbow: 0.15, spine: -0.2, split: 1.05, look: -0.35, point: 1, swing: 0.5, wide: 1, kick: 0.2 })],
  [0.45, pose({ hip: 0.5, knee: 0.15, shoulder: 1.6, elbow: 0.15, spine: -0.15, split: 0.35, look: -0.3, point: 1, wide: 1, apart: 0.5 })],
  [0.68, pose({ hip: 0.45, knee: 0.3, shoulder: 1.4, elbow: 0.2, spine: 0, split: -0.75, look: -0.1, point: 1, swing: -0.4, wide: 0.9, kick: -0.3 })],
  [0.9, pose({ hip: 0.1, knee: 0.4, shoulder: 0.9, elbow: 0.3, spine: 0.15, split: -0.5, look: 0.1, point: 0.5, wide: 0.8, kick: -0.4 })],
];
// Sideways like a cartwheel with no hands: arms thrown up and pulled in, legs wide apart, one foot down then the other.
const AERIAL: Frames = [
  [0.02, pose({ hip: 0.1, knee: 0.15, shoulder: 2.9, elbow: 0.1, spine: 0, point: 0.8, apart: 0.12, look: 0 })],
  [0.2, pose({ hip: 0.12, knee: 0.06, shoulder: 1.7, elbow: 0.5, spine: 0.05, point: 1, apart: 0.75, wide: 0.9 })],
  [0.5, pose({ hip: 0.05, knee: 0.04, shoulder: 0.9, elbow: 1.2, spine: 0, point: 1, apart: 1.05, wide: 0.5 })],
  [0.76, pose({ hip: 0.1, knee: 0.08, shoulder: 1.4, elbow: 0.3, spine: 0.05, point: 1, apart: 0.8, wide: 1 })],
  [0.93, pose({ hip: 0.15, knee: 0.3, shoulder: 1.5, elbow: 0.2, spine: 0.05, point: 0.5, apart: 0.25, wide: 1 })],
];
// Both arms throw up with the knee, the leg snaps straight overhead, and the push leg chases with its foot
// tucked behind. Then ride the kicking leg down: it lands first.
const GAINER: Frames = [
  [0.02, pose({ hip: 0.35, knee: 0.4, shoulder: 2.7, elbow: 0.15, spine: -0.12, split: 0.65, look: -0.2, point: 0.8, swing: -0.15, kick: -0.2 })],
  [0.16, pose({ hip: 0.5, knee: 0.4, shoulder: 3.0, elbow: 0.12, spine: -0.24, split: 1.25, look: -0.45, point: 1, swing: 0.2, kick: 0.45 })],
  [0.38, pose({ hip: 0.24, knee: 0.6, shoulder: 2.0, elbow: 0.2, spine: -0.24, split: 1.0, look: -0.5, point: 1, swing: -0.25, kick: 0.65, wide: 0.4 })],
  [0.58, pose({ hip: -0.06, knee: 0.42, shoulder: 1.1, elbow: 0.3, spine: -0.18, split: 0.65, look: -0.45, point: 1, swing: 0.3, wide: 0.6, kick: 0.45 })],
  [0.78, pose({ hip: 0.14, knee: 0.25, shoulder: 0.9, elbow: 0.35, spine: 0.02, split: 0.45, look: 0.05, point: 0.9, swing: 0.25, wide: 0.5, kick: 0.25 })],
  [0.92, pose({ hip: 0.22, knee: 0.2, shoulder: 1.5, elbow: 0.25, spine: 0.06, split: 0.34, look: 0.3, point: 0.4, wide: 0.35, kick: 0.12 })],
];
// Push up off the front leg with the chest going down, the back leg whips over straight in a near split, and
// it is the first to land, already stepping out.
const WEBSTER: Frames = [
  [0.02, pose({ hip: 0.2, knee: 0.14, shoulder: 2.4, elbow: 0.15, spine: 0.4, split: 0.7, look: 0.15, point: 0.9, swing: 0.3 })],
  [0.16, pose({ hip: 0.4, knee: 0.35, shoulder: 0.7, elbow: 0.25, spine: 0.5, split: 1.35, look: 0.3, point: 1, swing: -0.35, kick: -0.35 })],
  [0.36, pose({ hip: 0.32, knee: 0.55, shoulder: 0.3, elbow: 0.45, spine: 0.28, split: 1.1, look: 0.3, point: 1, swing: 0.35, wide: 0.3, kick: -0.55 })],
  [0.58, pose({ hip: 0.06, knee: 0.42, shoulder: 0.9, elbow: 0.35, spine: 0, split: 0.75, look: 0.05, point: 1, swing: 0.4, wide: 0.6, kick: -0.4 })],
  [0.78, pose({ hip: -0.02, knee: 0.3, shoulder: 1.5, elbow: 0.25, spine: -0.1, split: 0.5, look: -0.05, point: 0.9, swing: 0.25, wide: 0.5, kick: -0.25 })],
  [0.92, pose({ hip: 0.1, knee: 0.22, shoulder: 1.9, elbow: 0.2, spine: -0.04, split: -0.32, look: 0.15, point: 0.4, wide: 0.35, kick: 0.1 })],
];
// A plain jump, from full speed up (-1) through weightless (0) to full speed down (1).
// The arms float up the front, open out at the top and come down the sides.
const JUMP: Frames = [
  [-1, pose({ hip: 0, knee: 0.04, shoulder: 2.95, elbow: 0.1, spine: -0.08, look: -0.12, point: 1 })],
  [-0.6, pose({ hip: -0.02, knee: 0.05, shoulder: 2.85, elbow: 0.14, spine: -0.1, split: 0.03, look: -0.12, point: 1, swing: 0.08, wide: 0.15 })],
  [-0.12, pose({ hip: 0.08, knee: 0.18, shoulder: 2.2, elbow: 0.2, spine: -0.06, split: 0.1, look: 0, point: 1, swing: 0.12, wide: 0.8, kick: 0.1 })],
  [0.35, pose({ hip: 0.12, knee: 0.16, shoulder: 1.35, elbow: 0.2, spine: 0.0, split: 0.08, look: 0.3, point: 0.8, swing: -0.08, wide: 0.95, kick: -0.05 })],
  [0.85, pose({ hip: 0.14, knee: 0.16, shoulder: 0.6, elbow: 0.25, spine: 0.05, split: 0.03, look: 0.4, point: 0.2, wide: 0.5 })],
];

function along(frames: Frames, at: number): Pose {
  if (at <= frames[0][0]) return { ...frames[0][1] };
  for (let i = 1; i < frames.length; i++) {
    const [to, b] = frames[i], [from, a] = frames[i - 1];
    if (at < to) {
      const t = (at - from) / (to - from);
      return mixPose(a, b, t * t * (3 - 2 * t));
    }
  }
  return { ...frames[frames.length - 1][1] };
}

/** Kicked throws come down on one leg with the other still trailing. The rest land on two, arms reaching up. */
const LANDINGS = {
  cork: pose({ hip: -0.32, knee: 0.62, shoulder: -0.2, elbow: 0.3, spine: 0.42, split: -0.5, look: -0.15, swing: 0.15, wide: 0.8, kick: -0.5, point: 0.3 }),
  btwist: pose({ hip: -0.46, knee: 0.3, shoulder: 1.2, elbow: 0.2, spine: 0.2, split: -0.5, look: 0.1, swing: 0.15, wide: 0.9, kick: -0.12, point: 0.35 }),
  gainer: pose({ hip: -0.16, knee: 0.42, shoulder: 1.5, elbow: 0.25, spine: 0.1, split: 0.4, look: 0.25, wide: 0.7, kick: 0.3, point: 0.3 }),
  webster: pose({ hip: -0.14, knee: 0.42, shoulder: 1.8, elbow: 0.25, spine: 0.02, split: -0.38, look: 0.25, wide: 0.6, kick: -0.3, point: 0.3 }),
};
export const landingPose = (style: Style | undefined, back: boolean): Pose => {
  if (style === 'side' || !style) return POSES.open;
  return LANDINGS[style === 'gainer' ? (back ? 'gainer' : 'webster') : style === 'cork' && back ? 'cork' : 'btwist'];
};

/** How a jump was thrown: tipped flat with a twist, kicked up one leg first, sideways, or flat with no twist. */
export type Style = 'cork' | 'gainer' | 'side' | 'raiz';

interface Way {
  frames: Frames;
  axis: Axis; // mirrored when going the other way
  turned: number; // quarter turns toward us for the length of the flip
  twists: number; // half twists that come with it
}
const PLAIN: Axis = { lean: 0, side: 0 };
const FLAT: Axis = { lean: 1.42, side: 0.76 }; // flat, and side-on to us when it is highest
const WAYS: Record<Style | 'plain', { back: Way; front: Way }> = {
  plain: { back: { frames: BACK, axis: PLAIN, turned: 0, twists: 0 }, front: { frames: FRONT, axis: PLAIN, turned: 0, twists: 0 } },
  cork: { back: { frames: CORK, axis: { lean: 0.4, side: 0 }, turned: 0, twists: 2 }, front: { frames: BTWIST, axis: FLAT, turned: 1, twists: 2 } },
  gainer: { back: { frames: GAINER, axis: PLAIN, turned: 0, twists: 0 }, front: { frames: WEBSTER, axis: PLAIN, turned: 0, twists: 0 } },
  side: { back: { frames: AERIAL, axis: PLAIN, turned: 1, twists: 0 }, front: { frames: AERIAL, axis: PLAIN, turned: 1, twists: 0 } },
  raiz: { back: { frames: RAIZ, axis: FLAT, turned: 1, twists: 1 }, front: { frames: BKICK, axis: FLAT, turned: 1, twists: 1 } },
};
export const wayOf = (style: Style | undefined, back: boolean): Way => WAYS[style ?? 'plain'][back ? 'back' : 'front'];

/** The body with nothing held, this far round the first flip. */
export const flipMove = (style: Style | undefined, back: boolean, round: number): Pose => along(wayOf(style, back).frames, round);

/** A kick on top of whatever the body is doing: one leg snapped out long, the other left behind. `k` is how far out it is. */
export function kickOver(p: Pose, k: number, upright: boolean, other = false): Pose {
  if (k <= 0) return p;
  const out = upright
    ? pose({ hip: 0.62, knee: 0.35, shoulder: 0.9, elbow: 1, spine: -0.14, split: 0.95, look: 0, kick: 0.35, point: 0.7, swing: -0.5, wide: 0.4 })
    : pose({ hip: 0.35, knee: 0.18, shoulder: 1.5, elbow: 0.3, spine: -0.2, split: 1.1, look: -0.4, kick: 0.18, point: 1, swing: -0.3, wide: 0.6 });
  if (other) [out.split, out.kick, out.swing] = [-out.split, -out.kick, -out.swing];
  return mixPose(p, out, k);
}

/** Falling onto the back or the front: open and floating first, then the shape that meets the bed. */
export function dropMove(back: boolean, near: number, drift: number): Pose {
  const float = back
    ? pose({ hip: 0.1, knee: 0.22, shoulder: 2.3, elbow: 0.25, spine: -0.02, split: 0.1, look: 0.1, wide: 0.75, point: 1, kick: 0.12 })
    : pose({ hip: 0.02, knee: 0.2, shoulder: 2.5, elbow: 0.25, spine: -0.1, split: 0.08, look: -0.05, wide: 0.6, point: 1, kick: -0.1 });
  const move = mixPose(float, back ? POSES.onBack : POSES.onFront, near * near * 0.75);
  move.swing += 0.14 * drift;
  move.split += 0.06 * drift;
  return move;
}

/** A plain jump. `speed` is -1 leaving the bed, 0 at the top and 1 coming back to it. */
export const jumpMove = (speed: number): Pose => along(JUMP, speed);
