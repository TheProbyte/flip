/** Every number that shapes how the game feels. The Feel lab in settings edits these live. */
export const DEFAULTS = {
  gravity: 5.9, // m/s², about 60% of real
  spin: 2.5, // rad/s in an open body at full lean
  tuckRatio: 3.2, // how many times faster a tuck spins (real bodies manage about 4.6)
  assist: 24, // degrees of hidden help lining up a landing
  bedTime: 1, // multiplier on how long the bed holds you

  minLean: 0.6, // the smallest swipe gives this share of a full lean, so a flip is always possible
  twistRate: 10.5, // rad/s while twisting
  poseSpeed: 17, // how fast the body changes shape, 1/s
  slideRange: 70, // css px of thumb travel for a full lean
  twistSlide: 34, // css px of travel in the air before it counts as a twist
  loadBuffer: 0.28, // s before touching down that a press already counts as loading

  stomped: 13, // landing error in degrees, per grade
  clean: 33,
  sketchy: 62,

  minHeight: 1.3, // m, the gentle idle bounce
  startHeight: 2.1, // also the least you come back with after a flop
  maxHeight: 26,
  push: 0.75, // m gained from a perfectly timed release
  pushPerFlip: 0.35, // extra m for each flip just landed
};

export type Tuning = typeof DEFAULTS;
