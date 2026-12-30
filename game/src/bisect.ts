// Temporary: switches parts of the picture off to find what crashes the test phone.
import { Plate } from './render/plates';
export function bisect(scene: any): void {
  const v = String(import.meta.env.VITE_OFF ?? ''), b = scene.backdrop;
  const no = () => {};
  const clear = (c: any, view: any, p: any) => { c.fillStyle = p.sky[1]; c.fillRect(0, 0, view.w, view.h); };
  const parts = ['sky', 'lake', 'bloom', 'birds', 'drawClouds', 'balloons', 'cloudSea'];
  const only = (...keep: string[]) => { for (const k of parts) if (!keep.includes(k)) b[k] = k === 'sky' ? clear : no; };
  if (v === 'blankplates') (Plate.prototype as any).at = function () { return (this.z ??= Object.assign(document.createElement('canvas'), { width: 8, height: 8 })); };
  if (v === 'flatsky') b.sky = clear;
  if (v === 'fewstops') {
    const o = CanvasGradient.prototype.addColorStop; let n = 0;
    const m = CanvasRenderingContext2D.prototype.createLinearGradient;
    const count = new WeakMap<object, number>();
    CanvasRenderingContext2D.prototype.createLinearGradient = function (...a) { n = 0; return m.apply(this, a); };
    CanvasGradient.prototype.addColorStop = function (...a) { count.set(this, (count.get(this) ?? 0) + 1); if (count.get(this)! <= 7) o.apply(this, a); };
  }
  if (v === 'onlysky') { only('sky'); (Plate.prototype as any).draw = no; b.prepare = no; }
  if (v === 'onlyhills') only();
  if (v === 'onlylake') { only('lake'); }
  if (v === 'onlybloom') { only('bloom'); }
  if (v === 'onlyclouds') { only('drawClouds'); }
  if (v === 'noblend') Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalCompositeOperation', { set() {}, get() { return 'source-over'; } });
}
