import { PLACES, type Place } from './asks';
import type { HairStyle } from './render/hair';
import { BED, BODY, mixColor, RIBBON, TRACK, TRAIL, WALL } from './render/palette';
import { goTo, SCENE } from './render/scenery';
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
  face: string;
  hat: string;
  hatColor: string;
  top: string;
  front: string;
  back: string;
  print: string;
  legs: string;
  legsColor: string;
  legsPrint: string;
  feet: string;
  feetColor: string;
  hands: string;
  extra: string;
  extraColor: string;
  trim: string;
}

const found = (s: Save) => ENTRIES.filter((e) => s.tricks[e.name]).length;
const landed = (...names: string[]) => (s: Save) => names.every((n) => s.tricks[n] > 0);

/** Something to wear or play on. Free, or earned by one feat, or a gift: unlocked by landing combos, for `cost` points. */
export interface Look {
  id: string;
  name: string;
  need?: string;
  got?: (s: Save) => boolean;
  gift?: string; // its name in the save
  cost?: number;
}
export type Kind = 'fit' | 'scene' | 'bed' | 'track' | 'trail' | 'set' | 'cloth';

type StyleKey = 'build' | 'shape' | 'beard' | 'hair' | 'face' | 'hat' | 'top' | 'print' | 'legs' | 'legsPrint' | 'feet' | 'hands' | 'extra';
type ColorKey = 'skin' | 'hairColor' | 'hatColor' | 'front' | 'back' | 'legsColor' | 'feetColor' | 'extraColor' | 'trim';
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
const HAIRS = ['#12202f', '#2f1c16', '#5a3420', '#8a5230', '#c98b45', '#f0cf86', '#e9e6f2', '#b5442c', '#ff8fb8', '#8f6bff', '#3aa6d8', '#4fcf9f', '#6b6f80', '#7a1f3d', '#e23b3b', '#ff9a3c', '#c8f05a', '#ffffff'];
const CLOTHES = [
  '#fff3d6', '#ffffff', '#b9bfcc', '#5d6478', '#262a3a', '#ffc55c', '#ff8a4c', '#ff5d4d', '#c4263c', '#ff8fb4',
  '#b06bff', '#6a45bd', '#3f7bff', '#1d4f63', '#38b6c9', '#4fcf9f', '#2f8a4f', '#b8d65c', '#8a5a38', '#4a2f5c', '#a9d8f5',
  '#ffe15c', '#9ff0c0', '#ff3fa4', '#d8c4ff', '#7a1f3d', '#3a2a22', '#c8a06a',
];

/** `frog Frog hood, bear Bear hood`: things unlocked by combos. */
const gifts = (kind: string, cost: number, list: string): Look[] => list.split(', ').map((q) => {
  const [id, ...name] = q.split(' ');
  return { id, name: name.join(' '), gift: `${kind}:${id}`, cost };
});
const free = (list: string): Look[] => list.split(', ').map((q) => { const [id, ...name] = q.split(' '); return { id, name: name.join(' ') }; });
const PRINTS: Look[] = [
  ...free('plain Plain, stripes Stripes, hoops Hoops, dots Dots'),
  ...gifts('print', 2, 'checker Checks, stars Stars, hearts Hearts, flowers Flowers, camo Camo, plaid Plaid, leopard Leopard, cherries Cherries, smileys Smileys, flames Flames, tiedye Tie-dye, cow Cow, gingham Gingham, bananas Bananas, bolts Lightning, tiger Tiger, galaxy Galaxy, clouds Clouds, argyle Argyle, pins Pinstripes, confetti Confetti, rainbow Rainbow'),
];

export const PARTS: Part[] = [
  { title: 'Body', style: 'shape', view: 'body', colors: [{ key: 'skin', name: 'Skin', from: SKINS }], options: [
    { id: 'broad', name: 'Broad' }, { id: 'even', name: 'Straight' }, { id: 'curvy', name: 'Curvy' },
  ] },
  { title: 'Build', style: 'build', view: 'body', colors: [], options: [
    { id: 'slim', name: 'Slim' }, { id: 'medium', name: 'Medium' }, { id: 'strong', name: 'Strong' },
  ] },
  { title: 'Hair', style: 'hair', view: 'head', colors: [{ key: 'hairColor', name: 'Hair colour', from: HAIRS }], options: [
    { id: 'short', name: 'Short' }, { id: 'buzz', name: 'Buzz' }, { id: 'fade', name: 'Fade' }, { id: 'flattop', name: 'Flat top' }, { id: 'quiff', name: 'Quiff' },
    { id: 'slick', name: 'Slicked back' }, { id: 'pixie', name: 'Pixie' }, { id: 'curtains', name: 'Curtains' }, { id: 'flow', name: 'Flow' }, { id: 'mullet', name: 'Mullet' }, { id: 'topknot', name: 'Top knot' },
    { id: 'curltop', name: 'Curly top' }, { id: 'curls', name: 'Curls' }, { id: 'afro', name: 'Afro' }, { id: 'puff', name: 'High puff' }, { id: 'puffs', name: 'Two puffs' },
    { id: 'loctop', name: 'Short locs' }, { id: 'locs', name: 'Locs' }, { id: 'rows', name: 'Cornrows' }, { id: 'braids', name: 'Two plaits' }, { id: 'plait', name: 'One plait' },
    { id: 'tail', name: 'Ponytail' }, { id: 'highpony', name: 'High pony' }, { id: 'pigtails', name: 'Pigtails' }, { id: 'bun', name: 'Bun' }, { id: 'buns', name: 'Space buns' }, { id: 'halfup', name: 'Half up' },
    { id: 'bob', name: 'Bob' }, { id: 'wolf', name: 'Wolf cut' }, { id: 'long', name: 'Long' }, { id: 'bangs', name: 'Long with a fringe' }, { id: 'sideswept', name: 'Side shave' },
    { id: 'spiky', name: 'Spiky' }, { id: 'mohawk', name: 'Mohawk' }, { id: 'bald', name: 'Bald' },
  ] },
  { title: 'Beard', style: 'beard', view: 'head', colors: [{ key: 'hairColor', name: 'Hair colour', from: HAIRS }], options: [
    { id: 'none', name: 'None' }, { id: 'stubble', name: 'Stubble' }, { id: 'tache', name: 'Moustache' }, { id: 'full', name: 'Beard' },
  ] },
  { title: 'Face', style: 'face', view: 'head', colors: [], options: [
    ...free('none Plain, freckles Freckles, glasses Glasses, plaster Plaster'),
    { id: 'shades', name: 'Shades', need: 'Land a Coca-Cola', got: landed('Coca-Cola') },
    ...gifts('face', 2, 'heartglasses Heart glasses, clown Clown nose, whiskers Whiskers, round Round shades, cheeks Heart cheeks, goggles Ski goggles, hero Hero mask, stars Star freckles, patch Eyepatch, starglasses Star glasses, stripes War paint'),
  ] },
  { title: 'Headwear', style: 'hat', view: 'head', colors: [{ key: 'hatColor', name: 'Headwear colour', from: CLOTHES }], options: [
    ...free('none None, band Headband, cap Cap, back Cap turned, beanie Beanie, bucket Bucket hat'),
    { id: 'phones', name: 'Headphones', need: 'Land 8 different tricks', got: (s) => found(s) >= 8 },
    { id: 'ninja', name: 'Tied band', need: 'Jump 10 m high', got: (s) => s.best >= 10 },
    { id: 'crown', name: 'Crown', need: 'Land a Frydolph', got: landed('Frydolph') },
    ...gifts('hat', 2, 'ears Cat ears, party Party hat, frog Frog hood, bow Big bow, duck Rubber duck, cowboy Cowboy hat, bear Bear hood, sprout Sprout, horns Little horns, cone Traffic cone, straw Straw hat, shark Shark hood, flowers Flower crown, chef Chef hat, bunny Bunny ears, egg Fried egg, propeller Propeller cap, dino Dino hood, beret Beret, wizard Wizard hat, pineapple Pineapple, cathood Cat hood, halo Halo, burger Burger, viking Viking helmet, bunnyhood Bunny hood, mushroom Mushroom, tophat Top hat, chick Chick hood, feelers Feelers, melon Melon, sombrero Sombrero, cowhood Cow hood, santa Santa hat, unicorn Unicorn hood, grad Graduation cap, astronaut Space helmet'),
  ] },
  { title: 'Top', style: 'top', view: 'top', colors: [{ key: 'front', name: 'Front', from: CLOTHES }, { key: 'back', name: 'Back and sleeves', from: CLOTHES }], options: [
    ...free('tank Tank, tee T-shirt, long Long sleeves, hoodie Hoodie, crop Crop top, sport Sports top, bare Shirt off'),
    { id: 'gi', name: 'Gi', need: 'Land a kaboom and a cody', got: landed('Kaboom', 'Cody') },
    ...gifts('top', 2, 'jersey Jersey, shirt Open shirt, overalls Dungarees, varsity Varsity jacket, vest Vest, puffer Puffer jacket, sweater Jumper, leo Leotard, suit Suit, onesie Onesie'),
  ] },
  { title: 'Pattern', style: 'print', view: 'top', colors: [{ key: 'trim', name: 'Pattern colour', from: CLOTHES }], options: PRINTS },
  { title: 'Bottoms', style: 'legs', view: 'legs', colors: [{ key: 'legsColor', name: 'Bottoms colour', from: CLOTHES }], options: [
    ...free('shorts Shorts, joggers Joggers, loose Loose, tights Tights, mini Short shorts, skirt Skirt'),
    ...gifts('legs', 2, 'board Board shorts, jeans Ripped jeans, cargo Cargos, tutu Tutu, flares Flares, baggy Baggy, grass Grass skirt, kilt Kilt'),
  ] },
  { title: 'Leg pattern', style: 'legsPrint', view: 'legs', colors: [{ key: 'trim', name: 'Pattern colour', from: CLOTHES }], options: PRINTS },
  { title: 'Shoes', style: 'feet', view: 'feet', colors: [{ key: 'feetColor', name: 'Shoe colour', from: CLOTHES }], options: [
    ...free('shoes Low, high High-tops, socks Long socks, bare Barefoot, slides Sliders'),
    ...gifts('feet', 2, 'slippers Bunny slippers, boots Boots, fins Fins, western Cowboy boots, wraps Foot wraps, skates Roller skates, wings Winged shoes, moon Moon boots'),
  ] },
  { title: 'Hands', style: 'hands', view: 'top', colors: [{ key: 'trim', name: 'Glove colour', from: CLOTHES }], options: [
    ...free('none Bare, bands Wristbands, gloves Gloves'),
    { id: 'wraps', name: 'Wraps', need: 'Land a B-twist', got: landed('B-twist') },
    ...gifts('hands', 2, 'paws Paws, warmers Arm warmers, boxing Boxing gloves, pompoms Pompoms'),
  ] },
  { title: 'On the back', style: 'extra', view: 'body', colors: [{ key: 'extraColor', name: 'Colour', from: CLOTHES }], options: [
    { id: 'none', name: 'Nothing' },
    ...gifts('extra', 3, 'cape Cape, cattail Cat tail, backpack Backpack, butterfly Butterfly wings, foxtail Fox tail, scarf Scarf, angel Angel wings, bunnytail Bunny tail, jetpack Jetpack, deviltail Devil tail, shell Turtle shell, dinotail Dino tail, bat Bat wings, fairy Fairy wings'),
  ] },
  { title: 'Trim', view: 'body', options: [], colors: [{ key: 'trim', name: 'Stripes, soles and belt', from: CLOTHES }] },
];

const base: Fit = {
  skin: '#f0a77c', build: 'medium', shape: 'even', beard: 'none', hair: 'tail', hairColor: '#12202f', face: 'none', hat: 'band', hatColor: '#ffb14a',
  top: 'tank', front: '#fff3d6', back: '#ff5d4d', print: 'plain', legs: 'shorts', legsColor: '#1d4f63', legsPrint: 'plain', feet: 'shoes', feetColor: '#fff3d6', hands: 'bands', extra: 'none', extraColor: '#ff5d4d', trim: '#ffb14a',
};
export const freshFit = (): Fit => ({ ...base });

/** Whole outfits. They change the clothes and leave the person alone, but for what a costume puts on the face. */
export type Clothes = Omit<Fit, 'skin' | 'build' | 'shape' | 'beard' | 'hair' | 'hairColor' | 'face'> & { face?: string };
export const clothesOf = ({ skin, build, shape, beard, hair, hairColor, face, ...clothes }: Fit): Clothes => clothes;
export interface Outfit extends Look { clothes: Clothes }
const set = (name: string, c: Partial<Clothes>, cost = 0): Outfit => {
  const id = name.toLowerCase();
  return { id, name, clothes: { ...clothesOf(base), ...c }, ...(cost && { gift: `set:${id}`, cost }) };
};
/** A costume all in one colour, with `trim` for its belly or print. */
const suit = (name: string, main: string, trim: string, c: Partial<Clothes>): Outfit =>
  set(name, { hatColor: main, front: main, back: main, legsColor: main, feetColor: main, extraColor: main, trim, top: 'onesie', legs: 'joggers', hands: 'paws', ...c }, 4);
export const SETS: Outfit[] = [
  set('Sunrise', {}),
  set('Mint', { front: '#f3f7dc', back: '#4fcf9f', legsColor: '#4a2f5c', trim: '#ff8a5c', hatColor: '#ff8a5c', hat: 'cap' }),
  set('Dojo', { front: '#fffaf0', back: '#2b3558', legsColor: '#fffaf0', trim: '#d8433b', hatColor: '#d8433b', legs: 'loose', feet: 'bare', hands: 'none' }),
  set('Cola', { front: '#d3263a', back: '#fff6ea', legsColor: '#3a1a16', trim: '#fff6ea', hatColor: '#fff6ea', top: 'tee', feet: 'socks' }),
  set('Lilac', { front: '#f0e6ff', back: '#9a6bff', legsColor: '#2a1f55', trim: '#ff9ac0', hatColor: '#ff9ac0', top: 'long', legs: 'tights', hat: 'none' }),
  set('Street', { front: '#ffc061', back: '#4c6a80', legsColor: '#3d4256', trim: '#fff3d6', hatColor: '#4c6a80', top: 'hoodie', legs: 'joggers', feet: 'high', hat: 'beanie', hands: 'none' }),
  set('Gold', { front: '#ffe597', back: '#e08a1e', legsColor: '#fff8e2', trim: '#c8501e', hatColor: '#fff8e2', feetColor: '#ffe597' }),
  set('Stardust', { front: '#d9f2ff', back: '#4a6dff', legsColor: '#141c46', trim: '#ffe597', hatColor: '#ffe597', legs: 'joggers', feet: 'high' }),
  set('Gym day', { top: 'sport', front: '#262a3a', back: '#262a3a', legs: 'tights', legsColor: '#262a3a', trim: '#ff3fa4', hatColor: '#ff3fa4', feetColor: '#ff3fa4' }),
  suit('Frog', '#6cc24a', '#f0f7a8', { hat: 'frog' }),
  set('Heatwave', { top: 'shirt', front: '#ff6f91', back: '#ff6f91', print: 'flowers', legs: 'board', legsColor: '#1f8f98', feet: 'slides', feetColor: '#fff3d6', hat: 'none', hands: 'none', trim: '#ffe15c', face: 'round' }, 4),
  suit('Bee', '#ffd23f', '#2a2430', { hat: 'feelers', print: 'hoops', legsPrint: 'hoops', extra: 'fairy', extraColor: '#e4f6ff', top: 'sweater', hands: 'none', legs: 'tights', feetColor: '#2a2430' }),
  set('Superhero', { hat: 'none', top: 'leo', front: '#2f6fff', back: '#2f6fff', legs: 'tights', legsColor: '#2f6fff', feet: 'boots', feetColor: '#e0303f', hands: 'gloves', extra: 'cape', extraColor: '#e0303f', trim: '#ffd23f', face: 'hero' }, 4),
  suit('Shark', '#6f93ad', '#ffffff', { hat: 'shark', feet: 'fins' }),
  set('Cowboy', { hat: 'cowboy', hatColor: '#9a5f35', top: 'vest', front: '#9a5f35', back: '#7a4526', legs: 'jeans', legsColor: '#3f63a0', feet: 'western', feetColor: '#8a4f2a', hands: 'none', trim: '#ffd98a' }, 4),
  suit('Dino', '#4fae72', '#ffb14a', { hat: 'dino', extra: 'dinotail' }),
  set('Ballet', { hat: 'none', top: 'leo', front: '#ffc0d4', back: '#ffc0d4', legs: 'tutu', legsColor: '#ff9fc0', feet: 'wraps', feetColor: '#ff9fc0', hands: 'none', trim: '#ffffff' }, 4),
  set('Astronaut', { hat: 'astronaut', top: 'puffer', front: '#f4f6fb', back: '#dfe4ee', legs: 'baggy', legsColor: '#f4f6fb', feet: 'moon', feetColor: '#dfe4ee', hands: 'gloves', extra: 'jetpack', extraColor: '#b9c2d4', trim: '#ff7a2e' }, 4),
  suit('Cow', '#fffaf2', '#ffb0c4', { hat: 'cowhood', print: 'cow', legsPrint: 'cow', extra: 'cattail', extraColor: '#fffaf2', top: 'sweater' }),
  set('Boxer', { top: 'bare', front: '#e0303f', back: '#e0303f', legs: 'board', legsColor: '#e0303f', feet: 'boots', feetColor: '#fff3d6', hands: 'boxing', hat: 'none', trim: '#ffd23f' }, 4),
  suit('Unicorn', '#fff6fc', '#ffb8e0', { hat: 'unicorn', legsPrint: 'rainbow', legs: 'tights', extra: 'cattail', extraColor: '#b48aff' }),
  set('Disco', { hat: 'none', top: 'shirt', front: '#ffd23f', back: '#ffd23f', print: 'stars', legs: 'flares', legsColor: '#ff5fa8', feet: 'boots', feetColor: '#ffffff', hands: 'none', trim: '#ffffff', face: 'starglasses' }, 4),
  suit('Tiger', '#ff9a3c', '#fff0d8', { hat: 'cathood', print: 'tiger', legsPrint: 'tiger', extra: 'cattail', top: 'sweater', face: 'whiskers' }),
  set('Fairy', { hat: 'flowers', hatColor: '#ff9fc4', top: 'crop', front: '#c8f0b8', back: '#8fdc9a', legs: 'skirt', legsColor: '#8fdc9a', feet: 'bare', hands: 'none', extra: 'fairy', extraColor: '#d8f4ff', trim: '#ff9fc4', face: 'stars' }, 4),
  set('Clown', { hat: 'party', hatColor: '#ff5d7a', top: 'long', front: '#ffe15c', back: '#4fb0ff', print: 'dots', legs: 'baggy', legsColor: '#5fcf8a', legsPrint: 'dots', feet: 'slippers', feetColor: '#e0303f', hands: 'none', trim: '#ff5d7a', face: 'clown' }, 4),
  set('Rockstar', { hat: 'none', top: 'vest', front: '#23222b', back: '#23222b', legs: 'jeans', legsColor: '#2f3040', feet: 'boots', feetColor: '#23222b', hands: 'warmers', trim: '#e0303f', face: 'stripes' }, 4),
  suit('Bunny', '#ffffff', '#ffd0dc', { hat: 'bunnyhood', extra: 'bunnytail', feet: 'slippers' }),
  set('Wizard', { hat: 'wizard', hatColor: '#4a3aa8', top: 'long', front: '#4a3aa8', back: '#3a2c8a', print: 'stars', legs: 'loose', legsColor: '#3a2c8a', feet: 'shoes', feetColor: '#8a5a38', hands: 'none', extra: 'cape', extraColor: '#4a3aa8', trim: '#ffd23f' }, 4),
  set('Beach day', { hat: 'straw', hatColor: '#ff6f91', top: 'sport', front: '#38c0c8', back: '#38c0c8', print: 'hoops', legs: 'mini', legsColor: '#fff3d6', feet: 'bare', hands: 'none', trim: '#ffffff', face: 'heartglasses' }, 4),
  suit('Fox', '#f0803a', '#fff4e4', { hat: 'cathood', extra: 'foxtail' }),
  set('Little devil', { hat: 'horns', hatColor: '#e0303f', top: 'crop', front: '#e0303f', back: '#e0303f', legs: 'skirt', legsColor: '#2a2028', feet: 'boots', feetColor: '#2a2028', hands: 'warmers', extra: 'deviltail', extraColor: '#e0303f', trim: '#e0303f' }, 4),
  set('Angel', { hat: 'halo', top: 'sweater', front: '#ffffff', back: '#ffffff', legs: 'skirt', legsColor: '#fff6dc', feet: 'wings', feetColor: '#ffe08a', hands: 'none', extra: 'angel', extraColor: '#ffffff', trim: '#ffe08a' }, 4),
  set('Chef', { hat: 'chef', top: 'gi', front: '#ffffff', back: '#ffffff', legs: 'loose', legsColor: '#eef0f4', legsPrint: 'gingham', feet: 'shoes', feetColor: '#262a3a', hands: 'none', trim: '#d8433b' }, 4),
  suit('Chick', '#ffe15c', '#fff6cf', { hat: 'chick', legs: 'shorts', feetColor: '#ff9a2e', feet: 'fins' }),
  set('Black tie', { hat: 'tophat', hatColor: '#262a3a', top: 'suit', front: '#262a3a', back: '#262a3a', legs: 'loose', legsColor: '#262a3a', feet: 'shoes', feetColor: '#262a3a', hands: 'gloves', trim: '#d8433b' }, 4),
  suit('Turtle', '#7ac05a', '#f4e4a8', { hat: 'none', extra: 'shell', extraColor: '#8a6a3a' }),
  set('Luau', { hat: 'flowers', hatColor: '#ff6f91', top: 'bare', front: '#ff6f91', back: '#ff6f91', print: 'flowers', legs: 'grass', legsColor: '#8fc85a', feet: 'bare', hands: 'none', trim: '#ffe15c' }, 4),
  suit('Bear', '#9a6a42', '#e8c89a', { hat: 'bear' }),
  set('Cheer', { hat: 'bow', hatColor: '#ffffff', top: 'crop', front: '#e0303f', back: '#e0303f', legs: 'skirt', legsColor: '#e0303f', legsPrint: 'stripes', feet: 'socks', feetColor: '#ffffff', hands: 'pompoms', trim: '#ffffff' }, 4),
  set('Pirate', { hat: 'ninja', hatColor: '#d8433b', top: 'vest', front: '#3a2a22', back: '#3a2a22', legs: 'baggy', legsColor: '#5d6478', legsPrint: 'stripes', feet: 'boots', feetColor: '#3a2a22', hands: 'none', trim: '#ffffff', face: 'patch' }, 4),
  set('Santa', { hat: 'santa', hatColor: '#e0303f', top: 'puffer', front: '#e0303f', back: '#e0303f', legs: 'baggy', legsColor: '#e0303f', feet: 'boots', feetColor: '#262a3a', hands: 'gloves', trim: '#ffffff' }, 4),
  set('Bat', { hat: 'cathood', hatColor: '#3a2f55', top: 'leo', front: '#3a2f55', back: '#3a2f55', legs: 'tights', legsColor: '#3a2f55', feet: 'boots', feetColor: '#262a3a', hands: 'gloves', extra: 'bat', extraColor: '#5a3f8a', trim: '#8a5ad8' }, 4),
  set('Pyjamas', { hat: 'none', top: 'long', front: '#a9d8f5', back: '#a9d8f5', print: 'clouds', legs: 'loose', legsColor: '#a9d8f5', legsPrint: 'clouds', feet: 'slippers', feetColor: '#ffc0d4', hands: 'none', trim: '#ffffff' }, 4),
  set('Viking', { hat: 'viking', hatColor: '#c8963c', top: 'vest', front: '#8a5a38', back: '#6a4228', legs: 'kilt', legsColor: '#7a4a2c', feet: 'boots', feetColor: '#4a3020', hands: 'warmers', trim: '#c8a06a' }, 4),
  set('Skater', { hat: 'back', hatColor: '#ff8a4c', top: 'tee', front: '#262a3a', back: '#262a3a', print: 'flames', legs: 'cargo', legsColor: '#8a7a5a', feet: 'skates', feetColor: '#ffffff', hands: 'bands', trim: '#ff8a4c' }, 4),
  set('Butterfly', { hat: 'feelers', hatColor: '#ffb14a', top: 'crop', front: '#7a4ad0', back: '#7a4ad0', legs: 'tights', legsColor: '#3a2a6a', feet: 'wraps', feetColor: '#ffb14a', hands: 'warmers', extra: 'butterfly', extraColor: '#8a5af0', trim: '#ffb14a' }, 4),
  set('Cypher', { front: '#15161c', back: '#15161c', legsColor: '#b6f23c', trim: '#b6f23c', hatColor: '#15161c', feetColor: '#f4f4ee', top: 'vest', legs: 'baggy', hat: 'beanie', feet: 'high', hands: 'bands' }, 4),
  set('Night owl', { front: '#3a2f7a', back: '#241c52', legsColor: '#1c1838', trim: '#ffd85c', hatColor: '#ffd85c', feetColor: '#ffd85c', top: 'hoodie', legs: 'cargo', hat: 'back', feet: 'high', hands: 'warmers', print: 'stars' }, 4),
  set('Dragon', { front: '#c8321f', back: '#8f1d17', legsColor: '#1f1a1c', trim: '#ffc23a', hatColor: '#ffc23a', feetColor: '#fff3d6', top: 'vest', legs: 'loose', hat: 'band', feet: 'wraps', hands: 'wraps', print: 'flames' }, 4),
];

/** Everything a costume is made of comes with it. */
const WITH = new Map<string, string[]>(); // gift, and the costumes it is part of
{
  const kindOf: Partial<Record<keyof Clothes, string>> = { face: 'face', hat: 'hat', top: 'top', print: 'print', legs: 'legs', legsPrint: 'print', feet: 'feet', hands: 'hands', extra: 'extra' };
  for (const s of SETS) for (const [k, kind] of Object.entries(kindOf)) {
    const key = `${kind}:${s.clothes[k as keyof Clothes]}`;
    WITH.set(key, [...(WITH.get(key) ?? []), s.gift ?? '']);
  }
}
export const owns = (l: Look, s: Save): boolean => (l.gift ? s.gifts.includes(l.gift) || !!WITH.get(l.gift)?.some((g) => !g || s.gifts.includes(g)) : !l.got || l.got(s));
/** A costume can always be worn whole, even with a piece in it that takes a feat to get on its own. */
export const wearable = (change: Partial<Fit>, s: Save): boolean =>
  PARTS.every((p) => !p.style || change[p.style] === undefined || p.options.some((o) => o.id === change[p.style!] && owns(o, s)));

export interface Bed extends Look { colors: Partial<typeof BED> }
const bed = (id: string, name: string, colors: Partial<typeof BED>): Bed => ({ id, name, gift: `bed:${id}`, cost: 4, colors });
export const BEDS: Bed[] = [
  { id: 'coral', name: 'Coral', colors: {} },
  { id: 'ocean', name: 'Ocean', need: 'Land 12 different tricks', got: (s) => found(s) >= 12,
    colors: { mat: '#11224a', under: '#27417a', pad: '#3f8cff', padFar: '#3374d6', padDark: '#2557a3', leg: '#7a93b8', legFar: '#4b6186' } },
  { id: 'plum', name: 'Plum', need: 'Land 6 tricks in a row', got: (s) => s.combo.length >= 6,
    colors: { mat: '#24153c', under: '#432a68', pad: '#a06bf0', padFar: '#8455cc', padDark: '#613a9c', leg: '#8a7ba6', legFar: '#5b4d78' } },
  { id: 'night', name: 'Night', need: 'Jump 15 m high', got: (s) => s.best >= 15,
    colors: { mat: '#0b1026', under: '#1c2550', pad: '#303d78', padFar: '#283366', padDark: '#1b2349', leg: '#66709e', legFar: '#434c78', mark: '#b9c6ff' } },
  { id: 'garden', name: 'Garden', need: 'Land 30 different tricks', got: (s) => found(s) >= 30,
    colors: { mat: '#10302c', under: '#23564c', pad: '#7ed492', padFar: '#66b479', padDark: '#46835a', leg: '#a8794f', legFar: '#735034' } },
  bed('donut', 'Donut', { mat: '#6a3a4c', under: '#8a4a60', pad: '#ffc0dc', padFar: '#e8a0c0', padDark: '#c07898', leg: '#e8c89a', legFar: '#b09068', mark: '#ffffff', light: '#7a2f50', now: '#ff8a1f', art: 'donut', padArt: 'sprinkles', padInk: ['#ff5d8a', '#5fd0c0', '#ffd04a', '#a06bff', '#ffffff'] }),
  bed('melon', 'Watermelon', { mat: '#1f6b3a', under: '#3f9a55', pad: '#4aa653', padFar: '#3a8a46', padDark: '#1f5a30', leg: '#8fd08a', legFar: '#5a9a5a', mark: '#fff0d8', art: 'melon', padArt: 'stripes', padInk: ['#1f6b3a'] }),
  bed('cream', 'Seventies', { mat: '#5a3228', under: '#46585a', pad: '#fff0cf', padFar: '#e0cda6', padDark: '#b7a47e', leg: '#c98a5a', legFar: '#8a5d3e', light: '#e2493d', now: '#ff8a1f', art: 'retro', padArt: 'stripes', padInk: ['#f0a860'] }),
  bed('hearts', 'Hearts', { mat: '#7a1f4a', under: '#a03a68', pad: '#ff7aa4', padFar: '#e0608a', padDark: '#a83a64', leg: '#ffd0e0', legFar: '#c890a8', art: 'hearts', padArt: 'dots', padInk: ['#ffffff'] }),
  bed('bee', 'Bumblebee', { mat: '#e0a820', under: '#a87a18', pad: '#2a2632', padFar: '#23202b', padDark: '#141218', leg: '#ffd23f', legFar: '#b08a28', mark: '#fff3d6', art: 'bee', padArt: 'stripes', padInk: ['#ffd23f'] }),
  bed('checker', 'Checkers', { mat: '#1c1b24', under: '#3a3848', pad: '#e0303f', padFar: '#b82634', padDark: '#8a1c28', leg: '#c8ccd8', legFar: '#8a8e9c', art: 'checker', padArt: 'checks', padInk: ['#ffffff'] }),
  bed('smile', 'Smiley', { mat: '#2f6fff', under: '#4a8aff', pad: '#ffd53d', padFar: '#e0b82a', padDark: '#a8861c', leg: '#ffffff', legFar: '#b8c4e0', light: '#2f4fc8', now: '#ff5d4d', art: 'smile' }),
  bed('pizza', 'Pizza', { mat: '#7a3a1c', under: '#9a5a30', pad: '#e0432f', padFar: '#b83626', padDark: '#8a281c', leg: '#e8c89a', legFar: '#b09068', art: 'pizza', padArt: 'checks', padInk: ['#fff6ea'] }),
  bed('rainbow', 'Rainbow', { mat: '#4a9bff', under: '#4a5ac0', pad: '#ffffff', padFar: '#e4e8f4', padDark: '#a8b0c8', leg: '#ffffff', legFar: '#c0c8dc', mark: '#ffffff', light: '#3a3f7c', now: '#ff3f7a', art: 'rainbow', padArt: 'blocks', padInk: ['#ff7a7a', '#ffb46a', '#ffe98a', '#8adf9a', '#7ab8ff', '#c09aff'] }),
  bed('ice', 'Ice', { mat: '#3f8fc8', under: '#6ab4e0', pad: '#e4f7ff', padFar: '#bfe4f6', padDark: '#7ab0d0', leg: '#ffffff', legFar: '#b4d4e8', mark: '#ffffff', light: '#1f5a9c', now: '#ff8a1f', art: 'ice', padArt: 'drips', padInk: ['#ffffff'] }),
  bed('tiki', 'Tiki', { mat: '#5a2f28', under: '#7a4a3a', pad: '#c8863c', padFar: '#a86c2c', padDark: '#7a4a1c', leg: '#d8b070', legFar: '#9a7a48', art: 'tiki', padArt: 'stripes', padInk: ['#8a5626'] }),
  bed('cow', 'Moo', { mat: '#f4efe6', under: '#c8beb0', pad: '#ffb0c4', padFar: '#e090a8', padDark: '#b06a80', leg: '#d8a070', legFar: '#a07850', mark: '#6a5a60', matLand: '#4fcf9f', light: '#8a2f50', now: '#ff7a1f', art: 'cow' }),
  bed('target', 'Bullseye', { mat: '#22304a', under: '#3a4a6a', pad: '#ffffff', padFar: '#dfe2ea', padDark: '#a0a6b4', leg: '#e0303f', legFar: '#a02430', mark: '#22304a', light: '#22304a', now: '#ff8a1f', art: 'target', padArt: 'stripes', padInk: ['#f0a0a8'] }),
  bed('lily', 'Lily pad', { mat: '#1f6f8a', under: '#3a8aa0', pad: '#8fe07a', padFar: '#6fbe5c', padDark: '#43803c', leg: '#3f8f6a', legFar: '#2a6a50', art: 'lily', padArt: 'dots', padInk: ['#ffb0d0', '#ffffff'] }),
  bed('stars', 'Starry', { mat: '#2a2f7c', under: '#444aa0', pad: '#5a6af0', padFar: '#4a58cc', padDark: '#333e98', leg: '#ffe15c', legFar: '#b8a040', art: 'stars', padArt: 'dots', padInk: ['#ffe15c'] }),
  bed('candy', 'Candy cane', { mat: '#e0303f', under: '#a82230', pad: '#ffffff', padFar: '#e8e0e4', padDark: '#b8a8b0', leg: '#ffffff', legFar: '#c8bcc4', light: '#2f8a4f', now: '#ff9a1f', art: 'candy', padArt: 'stripes', padInk: ['#ff5d6a'] }),
  bed('lava', 'Lava', { mat: '#2a1620', under: '#5a2a28', pad: '#4a2a34', padFar: '#3a2028', padDark: '#241218', leg: '#8a5a58', legFar: '#5a3a3c', mark: '#ff8a3a', art: 'lava', padArt: 'drips', padInk: ['#ff6a1f', '#ff9a2e'] }),
  bed('neon', 'Neon', { mat: '#120a2c', under: '#2a1a5c', pad: '#2a1454', padFar: '#200f44', padDark: '#120828', leg: '#ff3fc8', legFar: '#8a2a80', mark: '#3ff0ff', light: '#ffffff', now: '#fff27a', art: 'neon', padArt: 'dots', padInk: ['#3ff0ff', '#ff3fc8'] }),
  bed('galaxy', 'Galaxy', { mat: '#141040', under: '#2f2a78', pad: '#6a3fc0', padFar: '#5632a0', padDark: '#3a2078', leg: '#a8b4ff', legFar: '#6a74c0', art: 'galaxy', padArt: 'dots', padInk: ['#ffffff', '#ffe9a0', '#8ae0ff'] }),
  bed('gold', 'Solid gold', { mat: '#8a5a10', under: '#b07c20', pad: '#ffd23f', padFar: '#e0b02a', padDark: '#a87a18', leg: '#ffe48a', legFar: '#c8a040', mark: '#fff3b8', light: '#7a3f10', now: '#ff5d4d', art: 'gold', padArt: 'checks', padInk: ['#ffe48a'] }),
];

export interface Lane extends Look { colors?: Partial<typeof TRACK> }
const lane = (id: string, name: string, carpet: string, art: string, ink: string[], pad: string, colors: Partial<typeof TRACK> = {}): Lane =>
  ({ id, name, gift: `track:${id}`, cost: 4, colors: { carpet, art, ink, pad, padFar: mixColor(pad, '#2b1a3f', 0.16), padDark: mixColor(pad, '#2b1a3f', 0.38), mark: mixColor(carpet, '#ffffff', 0.5), coil: '#a8b4c4', ...colors } });
export const TRACKS: Lane[] = [
  { id: 'match', name: 'Goes with it' },
  lane('runway', 'Runway', '#c84a3c', 'lanes', ['#ffffff'], '#f4efe6', { padArt: 'none' }),
  lane('beachwalk', 'Boardwalk', '#c8965c', 'planks', ['#c8965c', '#d8a86c', '#b8844c'], '#2f9aa8', { padArt: 'stripes', padInk: ['#fff3d6'], foam: ['#2f9aa8', '#fff3d6', '#ffb14a', '#7ad0d8', '#ff8a7a', '#ffe15c'] }),
  lane('chess', 'Checkers', '#f4f0ea', 'checker', ['#23222b'], '#e0303f', { padArt: 'checks', padInk: ['#ffffff'], mark: '#e0303f' }),
  lane('rainbow', 'Rainbow road', '#4a9bff', 'rainbow', ['#ff5d5d', '#ffa24a', '#ffe15c', '#5ecf7a', '#4a9bff', '#a56bff'], '#ffffff', { padArt: 'blocks', padInk: ['#ff9a9a', '#ffc88a', '#fff0a0', '#a0e8b0', '#9accff', '#d0b0ff'], mark: '#ffffff', foam: ['#ff5d5d', '#ffa24a', '#ffe15c', '#5ecf7a', '#4a9bff', '#a56bff'] }),
  lane('piano', 'Piano', '#ffffff', 'keys', ['#1d1c26'], '#23222b', { mark: '#d8433b', foam: ['#ffffff', '#23222b', '#d8433b', '#dfe2ea', '#5d6478', '#ffffff'] }),
  lane('sweet', 'Sweet shop', '#ffd8e8', 'gum', ['#ff5d8a', '#5fd0c0', '#ffd04a', '#a07aff'], '#ff8fbc', { padArt: 'drips', padInk: ['#fff3fa'], foam: ['#ff5d8a', '#5fd0c0', '#ffd04a', '#a07aff', '#ffffff', '#ffb0d0'] }),
  lane('pitch', 'Football pitch', '#3f9a4a', 'pitch', ['#4fae58'], '#ffffff', { padArt: 'stripes', padInk: ['#2f8a3f'], foam: ['#3f9a4a', '#ffffff', '#ffe15c', '#7ad08a', '#2f6f3a', '#ffffff'] }),
  lane('road', 'Road', '#4a4e5c', 'road', ['#ffe15c'], '#ffd23f', { padArt: 'stripes', padInk: ['#23222b'], mark: '#ffffff' }),
  lane('icy', 'Ice rink', '#bfe8fa', 'ice', ['#ffffff'], '#5aa8d8', { padArt: 'drips', padInk: ['#ffffff'], foam: ['#bfe8fa', '#ffffff', '#5aa8d8', '#e4f7ff', '#8accf0', '#3f8fc8'] }),
  lane('hearts', 'Sweethearts', '#ffb8cc', 'hearts', ['#ff5d8a', '#ffffff'], '#ff5d8a', { padArt: 'dots', padInk: ['#ffffff'] }),
  lane('cloud', 'Cloud nine', '#8ac8f4', 'clouds', ['#ffffff'], '#ffffff', { padArt: 'none', foam: ['#ffffff', '#e4f4ff', '#c8e8ff', '#ffffff', '#ffe4f0', '#a8d8f8'] }),
  lane('swirl', 'Lollipop', '#ffffff', 'swirl', ['#ff5d7a', '#fff6f8'], '#ff5d7a', { padArt: 'stripes', padInk: ['#ffffff'] }),
  lane('stars', 'Walk of fame', '#3a2f55', 'stars', ['#ffd23f', '#ff8ac0'], '#ffd23f', { padArt: 'dots', padInk: ['#3a2f55'] }),
  lane('hot', 'Hot lava', '#3a1c24', 'cracks', ['#ff5a1f', '#ffd04a'], '#5a2a30', { padArt: 'drips', padInk: ['#ff7a2e', '#ffa84a'], mark: '#ff8a3a', foam: ['#ff5a1f', '#ffb02e', '#3a1c24', '#ff8a2e', '#ffe08a', '#7a2a24'] }),
  lane('cheese', 'Big cheese', '#ffd45a', 'spots', ['#e8b03a', '#f0bc46'], '#ffb52e', { foam: ['#ffd45a', '#ffb52e', '#fff0a8', '#e8a030', '#ffe48a', '#ffc83f'] }),
  lane('laser', 'Laser grid', '#1a0f3c', 'grid', ['#ff3fc8'], '#2a1454', { padArt: 'dots', padInk: ['#3ff0ff', '#ff3fc8'], mark: '#3ff0ff', coil: '#ff3fc8', foam: ['#ff3fc8', '#3ff0ff', '#7a3fe0', '#fff27a', '#2a1454', '#ff8ae0'] }),
];

export interface WallLook extends Look { colors?: Partial<typeof WALL> }
const wall = (id: string, name: string, face: string, art: string, ink: string[], top: string): WallLook => ({ id, name, gift: `wall:${id}`, cost: 4, colors: { face, art, ink, top } });
export const WALL_LOOKS: WallLook[] = [
  { id: 'match', name: 'Goes with it' },
  wall('brick', 'Brick', '#b8553f', 'brick', ['#cf6d52', '#a5452f', '#e6d3c0'], '#e6d3c0'),
  wall('holds', 'Climbing wall', '#c9b79c', 'holds', ['#ff5d4d', '#3f8cff', '#ffd23f', '#3fbf7a', '#a06bf0'], '#8a7560'),
  wall('sunset', 'Sunset mural', '#ff9a5c', 'sunset', ['#ff6f61', '#ffd873', '#5a3f8c', '#2f2a5c'], '#ffe2b0'),
  wall('blocks', 'Toy bricks', '#e8433f', 'blocks', ['#e8433f', '#ffcf33', '#3f8cff', '#3fb56a'], '#ffcf33'),
  wall('waves', 'Big wave', '#bfeaf5', 'waves', ['#2f7fc4', '#4aa8e0', '#ffffff'], '#ffffff'),
  wall('crates', 'Crates', '#b98a52', 'crates', ['#d3a66b', '#8f6636'], '#d3a66b'),
  wall('tag', 'Street art', '#8f96a8', 'tag', ['#ff3fa4', '#3ff0c8', '#ffe15c', '#5a3fe0'], '#c8ccd8'),
  wall('tower', 'Castle', '#9a93b0', 'tower', ['#b3adc6', '#7d7694', '#ffcf5c', '#4fae58'], '#c9c4d8'),
  wall('fish', 'Fish tank', '#2f8fc0', 'fish', ['#ffb03a', '#ff6f8a', '#8fe0f5', '#3fae7a'], '#dff4fa'),
];

export const TRAILS: Look[] = [
  ...free('ribbon Ribbon, none Nothing'),
  ...gifts('trail', 3, 'stars Stars, rainbow Rainbow, bubbles Bubbles, hearts Hearts, fire Fire, petals Petals, neon Neon, snow Snow, confetti Confetti, comet Comet, leaves Leaves, bolts Lightning'),
];
export const SCENES: Look[] = [
  ...free('lake Mountain lake'),
  ...gifts('scene', 6, 'blossom Cherry blossom, beach Palm beach, snow Snowy peaks, city Night city, canyon Desert canyon, sweets Candy land, autumn Autumn woods, moon Moon base, jungle Jungle temple, wave Synthwave, reef Under the sea, lavender Lavender fields, volcano Volcano'),
];

const plainBed = { ...BED }, WIDTH = { slim: 0.9, medium: 1, strong: 1.14 };

/** Where to play: the parts of the save that say so. */
export type World = Pick<Save, 'bed' | 'track' | 'wall' | 'trail' | 'scene'>;
/** Put the chosen look on. Everything that draws reads it from the palette. Says whether the scenery changed. */
export function wear(f: Fit, w: World): boolean {
  dress(f);
  lay(w);
  return goTo(SCENES.some((s) => s.id === w.scene) ? w.scene : 'lake');
}
export function dress(f: Fit): void {
  const far = (c: string) => mixColor(c, '#2b1a3f', 0.26);
  Object.assign(BODY, {
    skin: f.skin, skinFar: mixColor(f.skin, '#661b13', 0.4), build: WIDTH[f.build], shape: f.shape, beard: f.beard,
    hairStyle: f.hair, hair: f.hairColor, face: f.face, hatStyle: f.hat, hat: f.hatColor,
    top: f.top === 'bare' && f.shape !== 'broad' ? 'sport' : f.top, front: f.front, frontFar: far(f.front), back: f.back, backFar: far(f.back), print: f.print,
    bottoms: f.legs, legs: f.legsColor, legsFar: far(f.legsColor), legsPrint: f.legsPrint, feet: f.feet, shoe: f.feetColor, shoeFar: far(f.feetColor),
    hands: f.hands, extra: f.extra, extraColor: f.extraColor, stripe: f.trim,
  });
  RIBBON.splice(0, 2, mixColor(f.front, '#ffffff', 0.15), mixColor(f.back, '#ffffff', 0.22));
}
export function lay(w: Pick<Save, 'bed' | 'track' | 'wall' | 'trail'>): void {
  Object.assign(BED, plainBed, (BEDS.find((l) => l.id === w.bed) ?? BEDS[0]).colors);
  const own = TRACKS.find((l) => l.id === w.track)?.colors;
  Object.assign(TRACK, { own: !!own, carpet: mixColor(BED.mat, '#58b7cf', 0.5), art: 'panels', ink: [BED.mat], mark: mixColor(BED.mark, BED.mat, 0.15), pad: BED.pad, padFar: BED.padFar, padDark: BED.padDark, padArt: BED.padArt, padInk: BED.padInk, coil: BED.spring, foam: [] }, own);
  Object.assign(WALL, { face: BED.pad, art: 'pads', ink: [BED.padDark, BED.mat], top: BED.padFar }, WALL_LOOKS.find((l) => l.id === w.wall)?.colors);
  TRAIL.kind = w.trail;
}
export { SCENE };

/** What a look goes by in the save: `hat:frog`. A print for the legs is the same thing as one for the top. */
export const keyOf = (kind: string, l: Look): string => l.gift ?? `${kind === 'legsPrint' ? 'print' : kind}:${l.id}`;
const FEATS: [string, Look][] = [...PARTS.flatMap((p) => p.options.map((o): [string, Look] => [p.style!, o])), ...BEDS.map((b): [string, Look] => ['bed', b])].filter(([, l]) => l.need);
/** Looks earned by a feat that the player hasn't been told about. Marks them as told, and as new. */
export function newLooks(s: Save): string[] {
  const names: string[] = [];
  for (const [kind, l] of FEATS) {
    if (owns(l, s) && !s.looks.includes(l.id)) {
      s.looks.push(l.id);
      s.unseen.push(keyOf(kind, l));
      names.push(l.name);
    }
  }
  return names;
}

/** A thing to unlock, and how to put it on. */
export interface Gift { place?: Exclude<Place, 'bed'>; key: string; name: string; what: string; cost: number; change: Partial<Fit>; world: Partial<World> }
const WHAT: Record<string, string> = { set: 'Outfit', scene: 'Place', bed: 'Trampoline', track: 'Tumble track', wall: 'Wall', trail: 'Trail', print: 'Pattern' };
const LISTS: Record<string, Gift[]> = {};
/** Some things only come from combos on the track, some only from tricking, and some only from dives. Everything else comes from anywhere. */
const ONLY = {
  floor: `track:* scene:city scene:canyon scene:wave bed:checker bed:target bed:neon trail:fire trail:bolts trail:confetti
    set:cheer set:skater set:cowboy set:tiger set:boxer set:rockstar hat:cone hat:cowboy top:varsity feet:skates feet:western hands:pompoms hands:boxing print:bolts print:tiger face:stripes`,
  cliff: `scene:beach scene:reef scene:jungle bed:tiki bed:ice bed:lily trail:bubbles trail:comet trail:snow
    set:heatwave set:shark set:turtle set:beachday set:luau set:pirate hat:shark hat:duck hat:straw hat:pineapple hat:melon hat:sombrero legs:grass extra:shell face:goggles face:patch
    bed:melon trail:petals print:bananas print:cherries`,
  wall: 'wall:*',
  spot: `scene:autumn scene:lavender trail:neon trail:rainbow trail:leaves set:cypher set:nightowl set:disco set:fox set:bat set:blacktie set:dragon set:viking hat:propeller hat:tophat hat:beret
    hat:mushroom legs:flares print:camo print:tiedye print:plaid print:galaxy print:smileys extra:backpack extra:scarf extra:foxtail extra:bat hat:grad`,
};
const placeFor = (key: string): Gift['place'] => (['floor', 'spot', 'cliff', 'wall'] as const).find((p) => ONLY[p].split(/\s+/).some((k) => k === key || k === `${key.split(':')[0]}:*`));
{
  const add = (l: Look, what: string, change: Partial<Fit>, world: Partial<World> = {}) => {
    if (l.gift) (LISTS[l.gift.split(':')[0]] ??= []).push({ place: placeFor(l.gift.replace(/ /g, '')), key: l.gift, name: l.name, what, cost: l.cost!, change, world });
  };
  for (const p of PARTS) if (p.style && p.style !== 'legsPrint') for (const o of p.options) add(o, WHAT[p.style] ?? p.title, { [p.style]: o.id });
  for (const s of SETS) add(s, WHAT.set, s.clothes);
  for (const s of SCENES) add(s, WHAT.scene, {}, { scene: s.id });
  for (const b of BEDS) add(b, WHAT.bed, {}, { bed: b.id });
  for (const t of TRACKS) add(t, WHAT.track, {}, { track: t.id });
  for (const w of WALL_LOOKS) add(w, WHAT.wall, {}, { wall: w.id });
  for (const t of TRAILS) add(t, WHAT.trail, {}, { trail: t.id });
  // The further down its list, the more it takes: from about the plain price to double.
  for (const list of Object.values(LISTS)) list.forEach((g, i) => { g.cost = Math.round(g.cost * (1 + i / Math.max(1, list.length - 1))); });
}
/** Everything there is to unlock, in an order that keeps mixing it up. Each kind is spread evenly from first to last. */
export const GIFTS: Gift[] = Object.values(LISTS).flatMap((list, n) => list.map((g, i) => ({ g, at: (i + 0.35 + 0.06 * n) / list.length }))).sort((a, b) => a.at - b.at).map(({ g }) => g);
const BY_KEY = new Map(GIFTS.map((g) => [g.key, g]));
export const had = (g: Gift, s: Save) => owns({ id: '', name: '', gift: g.key }, s);

/** Whether combos at a place can unlock it. */
export const comesFrom = (g: Gift, place: Place): boolean => !g.place || g.place === place;
/** What the next combos at a place go toward: whatever the player picked, or the next in line, the things only found there first. */
export function nextGift(s: Save, place: Place): Gift | undefined {
  const wanted = BY_KEY.get(s.want[place]);
  if (wanted && !had(wanted, s) && comesFrom(wanted, place)) return wanted;
  const other = PLACES.filter((p) => p !== place).map((p) => s.want[p]), left = GIFTS.filter((g) => !g.place && !had(g, s));
  return GIFTS.find((g) => g.place === place && !had(g, s)) ?? left.find((g) => !other.includes(g.key)) ?? left[0]; // not what was picked for another place
}
/** Makes it the one to go for, at the only place it comes from or else at this one. */
export function goFor(s: Save, g: Gift, place: Place): void {
  s.want[g.place ?? place] = g.key;
}
/** What it takes. The first few come quickly, whatever they are. */
export const costOf = (g: Gift, s: Save): number => Math.min(g.cost, 1 + Math.floor(s.gifts.length / 2));

/** Pays in combo points from a place, which has its own. Returns what that unlocked: one thing at most, unless `most` says otherwise. The rest stays saved up. */
export function earn(s: Save, points: number, place: Place, most = 1): Gift[] {
  const got: Gift[] = [], { toward, want } = s;
  toward[place] += points;
  for (let g = nextGift(s, place); g && got.length < most && toward[place] >= costOf(g, s); g = nextGift(s, place)) {
    toward[place] -= costOf(g, s);
    s.gifts.push(g.key);
    for (const p of PLACES) if (want[p] === g.key) want[p] = '';
    got.push(g);
  }
  if (!nextGift(s, place)) toward[place] = 0;
  return got;
}

/** A whole new person out of what the player owns, in colours that sit together. */
export function surprise(s: Save): Fit {
  const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
  const fit: Fit = { ...base, ...pick(SETS.filter((o) => owns(o, s))).clothes }, chance: Partial<Record<StyleKey, number>> = { face: 0.5, print: 0.35, legsPrint: 0.2, extra: 0.35 };
  for (const p of PARTS) {
    if (!p.style) continue;
    const some = p.options.filter((o) => owns(o, s));
    (fit as unknown as Record<string, string>)[p.style] = Math.random() < (chance[p.style] ?? 1) ? pick(some).id : p.options[0].id;
  }
  if (fit.top === 'bare' && fit.shape !== 'broad') fit.top = 'sport';
  fit.skin = pick(SKINS);
  fit.hairColor = pick(HAIRS);
  return fit;
}
