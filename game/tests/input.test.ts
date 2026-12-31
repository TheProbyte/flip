import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../src/input';

/** The stage with nothing on it but its listeners, 400 wide. */
const stage = () => {
  const on: Record<string, (e: object) => void> = {};
  const input = new Input({ addEventListener: (t: string, f: (e: object) => void) => { on[t] = f; }, setPointerCapture: () => {} } as unknown as HTMLElement);
  input.twoHands = () => true;
  let flying = false, time = 0;
  input.flying = () => flying;
  const send = (type: string) => (id: number, x: number, y = 600) => on[type]({ pointerId: id, clientX: x, clientY: y, timeStamp: (time += 16) });
  return { input, down: send('pointerdown'), move: send('pointermove'), up: send('pointerup'), fly: (v: boolean) => { flying = v; } };
};

describe('touches', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('innerWidth', 400);
    vi.stubGlobal('window', { setTimeout });
    vi.stubGlobal('addEventListener', () => {});
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('a tap on the other side in the air is a kick, not a hold', () => {
    const s = stage();
    s.down(1, 320); s.up(1, 320);
    s.fly(true);
    s.down(2, 80); s.up(2, 80);
    expect([s.input.state.taps, s.input.state.down, s.input.state.presses]).toEqual([1, false, 1]);
  });

  it('with the last touch on the left, both thumbs going down in the air still count, and the right one swipes', () => {
    for (const [first, second] of [[320, 80], [80, 320]]) {
      const s = stage();
      s.down(9, 80); s.up(9, 80);
      s.fly(true);
      s.down(1, first); s.down(2, second);
      expect([first, s.input.state.down, s.input.state.second]).toEqual([first, true, true]);
      const right = first === 320 ? 1 : 2;
      for (let x = 320; x >= 250; x -= 10) s.move(right, x);
      expect([first, s.input.state.down, s.input.state.second, s.input.state.dx]).toEqual([first, true, true, -70]);
      s.up(1, 0); s.up(2, 0);
      expect([s.input.state.down, s.input.state.second]).toEqual([false, false]);
    }
  });

  it('a lone thumb that changed sides holds and swipes all the same', () => {
    const s = stage();
    s.down(9, 80); s.up(9, 80);
    s.fly(true);
    s.down(1, 320);
    vi.advanceTimersByTime(200);
    expect(s.input.state.down).toBe(true);
    s.move(1, 250);
    expect(s.input.state.dx).toBe(-70);
  });
});
