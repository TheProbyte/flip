import { mixPose, pose, POSES, type Pose } from './body';

/**
 * How each throw is danced: poses along the first flip, from 0 leaving the bed to 1 once round.
 * The left leg is the one that kicks; `kick` bends the other so its foot comes up behind.
 */
type Frames = [at: number, pose: Pose][];

const BACK: Frames = [
  [0.02, POSES.setBack],
  [0.2, pose({ hip: -0.2, knee: 0.12, shoulder: 1.9, elbow: 0.25, spine: -0.26, split: 0.06, look: -0.5, point: 1, swing: 0.12 })],
  [0.44, pose({ hip: -0.18, knee: 0.16, shoulder: 0.55, elbow: 0.3, spine: -0.22, split: 0.1, look: -0.45, point: 1, swing: -0.1, wide: 0.35 })],
  [0.66, pose({ hip: 0.08, knee: 0.05, shoulder: 0.5, elbow: 0.45, spine: 0.04, split: 0.05, look: -0.1, point: 1, swing: 0.1 })],
  [0.84, pose({ hip: 0.2, knee: 0.12, shoulder: 1.25, elbow: 0.25, spine: 0.08, split: 0.05, look: 0.25, point: 0.7 })],
];
const FRONT: Frames = [
  [0.03, POSES.setFront],
  [0.2, pose({ hip: 0.42, knee: 0.05, shoulder: 0.7, elbow: 0.15, spine: 0.3, split: 0.08, look: 0.45, point: 1 })],
  [0.46, pose({ hip: 0.12, knee: 0.1, shoulder: 0.4, elbow: 0.35, spine: 0.05, split: 0.1, look: 0.1, point: 1, swing: 0.12, wide: 0.35 })],
  [0.7, pose({ hip: -0.12, knee: 0.2, shoulder: 1.3, elbow: 0.3, spine: -0.16, split: 0.08, look: -0.25, point: 0.9, swing: -0.1, wide: 0.5 })],
  [0.86, pose({ hip: 0.05, knee: 0.15, shoulder: 2.0, elbow: 0.2, spine: -0.08, split: 0.04, look: 0.1, point: 0.5 })],
];
// Arms swing through low and up, the leg kicks to the sky, wrap in with the back foot up, then open wide.
const CORK: Frames = [
  [0.02, pose({ hip: 0.3, knee: 0.2, shoulder: 1.9, elbow: 0.2, spine: -0.12, split: 0.65, look: -0.4, point: 0.8, swing: -0.8, kick: 0.3 })],
  [0.16, pose({ hip: 0.45, knee: 0.4, shoulder: 2.3, elbow: 0.3, spine: -0.24, split: 1.1, look: -0.6, point: 1, swing: 0.6, kick: 0.45 })],
  [0.34, pose({ hip: 0.28, knee: 0.65, shoulder: 1.15, elbow: 1.7, spine: -0.12, split: 0.75, look: -0.35, point: 1, swing: 0.35, kick: 0.7 })],
  [0.55, pose({ hip: 0.05, knee: 0.7, shoulder: 0.85, elbow: 1.95, spine: -0.06, split: 0.35, look: -0.1, point: 1, swing: -0.2, kick: 0.75 })],
  [0.76, pose({ hip: 0.12, knee: 0.55, shoulder: 1.75, elbow: 0.35, spine: -0.14, split: 0.8, look: 0.05, point: 1, swing: 0.6, wide: 0.5, kick: 0.6 })],
  [0.92, pose({ hip: 0.2, knee: 0.3, shoulder: 2.0, elbow: 0.25, spine: -0.02, split: 0.35, look: 0.25, point: 0.5, swing: 0.35, kick: 0.25 })],
];
// The chest dips and sweeps across, both legs whip over the top, wrap, then open flat.
const BTWIST: Frames = [
  [0.02, pose({ hip: 0.85, knee: 0.3, shoulder: 1.5, elbow: 0.25, spine: 0.35, split: 0.5, look: 0.2, point: 0.7, swing: -1.1, kick: -0.2 })],
  [0.18, pose({ hip: 0.2, knee: 0.35, shoulder: 1.5, elbow: 0.25, spine: -0.18, split: 1.0, look: -0.35, point: 1, swing: 1.0, kick: 0.35 })],
  [0.38, pose({ hip: 0, knee: 0.4, shoulder: 0.95, elbow: 1.9, spine: -0.14, split: 0.45, look: -0.15, point: 1, swing: 0.25, kick: 0.45 })],
  [0.56, pose({ hip: 0.02, knee: 0.3, shoulder: 0.85, elbow: 2.0, spine: -0.08, split: 0.2, look: 0, point: 1, swing: -0.2, kick: 0.35 })],
  [0.76, pose({ hip: 0.1, knee: 0.4, shoulder: 1.6, elbow: 0.25, spine: -0.18, split: 0.95, look: 0.05, point: 1, swing: 0.6, wide: 0.55, kick: 0.4 })],
  [0.92, pose({ hip: 0.2, knee: 0.3, shoulder: 2.0, elbow: 0.25, spine: -0.02, split: 0.35, look: 0.25, point: 0.5, swing: 0.35, kick: 0.2 })],
];
// The knee drives, the leg snaps straight overhead, and the push leg chases it with its foot tucked behind.
const GAINER: Frames = [
  [0.02, pose({ hip: 0.35, knee: 0.45, shoulder: 2.1, elbow: 0.2, spine: -0.14, split: 0.6, look: -0.3, point: 0.8, swing: -0.6, kick: -0.25 })],
  [0.15, pose({ hip: 0.55, knee: 0.4, shoulder: 2.95, elbow: 0.15, spine: -0.26, split: 1.2, look: -0.55, point: 1, swing: 0.3, kick: 0.5 })],
  [0.36, pose({ hip: 0.3, knee: 0.6, shoulder: 1.9, elbow: 0.25, spine: -0.26, split: 0.9, look: -0.55, point: 1, swing: -0.35, kick: 0.7 })],
  [0.58, pose({ hip: -0.14, knee: 0.35, shoulder: 0.95, elbow: 0.35, spine: -0.22, split: 0.35, look: -0.4, point: 1, swing: 0.3, wide: 0.45, kick: 0.4 })],
  [0.78, pose({ hip: 0.12, knee: 0.15, shoulder: 0.8, elbow: 0.4, spine: 0.02, split: 0.18, look: 0.1, point: 0.9, swing: 0.2, kick: 0.15 })],
  [0.9, pose({ hip: 0.2, knee: 0.15, shoulder: 1.5, elbow: 0.25, spine: 0.06, split: 0.1, look: 0.25, point: 0.5 })],
];
// Arms throw down past the hips, the back leg whips over straight and the front knee follows.
const WEBSTER: Frames = [
  [0.02, pose({ hip: 0.45, knee: 0.3, shoulder: 2.3, elbow: 0.15, spine: 0.25, split: 0.6, look: 0.2, point: 0.8, swing: 0.4, kick: -0.25 })],
  [0.15, pose({ hip: 0.45, knee: 0.45, shoulder: 0.5, elbow: 0.3, spine: 0.5, split: 1.25, look: 0.35, point: 1, swing: -0.4, kick: -0.45 })],
  [0.36, pose({ hip: 0.4, knee: 0.55, shoulder: 0.2, elbow: 0.5, spine: 0.28, split: 1.0, look: 0.3, point: 1, swing: 0.4, kick: -0.6 })],
  [0.58, pose({ hip: 0.1, knee: 0.4, shoulder: 0.9, elbow: 0.4, spine: 0, split: 0.45, look: 0, point: 1, swing: 0.45, wide: 0.45, kick: -0.4 })],
  [0.8, pose({ hip: -0.04, knee: 0.25, shoulder: 1.7, elbow: 0.25, spine: -0.12, split: 0.25, look: -0.1, point: 0.8, swing: 0.25, kick: -0.2 })],
];
// A plain jump, from full speed up (-1) through weightless (0) to full speed down (1).
const JUMP: Frames = [
  [-1, pose({ hip: 0, knee: 0.04, shoulder: 3.0, elbow: 0.1, spine: -0.1, look: -0.2, point: 1 })],
  [-0.62, pose({ hip: 0.02, knee: 0.08, shoulder: 2.75, elbow: 0.2, spine: -0.08, split: 0.06, look: -0.15, point: 1, swing: 0.12, wide: 0.15 })],
  [-0.12, pose({ hip: 0.26, knee: 0.42, shoulder: 1.7, elbow: 0.45, spine: 0.0, split: 0.2, look: 0, point: 0.9, swing: 0.2, wide: 0.7, kick: 0.16 })],
  [0.35, pose({ hip: 0.24, knee: 0.34, shoulder: 0.95, elbow: 0.45, spine: 0.05, split: 0.14, look: 0.4, point: 0.5, swing: -0.1, wide: 0.6, kick: -0.08 })],
  [0.85, pose({ hip: 0.14, knee: 0.16, shoulder: 0.5, elbow: 0.3, spine: 0.06, split: 0.04, look: 0.4, point: 0.1, wide: 0.35 })],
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

export type Style = 'cork' | 'gainer';

/** The body with nothing held, this far round the first flip. */
export function flipMove(style: Style | undefined, back: boolean, round: number): Pose {
  const plain = back ? BACK : FRONT;
  return along(style === 'cork' ? (back ? CORK : BTWIST) : style === 'gainer' ? (back ? GAINER : WEBSTER) : plain, round);
}

/** A plain jump. `speed` is -1 leaving the bed, 0 at the top and 1 coming back to it. */
export const jumpMove = (speed: number): Pose => along(JUMP, speed);
