/** Every number that shapes how the game feels. The Feel lab in settings edits these live. */
export const DEFAULTS = {
  gravity: 5.9, // m/s², about 60% of real
  spin: 2.1, // rad/s in an open body at full lean, the same at every height; low jumps need a tuck
  tuckRatio: 3.2, // how many times faster a tuck spins (real bodies manage about 4.6)
  whip: 0.2, // how much more spin a fast, perfectly timed swipe throws
  trade: 0.95, // the most extra spin that giving up height can add, as a share of the usual
  assist: 24, // how much an open body can stretch or hurry its last turn to land on its feet
  bedTime: 1, // multiplier on how long the bed holds you

  minLean: 0.5, // the smallest flip swipe gives this share of a full lean
  dropSwipe: 0.42, // swipes shorter than this share of a full one drop to the back or front
  twistRate: 17.5, // rad/s twisting with the thumb slid right across; a small slide twists slowly
  poseSpeed: 17, // how fast the body changes shape, 1/s
  slideRange: 70, // css px of thumb travel for a full lean
  twistSlide: 34, // css px of travel in the air before it counts as a twist or a pike
  loadBuffer: 0.55, // s before touching down that a swipe starts to mean the next throw. Before that it is about this jump

  stomped: 13, // landing error in degrees, per grade
  clean: 33,
  sketchy: 55, // beyond this, close to flat is a back or front drop and the rest is a flop
  drop: 34, // how far from flat a meant drop can be
  flat: 17, // the same after a flip, where landing flat should take some doing
  flatSpin: 0.94, // share of the usual spin when flipping up off the back or stomach

  minHeight: 1.3, // m, the gentle idle bounce
  startHeight: 2.1, // where a new game starts, and the least you come back with after a flop
  recoverHeight: 3.2, // the most you come back with, so a flop costs you the climb
  flipLift: 0.2, // share of that a flip gets with an ordinary swipe, so flipping holds your height
  flipHeight: 2.5, // a flip always gets at least this much room
  lowSpin: 0.9, // share of a flip an open body can turn in a low jump
  soak: 0.42, // height kept when the bounce is soaked up
  lowHeight: 2.3, // and the least it leaves
  maxHeight: 26,
  sweetSpot: 0.57, // where in the bounce to let go: 0 touch, 0.5 lowest, 1 take-off
  perfect: 0.115, // how far either side of that is perfect
  push: 0.5, // m gained from a perfectly timed release
  pushPerPerfect: 0.07, // extra m for each perfect in a row, up to five
  pushPerFlip: 0.27, // extra m for each flip just landed
};

export type Tuning = typeof DEFAULTS;
