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

/** Where there is anything in a painting, as shares of it, and how far down it is solid all the way across from there. */
interface Extent { x: number; y: number; w: number; h: number; solid: number }
const CELL = 8; // px to a side that are looked at as one
const small = document.createElement('canvas'), smallInk = small.getContext('2d', { willReadFrequently: true })!;
function extentOf(t: HTMLCanvasElement): Extent {
  const w = small.width = Math.max(1, Math.ceil(t.width / CELL)), h = small.height = Math.max(1, Math.ceil(t.height / CELL));
  smallInk.imageSmoothingQuality = 'high';
  smallInk.drawImage(t, 0, 0, w, h);
  const { data } = smallInk.getImageData(0, 0, w, h);
  let [l, r, top, bottom, solid] = [w, -1, h, -1, h];
  for (let y = h - 1, whole = true; y >= 0; y--) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a) [l, r, top, bottom] = [Math.min(l, x), Math.max(r, x), y, Math.max(bottom, y)];
      whole &&= a === 255;
    }
    if (whole) solid = y;
  }
  // Looked at from so far off something thin can hide at the edges, so leave room for it.
  [l, r, top, bottom, solid] = [Math.max(0, l - 2), Math.min(w, r + 3), Math.max(0, top - 2), Math.min(h, bottom + 3), Math.min(h, solid + 2)];
  return r <= l ? { x: 0, y: 0, w: 1, h: 1, solid: 1 } : { x: l / w, y: top / h, w: (r - l) / w, h: (bottom - top) / h, solid: solid / h };
}

/**
 * A layer of scenery painted once for each time of day. Showing it takes one or two image copies,
 * however much detail is in it, so the phone stays cool and the picture smooth.
 */
export class Plate {
  private done: (HTMLCanvasElement | undefined)[] = [];
  private has: Extent[] = [];
  private blend: { t: HTMLCanvasElement; from: number; mix: number } | null = null; // between two times of day

  /** Size in px. `paint` gets a context whose origin is the top left corner. */
  constructor(readonly w: number, readonly h: number, private paint: (c: Ctx, p: Palette) => void, private grainy = false, private soft = false) {}

  forget(): void {
    this.done = [];
    this.blend = null;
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
      this.has[k] = extentOf(t);
    }
    return t;
  }

  /** From how far down, 0..1, nothing behind it can be seen. */
  solid({ from, mix }: Hour): number {
    this.at(from);
    if (mix > 0.004) this.at(from + 1);
    return mix > 0.004 ? Math.max(this.has[from].solid, this.has[from + 1].solid) : this.has[from].solid;
  }

  /** Only the part with something in it is copied, and nothing below `to`, where something else will cover it. */
  draw(c: Ctx, hour: Hour, x: number, y: number, w: number, h: number, to = Infinity): void {
    const a = c.globalAlpha;
    if (this.soft && hour.mix > 0.004 && hour.mix < 0.996) return this.copy(c, hour.from, x, y, w, h, to, this.between(hour));
    if (hour.mix < 0.996) this.copy(c, hour.from, x, y, w, h, to);
    if (hour.mix > 0.004) {
      c.globalAlpha = a * hour.mix;
      this.copy(c, hour.from + 1, x, y, w, h, to);
      c.globalAlpha = a;
    }
  }

  /** A small painting that is shown large is blended by itself first, and again only when it would look any different. */
  private between({ from, mix }: Hour): HTMLCanvasElement {
    const b = this.blend ??= { t: document.createElement('canvas'), from: -1, mix: 0 }, one = this.at(from), two = this.at(from + 1), { t } = b;
    if (b.from === from && Math.abs(b.mix - mix) < 1 / 40) return t;
    if (b.from < 0) [t.width, t.height] = [one.width, one.height];
    [b.from, b.mix] = [from, mix];
    const c = t.getContext('2d')!;
    c.globalCompositeOperation = 'copy';
    c.globalAlpha = 1 - mix;
    c.drawImage(one, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = mix;
    c.drawImage(two, 0, 0);
    return t;
  }

  private copy(c: Ctx, k: number, x: number, y: number, w: number, h: number, to: number, t = this.at(k)): void {
    const e = this.has[k], tall = Math.min(e.h, (to - y) / h - e.y);
    if (tall <= 0) return;
    if (e.w * tall > 0.95) c.drawImage(t, x, y, w, h);
    else c.drawImage(t, e.x * t.width, e.y * t.height, e.w * t.width, tall * t.height, x + e.x * w, y + e.y * h, e.w * w, tall * h);
  }
}
