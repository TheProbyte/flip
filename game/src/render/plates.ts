import { LAYERS, type Palette } from './palette';

type Ctx = CanvasRenderingContext2D;

/** Which two times of day we are between, and how far. */
export interface Hour { from: number; mix: number }
export function hourAt(altitude: number): Hour {
  let i = 0;
  while (i < LAYERS.length - 2 && altitude > LAYERS[i + 1].at) i++;
  return { from: i, mix: Math.max(0, Math.min(1, (altitude - LAYERS[i].at) / (LAYERS[i + 1].at - LAYERS[i].at))) };
}

/**
 * A layer of scenery painted once for each time of day. Showing it takes one or two image copies,
 * however much detail is in it, so the phone stays cool and the picture smooth.
 */
export class Plate {
  private done: (HTMLCanvasElement | undefined)[] = [];

  /** Size in px. `paint` gets a context whose origin is the top left corner. */
  constructor(readonly w: number, readonly h: number, private paint: (c: Ctx, p: Palette) => void) {}

  at(k: number): HTMLCanvasElement {
    let t = this.done[k];
    if (!t) {
      t = this.done[k] = document.createElement('canvas');
      t.width = Math.max(1, Math.ceil(this.w));
      t.height = Math.max(1, Math.ceil(this.h));
      this.paint(t.getContext('2d')!, LAYERS[k].p);
    }
    return t;
  }

  draw(c: Ctx, hour: Hour, x: number, y: number, w: number, h: number): void {
    const a = c.globalAlpha;
    if (hour.mix < 0.996) c.drawImage(this.at(hour.from), x, y, w, h);
    if (hour.mix > 0.004) {
      c.globalAlpha = a * hour.mix;
      c.drawImage(this.at(hour.from + 1), x, y, w, h);
      c.globalAlpha = a;
    }
  }
}
