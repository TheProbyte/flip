import type { Controls } from './sim/trampoline';

interface Touch { id: number; x: number; y: number; startX: number; startY: number; moved: number } // moved: ms, when it last did

/** ms a lone touch on the other side can last and still be a tap. Longer, or moving, and it is simply the thumb. */
const TAP = 180;

/**
 * One thumb anywhere on the stage does everything. The other thumb, on the opposite side of the screen, is an extra:
 * held during a throw it goes sideways, tapped in the air it kicks. Space holds, the arrow keys hold with a full swipe that way, Shift is the
 * second finger.
 */
export class Input {
  readonly state: Required<Controls> = { down: false, dx: 0, dy: 0, second: false, taps: 0, presses: 0 };
  onFirstTouch: () => void = () => {};
  onSecond: () => void = () => {};
  /** Set once two fingers have been used, and while in the air: then a tap on the opposite side from the thumb's place is the other one. */
  twoHands: () => boolean = () => false;
  flying: () => boolean = () => false;
  private main: Touch | null = null;
  private other: Touch | null = null;
  private maybe: Touch | null = null; // on the other side with no thumb down: a kick if it is quick
  private timer = 0;
  private home = -1; // where the thumb last went down
  private keys = new Set<string>();
  private queue: Required<Controls>[] = []; // every change since the last step, so a flick that fits between two frames still counts

  constructor(el: HTMLElement) {
    el.addEventListener('pointerdown', (e) => {
      this.onFirstTouch();
      const t = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: 0 };
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      const far = this.home >= 0 && (t.x - this.home) * this.otherSide > innerWidth * 0.24;
      if (this.maybe) this.lead(this.maybe); // two down at once is a hold with both, not a tap: neither may be lost
      if (this.main) {
        if (this.other) return;
        this.other = t;
        this.state.second = true;
        this.state.taps++;
        this.note();
        this.onSecond();
      } else if (far && this.twoHands() && this.flying()) {
        this.maybe = t;
        this.timer = window.setTimeout(() => this.maybe && this.lead(this.maybe), TAP);
      } else this.lead(t);
    });
    el.addEventListener('pointermove', (e) => {
      const t = [this.main, this.other, this.maybe].find((q) => q?.id === e.pointerId);
      if (!t) return;
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 1.5) t.moved = e.timeStamp;
      t.x = e.clientX;
      t.y = e.clientY;
      if (t === this.maybe && went(t) > 9) this.lead(t);
      if (t === this.other) {
        const { main } = this;
        // The finger that swipes is the thumb: when both came down together, or the first one has stopped or gone.
        if (!main ? went(t) > 12 : went(t) > 20 && (went(main) < 12 || e.timeStamp - main.moved > 150)) {
          this.other = main;
          this.lead(t);
          this.state.second = !!main;
        }
      }
      if (!this.main) return;
      this.state.dx = this.main.x - this.main.startX;
      this.state.dy = this.main.y - this.main.startY;
      this.note();
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      el.addEventListener(end, (e) => {
        if (e.pointerId === this.other?.id) {
          this.other = null;
          this.state.second = false;
        } else if (e.pointerId === this.main?.id) {
          this.main = null;
          this.state.down = false;
          // The other finger may be next to swipe. Measure it from where it is now.
          if (this.other) [this.other.startX, this.other.startY] = [this.other.x, this.other.y];
        } else if (e.pointerId === this.maybe?.id) {
          clearTimeout(this.timer);
          this.maybe = null;
          this.state.taps++;
          this.onSecond();
        } else return;
        this.note();
      });
    }
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
  }

  /** The controls for the next physics step: each change in turn, then however things are now. */
  next(): Controls {
    return this.queue.shift() ?? this.state;
  }

  private note(): void {
    this.queue.push({ ...this.state });
    if (this.queue.length > 12) this.queue.shift();
  }

  /** This touch is the thumb now. */
  private lead(t: Touch): void {
    clearTimeout(this.timer);
    this.maybe = null;
    this.main = t;
    this.home = t.startX;
    this.state.down = true;
    this.state.presses++;
    this.state.dx = t.x - t.startX;
    this.state.dy = t.y - t.startY;
    this.note();
  }

  /** Where on the screen the thumb went down, while it is down. */
  get origin(): { x: number; y: number } | null {
    return this.main && { x: this.main.startX, y: this.main.startY };
  }

  /** The side of the screen for the other thumb: 1 right, -1 left. It is wherever the first one isn't. */
  get otherSide(): number {
    return (this.home < 0 ? innerWidth : this.home) > innerWidth / 2 ? -1 : 1;
  }

  release(): void {
    clearTimeout(this.timer);
    this.main = this.other = this.maybe = null;
    this.keys.clear();
    this.queue = [];
    this.state.down = this.state.second = false;
  }

  private key(e: KeyboardEvent, on: boolean): void {
    if (e.key === 'Shift') {
      if (on && !this.state.second) this.state.taps++;
      this.state.second = on;
      return;
    }
    if (!['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) return;
    if (document.querySelector('.panel:not([hidden])')) return;
    if (on) {
      this.onFirstTouch();
      this.keys.add(e.code);
    } else this.keys.delete(e.code);
    this.state.down = this.keys.size > 0;
    if (!this.state.down) return;
    this.state.dx = 70 * (+this.keys.has('ArrowRight') - +this.keys.has('ArrowLeft'));
    this.state.dy = 70 * (+this.keys.has('ArrowDown') - +this.keys.has('ArrowUp'));
  }
}

const went = (t: Touch): number => Math.hypot(t.x - t.startX, t.y - t.startY);
