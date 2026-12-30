import type { Controls } from './sim/trampoline';

interface Touch { id: number; x: number; y: number; startX: number; startY: number }

/**
 * One thumb anywhere on the stage does everything. The other thumb, on the opposite side of the screen, is an extra:
 * held during a throw it goes sideways, tapped in the air it kicks. Space holds, the arrow keys hold with a full swipe that way, Shift is the
 * second finger.
 */
export class Input {
  readonly state: Required<Controls> = { down: false, dx: 0, dy: 0, second: false, taps: 0 };
  onFirstTouch: () => void = () => {};
  onSecond: () => void = () => {};
  /** Set once two fingers have been used, and while in the air: then a tap on the opposite side from the thumb's place is the other one. */
  twoHands: () => boolean = () => false;
  flying: () => boolean = () => false;
  private main: Touch | null = null;
  private other: Touch | null = null;
  private home = -1; // where the thumb last went down
  private keys = new Set<string>();

  constructor(el: HTMLElement) {
    el.addEventListener('pointerdown', (e) => {
      this.onFirstTouch();
      const t = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY };
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      const far = this.home >= 0 && (t.x - this.home) * this.otherSide > innerWidth * 0.24;
      if (this.main || (far && this.twoHands() && this.flying())) {
        if (this.other) return;
        this.other = t;
        this.state.second = true;
        this.state.taps++;
        this.onSecond();
        return;
      }
      this.main = t;
      this.home = t.x;
      this.state.down = true;
      this.state.dx = this.state.dy = 0;
    });
    el.addEventListener('pointermove', (e) => {
      const { main, other } = this, t = e.pointerId === main?.id ? main : e.pointerId === other?.id ? other : null;
      if (!t) return;
      t.x = e.clientX;
      t.y = e.clientY;
      // Two fingers came down together and it is the second that swipes: that one is the thumb.
      if (main && t === other && went(main) < 12 && went(other) > 20) [this.main, this.other, this.home] = [other, main, other.startX];
      if (!this.main) return;
      this.state.dx = this.main.x - this.main.startX;
      this.state.dy = this.main.y - this.main.startY;
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      el.addEventListener(end, (e) => {
        if (e.pointerId === this.other?.id) {
          this.other = null;
          this.state.second = false;
        } else if (e.pointerId === this.main?.id) {
          this.main = null;
          this.state.down = false;
        }
      });
    }
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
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
    this.main = this.other = null;
    this.keys.clear();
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
