import { mixPose, pose, POSES, type Axis, type PathName, type Pose } from './body';

/**
 * How each throw is danced: poses along the first flip, from 0 leaving the bed to 1 once round.
 * The left leg is the one that kicks; `kick` bends the other so its foot comes up behind.
 */
export type Frames = [at: number, pose: Pose][];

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
// The straight leg swings up from behind and carries the hips open to the sky, laid right back. The push leg bends
// under it, foot by the other knee, while the arms wrap. Then it opens out: long push leg down for the bed, the
// swing leg trailing behind and the chest coming up last.
const CORK: Frames = [
  [0.02, pose({ hip: 0.3, knee: 0.2, shoulder: 2.3, elbow: 0.35, spine: -0.1, split: 1.05, look: -0.15, point: 0.9, swing: -0.45, kick: 0.15, wide: 0.3 })],
  [0.14, pose({ hip: 0.42, knee: 0.3, shoulder: 2.5, elbow: 0.3, spine: -0.26, split: 1.6, look: -0.4, point: 1, swing: 0.45, kick: 0.28, wide: 0.45 })],
  [0.3, pose({ hip: 0.08, knee: 0.75, shoulder: 1.7, elbow: 1, spine: -0.3, split: 1.05, look: -0.4, point: 1, swing: 0.5, kick: 0.7, wide: 0.45 })],
  [0.46, pose({ hip: 0.02, knee: 0.85, shoulder: 0.95, elbow: 2.05, spine: -0.16, split: 0.42, look: -0.2, point: 1, swing: 0.15, kick: 0.8 })],
  [0.6, pose({ hip: 0.08, knee: 0.7, shoulder: 0.85, elbow: 2, spine: -0.05, split: 0.08, look: -0.1, point: 1, swing: -0.05, kick: 0.45 })],
  [0.76, pose({ hip: 0.2, knee: 0.5, shoulder: 0.75, elbow: 0.6, spine: 0.1, split: -0.6, look: -0.25, point: 1, swing: 0.35, wide: 0.85, kick: -0.4 })],
  [0.9, pose({ hip: -0.02, knee: 0.6, shoulder: -0.2, elbow: 0.35, spine: 0.4, split: -0.68, look: -0.3, point: 0.8, swing: 0.2, wide: 0.75, kick: -0.6 })],
];
// The chest dips and throws, one straight leg whips up behind and the other chases it until the hips are the highest
// part. Then everything snaps into one line, arms in, and it rolls like a log. The first leg up is the first one down.
const BTWIST: Frames = [
  [0.02, pose({ hip: 0, knee: 0.14, shoulder: 1.45, elbow: 0.1, spine: 0.45, split: -0.9, look: -0.1, point: 0.8, swing: -0.5, wide: 1 })],
  [0.13, pose({ hip: 0.16, knee: 0.1, shoulder: 1.5, elbow: 0.08, spine: 0.12, split: -1.2, look: -0.4, point: 1, swing: 0.3, wide: 1 })],
  [0.24, pose({ hip: -0.05, knee: 0.08, shoulder: 1.45, elbow: 0.2, spine: -0.24, split: -0.6, look: -0.5, point: 1, swing: 0.35, wide: 0.95 })],
  [0.35, pose({ hip: -0.12, knee: 0.03, shoulder: 1, elbow: 1.7, spine: -0.14, split: -0.1, look: -0.15, point: 1, swing: 0.15, wide: 0.2 })],
  [0.44, pose({ hip: -0.04, knee: 0.02, shoulder: 0.82, elbow: 2.2, spine: -0.05, split: 0.02, look: -0.05, point: 1 })],
  [0.64, pose({ hip: -0.04, knee: 0.02, shoulder: 0.82, elbow: 2.2, spine: -0.06, split: 0.05, look: -0.08, point: 1 })],
  [0.77, pose({ hip: 0.42, knee: 0.14, shoulder: 1.45, elbow: 0.15, spine: -0.22, split: 0.75, look: -0.4, point: 1, swing: -0.3, wide: 1, kick: 0.08 })],
  [0.91, pose({ hip: -0.08, knee: 0.34, shoulder: 1.25, elbow: 0.2, spine: 0.26, split: 0.6, look: -0.15, point: 0.6, swing: -0.2, wide: 0.95, kick: 0.28 })],
];
// A B-twist with no twist: chest to the floor the whole way, legs slicing over one after the other.
const BKICK: Frames = [
  [0.02, pose({ hip: 0, knee: 0.14, shoulder: 1.45, elbow: 0.1, spine: 0.45, split: -0.9, look: -0.1, point: 0.8, swing: -0.5, wide: 1 })],
  [0.14, pose({ hip: 0.16, knee: 0.1, shoulder: 1.5, elbow: 0.08, spine: 0.1, split: -1.2, look: -0.4, point: 1, swing: 0.3, wide: 1 })],
  [0.32, pose({ hip: -0.06, knee: 0.06, shoulder: 1.55, elbow: 0.08, spine: -0.3, split: -0.75, look: -0.5, point: 1, wide: 1, apart: 0.4 })],
  [0.52, pose({ hip: -0.04, knee: 0.05, shoulder: 1.55, elbow: 0.08, spine: -0.3, split: 0.05, look: -0.5, point: 1, wide: 1, apart: 0.6 })],
  [0.7, pose({ hip: 0.3, knee: 0.1, shoulder: 1.5, elbow: 0.1, spine: -0.2, split: 0.7, look: -0.4, point: 1, wide: 1, apart: 0.25 })],
  [0.9, pose({ hip: 0, knee: 0.34, shoulder: 1.25, elbow: 0.2, spine: 0.24, split: 0.6, look: -0.1, point: 0.6, wide: 0.95, kick: 0.28 })],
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
  [0.02, pose({ hip: 0.35, knee: 0.14, shoulder: 2.6, elbow: 0.15, spine: -0.1, split: 1.1, look: -0.2, point: 0.9, swing: -0.2, kick: 0.1 })],
  [0.14, pose({ hip: 0.46, knee: 0.2, shoulder: 3.0, elbow: 0.12, spine: -0.26, split: 1.68, look: -0.45, point: 1, swing: 0.2, kick: 0.2 })],
  [0.26, pose({ hip: 0.36, knee: 0.45, shoulder: 2.6, elbow: 0.15, spine: -0.26, split: 1.45, look: -0.5, point: 1, swing: 0, kick: 0.45, wide: 0.2 })],
  [0.38, pose({ hip: 0.24, knee: 0.6, shoulder: 2.0, elbow: 0.2, spine: -0.24, split: 1.0, look: -0.5, point: 1, swing: -0.25, kick: 0.65, wide: 0.4 })],
  [0.58, pose({ hip: -0.06, knee: 0.42, shoulder: 1.1, elbow: 0.3, spine: -0.18, split: 0.65, look: -0.45, point: 1, swing: 0.3, wide: 0.6, kick: 0.45 })],
  [0.78, pose({ hip: 0.14, knee: 0.25, shoulder: 0.9, elbow: 0.35, spine: 0.02, split: 0.45, look: 0.05, point: 0.9, swing: 0.25, wide: 0.5, kick: 0.25 })],
  [0.92, pose({ hip: 0.22, knee: 0.2, shoulder: 1.5, elbow: 0.25, spine: 0.06, split: 0.34, look: 0.3, point: 0.4, wide: 0.35, kick: 0.12 })],
];
// Push up off the front leg with the chest going down, the back leg whips over straight in a near split, and
// it is the first to land, already stepping out.
const WEBSTER: Frames = [
  [0.02, pose({ hip: 0.06, knee: 0.12, shoulder: 2.3, elbow: 0.15, spine: 0.42, split: 0.86, look: 0.15, point: 0.9, swing: 0.3, kick: -0.06 })],
  [0.14, pose({ hip: 0.42, knee: 0.16, shoulder: 0.9, elbow: 0.2, spine: 0.52, split: 1.72, look: 0.3, point: 1, swing: -0.35, kick: -0.16 })],
  [0.26, pose({ hip: 0.36, knee: 0.4, shoulder: 0.4, elbow: 0.35, spine: 0.4, split: 1.5, look: 0.3, point: 1, swing: 0, wide: 0.15, kick: -0.4 })],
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

// Taking off from one leg, for a throw chosen on the way down: how the body comes down (`meet`), sinks (`deep`) and
// swings up as the bed pushes back (`swing`, 0 at the bottom, 1 leaving it). The same foot is under it all the way.
interface OneLeg { meet: Pose; deep: Pose; swing: Frames }
// On the right leg. The left hangs back, then swings up through the front with the arms.
const SWING_UP: OneLeg = {
  meet: pose({ hip: -0.14, knee: 0.72, shoulder: -0.55, elbow: 0.25, spine: 0.16, split: -0.36, look: 0.25, kick: -0.32, point: 0.3, swing: -0.15 }),
  deep: pose({ hip: 0.2, knee: 1.12, shoulder: -0.85, elbow: 0.3, spine: 0.32, split: -0.56, look: 0.15, kick: 0, point: 0.4, swing: -0.2 }),
  swing: [
    [0.36, pose({ hip: 0.02, knee: 0.76, shoulder: -0.5, elbow: 0.25, spine: 0.24, split: -0.46, look: 0.05, kick: -0.1, point: 0.7, swing: -0.25 })],
    [0.7, pose({ hip: 0.36, knee: 0.52, shoulder: 1.0, elbow: 0.2, spine: 0.06, split: 0.28, look: -0.05, kick: -0.42, point: 0.85, swing: -0.3 })],
  ],
};
// Tall on the left leg with the right knee lifted ahead. It whips down past and up behind as the chest drops.
const SWING_BACK: OneLeg = {
  meet: pose({ hip: 0.5, knee: 0.78, shoulder: 2.3, elbow: 0.25, spine: 0.02, split: -0.42, look: 0.25, kick: 0.44, point: 0.3, swing: 0.15 }),
  deep: pose({ hip: 1.02, knee: 1.3, shoulder: 2.0, elbow: 0.35, spine: 0.16, split: -0.4, look: 0.2, kick: 0.26, point: 0.4, swing: 0.2 }),
  swing: [
    [0.36, pose({ hip: 0.42, knee: 0.78, shoulder: 2.6, elbow: 0.25, spine: 0.06, split: -0.02, look: 0.1, kick: 0.16, point: 0.7, swing: 0.2 })],
    [0.7, pose({ hip: -0.12, knee: 0.46, shoulder: 2.9, elbow: 0.12, spine: 0.18, split: 0.36, look: 0.1, kick: 0.26, point: 0.85, swing: 0.3 })],
  ],
};
// Down onto the right leg already leaning into the dip, arms out like wings, the left leg light behind.
const DIP: OneLeg = {
  meet: pose({ hip: -0.08, knee: 0.7, shoulder: 1.1, elbow: 0.2, spine: 0.26, split: -0.36, look: 0.2, kick: -0.3, swing: 0.35, wide: 0.85, point: 0.3 }),
  deep: pose({ hip: 0.2, knee: 1.1, shoulder: 1.2, elbow: 0.15, spine: 0.6, split: -0.56, look: 0, kick: 0.02, swing: 0.45, wide: 0.95, point: 0.4 }),
  swing: [
    [0.38, pose({ hip: 0, knee: 0.64, shoulder: 1.35, elbow: 0.12, spine: 0.74, split: -0.62, look: -0.1, kick: 0.06, swing: 0.35, wide: 1, point: 0.7 })],
    [0.74, pose({ hip: -0.2, knee: 0.24, shoulder: 1.45, elbow: 0.1, spine: 0.62, split: -0.62, look: -0.15, kick: 0.04, swing: -0.1, wide: 1, point: 0.85 })],
  ],
};
// Sideways, a lunge: down on the leg nearest where it is going, the other one kicking up and over.
const LUNGE: OneLeg = { // forwards, on the left leg
  meet: pose({ hip: -0.06, knee: 0.62, shoulder: 2.75, elbow: 0.2, spine: 0.12, split: 0.34, look: 0.2, kick: 0.24, point: 0.3, wide: 0.3 }),
  deep: pose({ hip: 0.24, knee: 1.05, shoulder: 1.7, elbow: 0.25, spine: 0.42, split: 0.5, look: 0.05, kick: 0, point: 0.4, wide: 0.4 }),
  swing: [
    [0.4, pose({ hip: 0.02, knee: 0.56, shoulder: 1.3, elbow: 0.25, spine: 0.5, split: 0.62, look: 0, kick: -0.08, point: 0.7, wide: 0.6 })],
    [0.74, pose({ hip: -0.12, knee: 0.2, shoulder: 1.9, elbow: 0.2, spine: 0.34, split: 0.6, look: 0, kick: -0.02, point: 0.85, wide: 0.6 })],
  ],
};
const LEAN: OneLeg = { // backwards, on the right leg with the left one light in front
  meet: pose({ hip: 0.28, knee: 0.56, shoulder: 2.75, elbow: 0.2, spine: 0.02, split: 0.32, look: 0.2, kick: -0.2, point: 0.3, wide: 0.5 }),
  deep: pose({ hip: 0.78, knee: 1.12, shoulder: 2.3, elbow: 0.25, spine: 0.12, split: 0.36, look: 0.1, kick: 0, point: 0.4, wide: 0.5 }),
  swing: [
    [0.4, pose({ hip: 0.62, knee: 0.62, shoulder: 2.3, elbow: 0.2, spine: 0.06, split: 0.42, look: 0, kick: 0, point: 0.7, wide: 0.6 })],
    [0.74, pose({ hip: 0.42, knee: 0.2, shoulder: 2.6, elbow: 0.15, spine: 0, split: 0.4, look: 0, kick: 0, point: 0.85, wide: 0.5 })],
  ],
};
// Two feet: arms low behind for a back, already tall overhead for a front.
const TALL = pose({ hip: 0.18, knee: 0.3, shoulder: 2.75, elbow: 0.15, spine: 0, look: 0.25 });
const SINK = pose({ hip: 0.72, knee: 0.95, shoulder: 2.6, elbow: 0.25, spine: 0.22, look: 0.2 });
const oneLeg = (style: Style | undefined, back: boolean): OneLeg | null =>
  !style ? null : style === 'side' ? (back ? LEAN : LUNGE) : back ? SWING_UP : style === 'gainer' ? SWING_BACK : DIP;

/** Coming down for a throw that is already chosen. */
export const meetFor = (style: Style | undefined, back: boolean): Pose => oneLeg(style, back)?.meet ?? (back ? POSES.ready : TALL);
/** The body on the bed for it: `down` is how far it has sunk, `up` how far the way back up has come. */
export function windUp(style: Style | undefined, back: boolean, down: number, up: number): Pose {
  const { meet, deep, swing } = oneLeg(style, back) ?? { meet: meetFor(style, back), deep: back ? POSES.crouch : SINK, swing: [] };
  if (!up) return mixPose(meet, deep, down);
  const off = style ? flipMove(style, back, 0) : back ? POSES.setBack : POSES.reachUp;
  return along([[0, deep], ...swing, [style ? 1 : 0.6, off]], up);
}

export function along(frames: Frames, at: number): Pose {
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
  btwist: pose({ hip: -0.4, knee: 0.38, shoulder: 1.25, elbow: 0.2, spine: 0.24, split: 0.48, look: 0.1, swing: -0.15, wide: 0.9, kick: 0.26, point: 0.35 }),
  raiz: pose({ hip: -0.46, knee: 0.3, shoulder: 1.2, elbow: 0.2, spine: 0.2, split: -0.5, look: 0.1, swing: 0.15, wide: 0.9, kick: -0.12, point: 0.35 }),
  gainer: pose({ hip: -0.16, knee: 0.42, shoulder: 1.5, elbow: 0.25, spine: 0.1, split: 0.4, look: 0.25, wide: 0.7, kick: 0.3, point: 0.3 }),
  webster: pose({ hip: -0.14, knee: 0.42, shoulder: 1.8, elbow: 0.25, spine: 0.02, split: -0.38, look: 0.25, wide: 0.6, kick: -0.3, point: 0.3 }),
};
export const landingPose = (style: Style | undefined, back: boolean): Pose => {
  if (style === 'side' || !style) return POSES.open;
  return LANDINGS[style === 'gainer' ? (back ? 'gainer' : 'webster') : style === 'raiz' ? (back ? 'raiz' : 'btwist') : back ? 'cork' : 'btwist'];
};

/** How a jump was thrown: tipped flat with a twist, kicked up one leg first, sideways, or flat with no twist. */
export type Style = 'cork' | 'gainer' | 'side' | 'raiz';

interface Way {
  frames: Frames;
  axis: Axis; // mirrored when going the other way
  turned: number; // quarter turns toward us for the length of the flip
  twists: number; // half twists that come with it
  when?: [from: number, to: number]; // and the part of the flip they come in
  path?: PathName;
}
const PLAIN: Axis = { lean: 0, side: 0 };
const FLAT: Axis = { lean: 1.42, side: 0.76 }; // flat, and side-on to us when it is highest
const WAYS: Record<Style | 'plain', { back: Way; front: Way }> = {
  plain: { back: { frames: BACK, axis: PLAIN, turned: 0, twists: 0 }, front: { frames: FRONT, axis: PLAIN, turned: 0, twists: 0 } },
  cork: { back: { frames: CORK, axis: PLAIN, path: 'cork', turned: 0, twists: 2, when: [0.18, 0.84] }, front: { frames: BTWIST, axis: PLAIN, path: 'btwist', turned: 0, twists: 2, when: [0.27, 0.75] } },
  gainer: { back: { frames: GAINER, axis: PLAIN, turned: 0, twists: 0 }, front: { frames: WEBSTER, axis: PLAIN, turned: 0, twists: 0 } },
  side: { back: { frames: AERIAL, axis: PLAIN, turned: 1, twists: 0 }, front: { frames: AERIAL, axis: PLAIN, turned: 1, twists: 0 } },
  raiz: { back: { frames: RAIZ, axis: FLAT, turned: 1, twists: 1 }, front: { frames: BKICK, axis: PLAIN, path: 'bkick', turned: 0, twists: 1, when: [0.42, 0.97] } },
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
