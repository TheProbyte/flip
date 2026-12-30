// Temporary: switches parts of the picture off to find what crashes the test phone.
export function bisect(scene: any): void {
  const v = String(import.meta.env.VITE_OFF ?? ''), b = scene.backdrop, no = () => {};
  if (v === 'light') b.shine = no;
  if (v === 'lake') b.lake = no;
  if (v === 'figure') scene.figure.draw = no;
  if (v === 'small') scene.drawMotes = scene.drawPetals = scene.trail = b.balloons = b.birds = no;
  if (v === 'noblend') Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalCompositeOperation', { set() {}, get() { return 'source-over'; } });
}
