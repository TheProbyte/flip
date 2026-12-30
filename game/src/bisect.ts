// Temporary: switches parts of the picture off to find what crashes the test phone.
import { Plate } from './render/plates';
export function bisect(scene: any): void {
  const off = String(import.meta.env.VITE_OFF ?? '').split(',');
  const no = () => {};
  const has = (k: string) => off.includes(k);
  if (has('plates')) (Plate.prototype as any).draw = no;
  if (has('light')) scene.backdrop.shine = scene.backdrop.bloom = no;
  if (has('lake')) scene.backdrop.lake = no;
  if (has('lawn')) scene.lawn = no;
  if (has('figure')) scene.figure.draw = no;
  if (has('small')) scene.drawMotes = scene.drawPetals = scene.trail = scene.backdrop.balloons = scene.backdrop.birds = no;
  if (has('bed')) scene.bed = scene.bedFront = no;
  if (has('backdrop')) scene.backdrop.draw = no;
  if (has('css')) document.head.append(Object.assign(document.createElement('style'), { textContent: '*{animation:none!important;text-shadow:none!important;perspective:none!important;transition:none!important}#grain{display:none!important}' }));
}
