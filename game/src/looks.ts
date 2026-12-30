import type { HairStyle } from './render/hair';
import { BED, BODY, mixColor, RIBBON } from './render/palette';
import type { Save } from './save';
import { ENTRIES } from './sim/book';

/** Everything about how the jumper looks, one choice per part. Colours are hex. */
export interface Fit {
  skin: string;
  build: 'slim' | 'medium' | 'strong';
  shape: typeof BODY.shape;
  beard: typeof BODY.beard;
  hair: HairStyle;
  hairColor: string;
  face: typeof BODY.face;
  hat: typeof BODY.hatStyle;
  hatColor: string;
  top: typeof BODY.top;
  front: string;
  back: string;
  legs: typeof BODY.bottoms;
  legsColor: string;
  feet: typeof BODY.feet;
  feetColor: string;
  hands: typeof BODY.hands;
  trim: string;
}

const found = (s: Save) => ENTRIES.filter((e) => s.tricks[e.name]).length;
const landed = (...names: string[]) => (s: Save) => names.every((n) => s.tricks[n] > 0);

/** Something earned only by playing. */
export interface Look {
  id: string;
  name: string;
  need?: string;
  got?: (s: Save) => boolean;
}
export const owns = (l: Look, s: Save): boolean => !l.got || l.got(s);

type StyleKey = 'build' | 'shape' | 'beard' | 'hair' | 'face' | 'hat' | 'top' | 'legs' | 'feet' | 'hands';
type ColorKey = 'skin' | 'hairColor' | 'hatColor' | 'front' | 'back' | 'legsColor' | 'feetColor' | 'trim';
export interface Part {
  title: string;
  style?: StyleKey;
  view: 'head' | 'body' | 'top' | 'legs' | 'feet'; // what its pictures show
  options: Look[];
  colors: { key: ColorKey; name: string; from: string[] }[];
}

const SKINS = [
  '#ffe4d1', '#ffd3b5', '#f6c19c', '#f0a77c', '#de9468', '#c67f52', '#a9683f',
  '#f3cfa4', '#e0b07c', '#c08a58', '#93532f', '#784327', '#5b3220', '#432519',
];
const HAIRS = ['#12202f', '#2f1c16', '#5a3420', '#8a5230', '#c98b45', '#f0cf86', '#e9e6f2', '#b5442c', '#ff8fb8', '#8f6bff', '#3aa6d8', '#4fcf9f', '#6b6f80', '#7a1f3d'];
const CLOTHES = [
  '#fff3d6', '#ffffff', '#b9bfcc', '#5d6478', '#262a3a', '#ffc55c', '#ff8a4c', '#ff5d4d', '#c4263c', '#ff8fb4',
  '#b06bff', '#6a45bd', '#3f7bff', '#1d4f63', '#38b6c9', '#4fcf9f', '#2f8a4f', '#b8d65c', '#8a5a38', '#4a2f5c', '#a9d8f5',
];

export const PARTS: Part[] = [
  { title: 'Body', style: 'shape', view: 'body', colors: [{ key: 'skin', name: 'Skin', from: SKINS }], options: [
    { id: 'broad', name: 'Broad' }, { id: 'even', name: 'Straight' }, { id: 'curvy', name: 'Curvy' },
  ] },
  { title: 'Build', style: 'build', view: 'body', colors: [], options: [
    { id: 'slim', name: 'Slim' }, { id: 'medium', name: 'Medium' }, { id: 'strong', name: 'Strong' },
  ] },
  { title: 'Hair', style: 'hair', view: 'head', colors: [{ key: 'hairColor', name: 'Hair colour', from: HAIRS }], options: [
    { id: 'short', name: 'Short' }, { id: 'buzz', name: 'Buzz' }, { id: 'fade', name: 'Fade' }, { id: 'crop', name: 'Textured crop' }, { id: 'quiff', name: 'Quiff' },
    { id: 'slick', name: 'Slicked back' }, { id: 'curtains', name: 'Curtains' }, { id: 'flow', name: 'Flow' }, { id: 'mullet', name: 'Mullet' }, { id: 'topknot', name: 'Top knot' },
    { id: 'curltop', name: 'Curly top' }, { id: 'curls', name: 'Curls' }, { id: 'afro', name: 'Afro' }, { id: 'puff', name: 'High puff' },
    { id: 'loctop', name: 'Short locs' }, { id: 'locs', name: 'Locs' }, { id: 'rows', name: 'Cornrows' }, { id: 'braids', name: 'Braids' },
    { id: 'tail', name: 'Ponytail' }, { id: 'pigtails', name: 'Pigtails' }, { id: 'bob', name: 'Bob' }, { id: 'wolf', name: 'Wolf cut' }, { id: 'long', name: 'Long' }, { id: 'sideswept', name: 'Side shave' },
    { id: 'bun', name: 'Bun' }, { id: 'buns', name: 'Space buns' }, { id: 'spiky', name: 'Spiky' }, { id: 'mohawk', name: 'Mohawk' },
  ] },
  { title: 'Beard', style: 'beard', view: 'head', colors: [{ key: 'hairColor', name: 'Hair colour', from: HAIRS }], options: [
    { id: 'none', name: 'None' }, { id: 'stubble', name: 'Stubble' }, { id: 'tache', name: 'Moustache' }, { id: 'full', name: 'Beard' },
  ] },
  { title: 'Face', style: 'face', view: 'head', colors: [], options: [
    { id: 'none', name: 'Plain' }, { id: 'freckles', name: 'Freckles' }, { id: 'glasses', name: 'Glasses' },
    { id: 'shades', name: 'Shades', need: 'Land a Coca-Cola', got: landed('Coca-Cola') },
  ] },
  { title: 'Headwear', style: 'hat', view: 'head', colors: [{ key: 'hatColor', name: 'Headwear colour', from: CLOTHES }], options: [
    { id: 'none', name: 'None' }, { id: 'band', name: 'Headband' }, { id: 'cap', name: 'Cap' }, { id: 'back', name: 'Cap, turned' }, { id: 'beanie', name: 'Beanie' },
    { id: 'phones', name: 'Headphones', need: 'Land 8 different tricks', got: (s) => found(s) >= 8 },
    { id: 'ninja', name: 'Tied band', need: 'Jump 10 m high', got: (s) => s.best >= 10 },
    { id: 'ears', name: 'Cat ears', need: 'Land 3 daily lines', got: (s) => s.lines >= 3 },
    { id: 'crown', name: 'Crown', need: 'Land a Frydolph', got: landed('Frydolph') },
  ] },
  { title: 'Top', style: 'top', view: 'top', colors: [{ key: 'front', name: 'Front', from: CLOTHES }, { key: 'back', name: 'Back and sleeves', from: CLOTHES }], options: [
    { id: 'tank', name: 'Tank' }, { id: 'tee', name: 'T-shirt' }, { id: 'long', name: 'Long sleeves' }, { id: 'hoodie', name: 'Hoodie' },
    { id: 'gi', name: 'Gi', need: 'Land a kaboom and a cody', got: landed('Kaboom', 'Cody') },
  ] },
  { title: 'Bottoms', style: 'legs', view: 'legs', colors: [{ key: 'legsColor', name: 'Bottoms colour', from: CLOTHES }], options: [
    { id: 'shorts', name: 'Shorts' }, { id: 'joggers', name: 'Joggers' }, { id: 'loose', name: 'Loose' }, { id: 'tights', name: 'Tights' },
  ] },
  { title: 'Shoes', style: 'feet', view: 'feet', colors: [{ key: 'feetColor', name: 'Shoe colour', from: CLOTHES }], options: [
    { id: 'shoes', name: 'Low' }, { id: 'high', name: 'High-tops' }, { id: 'socks', name: 'Long socks' }, { id: 'bare', name: 'Barefoot' },
  ] },
  { title: 'Hands', style: 'hands', view: 'top', colors: [], options: [
    { id: 'none', name: 'Bare' }, { id: 'bands', name: 'Wristbands' }, { id: 'gloves', name: 'Gloves' },
    { id: 'wraps', name: 'Wraps', need: 'Land a B-twist', got: landed('B-twist') },
  ] },
  { title: 'Trim', view: 'body', options: [], colors: [{ key: 'trim', name: 'Stripes, soles and belt', from: CLOTHES }] },
];

const base: Fit = {
  skin: '#f0a77c', build: 'medium', shape: 'even', beard: 'none', hair: 'tail', hairColor: '#12202f', face: 'none', hat: 'band', hatColor: '#ffb14a',
  top: 'tank', front: '#fff3d6', back: '#ff5d4d', legs: 'shorts', legsColor: '#1d4f63', feet: 'shoes', feetColor: '#fff3d6', hands: 'bands', trim: '#ffb14a',
};
export const freshFit = (): Fit => ({ ...base });

/** Whole outfits to start from. They change the clothes and leave the person alone. */
export type Clothes = Omit<Fit, 'skin' | 'build' | 'shape' | 'beard' | 'hair' | 'hairColor' | 'face'>;
export const clothesOf = ({ skin, build, shape, beard, hair, hairColor, face, ...clothes }: Fit): Clothes => clothes;
const set = (name: string, c: Partial<Clothes>) => ({ id: name.toLowerCase(), name, clothes: { ...clothesOf(base), ...c } });
export const SETS: { id: string; name: string; clothes: Clothes }[] = [
  set('Sunrise', {}),
  set('Mint', { front: '#f3f7dc', back: '#4fcf9f', legsColor: '#4a2f5c', trim: '#ff8a5c', hatColor: '#ff8a5c', hat: 'cap' }),
  set('Dojo', { front: '#fffaf0', back: '#2b3558', legsColor: '#fffaf0', trim: '#d8433b', hatColor: '#d8433b', legs: 'loose', feet: 'bare', hands: 'none' }),
  set('Cola', { front: '#d3263a', back: '#fff6ea', legsColor: '#3a1a16', trim: '#fff6ea', hatColor: '#fff6ea', top: 'tee', feet: 'socks' }),
  set('Lilac', { front: '#f0e6ff', back: '#9a6bff', legsColor: '#2a1f55', trim: '#ff9ac0', hatColor: '#ff9ac0', top: 'long', legs: 'tights', hat: 'none' }),
  set('Street', { front: '#ffc061', back: '#4c6a80', legsColor: '#3d4256', trim: '#fff3d6', hatColor: '#4c6a80', top: 'hoodie', legs: 'joggers', feet: 'high', hat: 'beanie', hands: 'none' }),
  set('Gold', { front: '#ffe597', back: '#e08a1e', legsColor: '#fff8e2', trim: '#c8501e', hatColor: '#fff8e2', feetColor: '#ffe597' }),
  set('Stardust', { front: '#d9f2ff', back: '#4a6dff', legsColor: '#141c46', trim: '#ffe597', hatColor: '#ffe597', legs: 'joggers', feet: 'high' }),
];

export interface Bed extends Look { colors: Partial<typeof BED> }
export const BEDS: Bed[] = [
  { id: 'coral', name: 'Coral', colors: {} },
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

const plainBed = { ...BED };
const WIDTH = { slim: 0.9, medium: 1, strong: 1.14 };

/** Put the chosen look on. Everything that draws reads it from the palette. */
export function wear(f: Fit, bed: string): void {
  const far = (c: string) => mixColor(c, '#2b1a3f', 0.26);
  Object.assign(BODY, {
    skin: f.skin, skinFar: mixColor(f.skin, '#661b13', 0.4), build: WIDTH[f.build], shape: f.shape, beard: f.beard,
    hairStyle: f.hair, hair: f.hairColor, face: f.face, hatStyle: f.hat, hat: f.hatColor,
    top: f.top, front: f.front, frontFar: far(f.front), back: f.back, backFar: far(f.back),
    bottoms: f.legs, legs: f.legsColor, legsFar: far(f.legsColor), feet: f.feet, shoe: f.feetColor, shoeFar: far(f.feetColor),
    hands: f.hands, stripe: f.trim,
  });
  Object.assign(BED, plainBed, (BEDS.find((l) => l.id === bed) ?? BEDS[0]).colors);
  RIBBON.splice(0, 2, mixColor(f.front, '#ffffff', 0.15), mixColor(f.back, '#ffffff', 0.22));
}

const EARNED: Look[] = [...PARTS.flatMap((p) => p.options), ...BEDS].filter((l) => l.need);

/** Looks earned that the player hasn't been told about. Marks them as told. */
export function newLooks(s: Save): string[] {
  const names: string[] = [];
  for (const l of EARNED) {
    if (owns(l, s) && !s.looks.includes(l.id)) {
      s.looks.push(l.id);
      names.push(l.name);
    }
  }
  return names;
}

/** A whole new person out of what the player owns, in colours that sit together. */
export function surprise(s: Save): Fit {
  const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
  const fit = { ...base, ...pick(SETS).clothes };
  for (const p of PARTS) if (p.style) (fit as Record<string, string>)[p.style] = pick(p.options.filter((o) => owns(o, s))).id;
  fit.skin = pick(SKINS);
  fit.hairColor = pick(HAIRS);
  return fit;
}
