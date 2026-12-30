import { BED, BODY, RIBBON } from './render/palette';
import type { Save } from './save';
import { ENTRIES } from './sim/book';

/** Things to wear and bounce on, earned only by playing. */
export interface Look<T> {
  id: string;
  name: string;
  need: string;
  got: (s: Save) => boolean;
  colors: Partial<T>;
}
export interface Outfit extends Look<typeof BODY> {
  trail?: [string, string];
}

const found = (s: Save) => ENTRIES.filter((e) => s.tricks[e.name]).length;
const landed = (...names: string[]) => (s: Save) => names.every((n) => s.tricks[n] > 0);

export const OUTFITS: Outfit[] = [
  { id: 'sunrise', name: 'Sunrise', need: '', got: () => true, colors: {} },
  { id: 'mint', name: 'Mint', need: 'Land 8 different tricks', got: (s) => found(s) >= 8,
    colors: { front: '#f3f7dc', frontFar: '#c3caa9', back: '#4fcf9f', backFar: '#2f8a69', shorts: '#4a2f5c', shortsFar: '#33203f', stripe: '#ff8a5c', band: '#ff8a5c' }, trail: ['#f3f7dc', '#4fcf9f'] },
  { id: 'dojo', name: 'Dojo', need: 'Land a kaboom and a cody', got: landed('Kaboom', 'Cody'),
    colors: { front: '#fffaf0', frontFar: '#d2ccbd', back: '#2b3558', backFar: '#1c2340', shorts: '#fffaf0', shortsFar: '#c9c3b4', stripe: '#d8433b', band: '#d8433b', shoe: '#f0a77c', shoeFar: '#b96f52', long: true, tail: false }, trail: ['#fffaf0', '#6b7fc4'] },
  { id: 'cola', name: 'Cola', need: 'Land a Coca-Cola', got: landed('Coca-Cola'),
    colors: { front: '#d3263a', frontFar: '#8f1826', back: '#fff6ea', backFar: '#cfc4b4', shorts: '#3a1a16', shortsFar: '#26100d', stripe: '#fff6ea', band: '#fff6ea', hair: '#2a1310', eye: '#2a1310' }, trail: ['#ff5a63', '#fff6ea'] },
  { id: 'lilac', name: 'Lilac', need: 'Jump 10 m high', got: (s) => s.best >= 10,
    colors: { front: '#f0e6ff', frontFar: '#bdb0d6', back: '#9a6bff', backFar: '#6a45bd', shorts: '#2a1f55', shortsFar: '#1c143b', stripe: '#ff9ac0', band: '#ff9ac0' }, trail: ['#f0e6ff', '#b794ff'] },
  { id: 'street', name: 'Street', need: 'Land 3 daily lines', got: (s) => s.lines >= 3,
    colors: { front: '#ffc061', frontFar: '#c98d3c', back: '#4c6a80', backFar: '#334a5c', shorts: '#3d4256', shortsFar: '#2a2e3d', stripe: '#fff3d6', band: '#fff3d6', long: true, tail: false }, trail: ['#ffc061', '#8fb4cc'] },
  { id: 'gold', name: 'Gold', need: 'Land a Frydolph', got: landed('Frydolph'),
    colors: { front: '#ffe597', frontFar: '#c9ad60', back: '#e08a1e', backFar: '#9d5d10', shorts: '#fff8e2', shortsFar: '#cdc3a4', stripe: '#c8501e', band: '#fff8e2', hair: '#5a2a18', eye: '#3a1a10', shoe: '#ffe597', shoeFar: '#c9ad60' }, trail: ['#ffe597', '#ffab3d'] },
  { id: 'star', name: 'Stardust', need: 'Jump 20 m high', got: (s) => s.best >= 20,
    colors: { front: '#d9f2ff', frontFar: '#9fbdd0', back: '#4a6dff', backFar: '#2f47b0', shorts: '#141c46', shortsFar: '#0d1230', stripe: '#ffe597', band: '#ffe597', hair: '#e8e2ff' }, trail: ['#d9f2ff', '#7f9bff'] },
];

export const BEDS: Look<typeof BED>[] = [
  { id: 'coral', name: 'Coral', need: '', got: () => true, colors: {} },
  { id: 'ocean', name: 'Ocean', need: 'Land 12 different tricks', got: (s) => found(s) >= 12,
    colors: { mat: '#11224a', under: '#27417a', pad: '#3f8cff', padFar: '#3374d6', padDark: '#2557a3', leg: '#7a93b8', legFar: '#4b6186' } },
  { id: 'plum', name: 'Plum', need: 'Land 6 tricks in a row', got: (s) => s.combo.length >= 6,
    colors: { mat: '#24153c', under: '#432a68', pad: '#a06bf0', padFar: '#8455cc', padDark: '#613a9c', leg: '#8a7ba6', legFar: '#5b4d78' } },
  { id: 'cream', name: 'Cream', need: 'Land 7 daily lines', got: (s) => s.lines >= 7,
    colors: { mat: '#2c3a3a', under: '#46585a', pad: '#fff0cf', padFar: '#e0cda6', padDark: '#b7a47e', leg: '#c98a5a', legFar: '#8a5d3e', light: '#e2493d', now: '#ff8a1f' } },
  { id: 'night', name: 'Night', need: 'Jump 15 m high', got: (s) => s.best >= 15,
    colors: { mat: '#0b1026', under: '#1c2550', pad: '#303d78', padFar: '#283366', padDark: '#1b2349', leg: '#66709e', legFar: '#434c78', mark: '#b9c6ff' } },
  { id: 'garden', name: 'Garden', need: 'Land 30 different tricks', got: (s) => found(s) >= 30,
    colors: { mat: '#10302c', under: '#23564c', pad: '#7ed492', padFar: '#66b479', padDark: '#46835a', leg: '#a8794f', legFar: '#735034' } },
];

const plain = { body: { ...BODY }, bed: { ...BED }, trail: [...RIBBON] };

/** Put the chosen colours on. Everything that draws reads them from the palette. */
export function wear(outfit: string, bed: string): void {
  const o = OUTFITS.find((l) => l.id === outfit) ?? OUTFITS[0], b = BEDS.find((l) => l.id === bed) ?? BEDS[0];
  Object.assign(BODY, plain.body, o.colors);
  Object.assign(BED, plain.bed, b.colors);
  RIBBON.splice(0, 2, ...(o.trail ?? plain.trail));
}

/** Looks earned that the player hasn't been told about. Marks them as told. */
export function newLooks(s: Save): string[] {
  const names: string[] = [];
  for (const l of [...OUTFITS, ...BEDS]) {
    if (l.need && l.got(s) && !s.looks.includes(l.id)) {
      s.looks.push(l.id);
      names.push(l.name);
    }
  }
  return names;
}
