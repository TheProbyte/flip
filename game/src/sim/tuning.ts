/** Every number that shapes how the game feels. The Feel lab in settings edits these live. */
export const DEFAULTS = {
  gravity: 5.9, // m/s², about 60% of real
  spin: 2.1, // rad/s in an open body at full lean; low jumps need a tuck, high ones have room for a layout
  longFlight: 2, // s; flights longer than this start with a slower spin, so big air stays controllable
  tuckRatio: 3.2, // how many times faster a tuck spins (real bodies manage about 4.6)
  assist: 24, // degrees of hidden help lining up a landing
  bedTime: 1, // multiplier on how long the bed holds you

  minLean: 0.6, // the smallest swipe gives this share of a full lean, so a flip is always possible
  dropSwipe: 0.42, // swipes shorter than this share of a full one drop to the back or front
  twistRate: 10.5, // rad/s while twisting
  poseSpeed: 17, // how fast the body changes shape, 1/s
  slideRange: 70, // css px of thumb travel for a full lean
  twistSlide: 34, // css px of travel in the air before it counts as a twist or a pike
  loadBuffer: 0.5, // s before touching down that a press already counts as getting ready

  stomped: 13, // landing error in degrees, per grade
  clean: 33,
  sketchy: 55, // beyond this, close to flat is a back or front drop and the rest is a flop
  drop: 34, // how far from flat a meant drop can be
  flat: 17, // the same after a flip, where landing flat should take some doing
  flatSpin: 0.78, // share of the usual spin when flipping up off the back or stomach

  minHeight: 1.3, // m, the gentle idle bounce
  startHeight: 2.1, // also the least you come back with after a flop
  maxHeight: 26,
  sweetSpot: 0.57, // where in the bounce to let go: 0 touch, 0.5 lowest, 1 take-off
  perfect: 0.115, // how far either side of that is perfect
  push: 0.5, // m gained from a perfectly timed release
  pushPerPerfect: 0.07, // extra m for each perfect in a row, up to five
  pushPerFlip: 0.27, // extra m for each flip just landed
};

export type Tuning = typeof DEFAULTS;
