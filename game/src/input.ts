import type { Controls } from './sim/trampoline';

/** One thumb anywhere on the stage. Space holds; the arrow keys hold with a full swipe that way. */
export class Input {
  readonly state: Controls = { down: false, dx: 0, dy: 0 };
  onFirstTouch: () => void = () => {};
  private pointer: number | null = null;
  private startX = 0;
  private startY = 0;
  private keys = new Set<string>();

  constructor(el: HTMLElement) {
    el.addEventListener('pointerdown', (e) => {
      this.onFirstTouch();
      if (this.pointer !== null) return;
      this.pointer = e.pointerId;
      this.startX = e.clientX;
      this.startY = e.clientY;
      this.state.down = true;
      this.state.dx = this.state.dy = 0;
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointer) return;
      this.state.dx = e.clientX - this.startX;
      this.state.dy = e.clientY - this.startY;
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      el.addEventListener(end, (e) => {
        if (e.pointerId === this.pointer) this.release();
      });
    }
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
  }

  release(): void {
    this.pointer = null;
    this.keys.clear();
    this.state.down = false;
  }

  private key(e: KeyboardEvent, on: boolean): void {
    if (!['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) return;
    if (document.querySelector('#settings:not([hidden])')) return;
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
