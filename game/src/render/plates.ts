import { LAYERS, type Hour, type Palette } from './palette';

type Ctx = CanvasRenderingContext2D;

/** Print grain, painted into the scenery once instead of laid over every frame. */
const GRAIN = document.createElement('canvas');
{
  GRAIN.width = GRAIN.height = 192;
  const c = GRAIN.getContext('2d')!, d = c.createImageData(192, 192);
  for (let i = 0; i < d.data.length; i += 4) {
    d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() < 0.5 ? 0 : 255;
    d.data[i + 3] = Math.random() * 12;
  }
  c.putImageData(d, 0, 0);
}
export function grain(c: Ctx): void {
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = c.createPattern(GRAIN, 'repeat')!;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.restore();
}

/**
 * A layer of scenery painted once for each time of day. Showing it takes one or two image copies,
 * however much detail is in it, so the phone stays cool and the picture smooth.
 */
export class Plate {
  private done: (HTMLCanvasElement | undefined)[] = [];

  /** Size in px. `paint` gets a context whose origin is the top left corner. */
  constructor(readonly w: number, readonly h: number, private paint: (c: Ctx, p: Palette) => void, private grainy = false) {}

  forget(): void {
    this.done = [];
  }

  at(k: number): HTMLCanvasElement {
    let t = this.done[k];
    if (!t) {
      t = this.done[k] = document.createElement('canvas');
      t.width = Math.max(1, Math.ceil(this.w));
      t.height = Math.max(1, Math.ceil(this.h));
      const c = t.getContext('2d')!;
      this.paint(c, LAYERS[k].p);
      if (this.grainy) grain(c);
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
