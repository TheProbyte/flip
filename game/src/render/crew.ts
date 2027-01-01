import { dress, freshFit, type Fit } from '../looks';
import { lowest, placeJoints, pose, shapeOf, type Pose } from '../sim/body';
import { Figure } from './figure';
import { BODY, mixColor, RIBBON, type Hour, type Palette } from './palette';
import { Plate } from './plates';

type Ctx = CanvasRenderingContext2D;
/** What they make of it: watching, arms up for a good one, hands on their heads for a bad one. */
type Feeling = 'calm' | 'yes' | 'no';
type Place = 'bench' | 'grass' | 'up';
interface Friend { fit: Partial<Fit>; place: Place; x: number; twist: number }

const WIDE = 1.9, TALL = 2.15, FLOOR = 0.12; // m of picture
const SMALL = 0.84; // they are further off
const SEAT = 0.6 / SMALL; // m up the hips are on the bench

const arms = (feeling: Feeling, rest: Partial<Pose>): Partial<Pose> =>
  feeling === 'yes' ? { shoulder: 2.75, elbow: 0.3, wide: 0.5, swing: 0.12, look: -0.15 } : feeling === 'no' ? { shoulder: 2.65, elbow: 2.45, wide: 0.12, look: 0.12 } : rest;
const SITS: Record<Place, (f: Feeling) => Pose> = {
  bench: (f) => pose({ hip: 1.5, knee: 1.45, spine: f === 'yes' ? 0 : 0.28, apart: 0.12, point: 0, ...arms(f, { shoulder: 0.62, elbow: 0.75, wide: 0, look: -0.12 }) }),
  grass: (f) => pose({ hip: 2.1, knee: 2.15, spine: f === 'yes' ? -0.05 : 0.1, split: 0.12, apart: 0.1, point: 0, ...arms(f, { shoulder: 0.95, elbow: 0.35, wide: 0, look: 0.05 }) }),
  up: (f) => pose({ hip: f === 'yes' ? 0.02 : 0.05, knee: 0.1, spine: 0.03, split: 0.1, apart: 0.1, point: 0, ...arms(f, { shoulder: 0.12, elbow: 0.35, wide: 0.42 }) }),
};

/** Where they are along two lengths of the things standing about, and then it all comes round again. */
const FRIENDS: Friend[] = [
  { place: 'bench', x: 3.3, twist: -1.05, fit: { skin: '#a9683f', shape: 'broad', build: 'medium', hair: 'loctop', hairColor: '#2b1d1a', hat: 'none', top: 'hoodie', front: '#4fb0a5', back: '#3a8d88', legs: 'joggers', legsColor: '#39415c', feet: 'high', hands: 'none', trim: '#fff3d6' } },
  { place: 'up', x: 5.35, twist: -2.2, fit: { skin: '#f6c19c', shape: 'even', build: 'slim', hair: 'bob', hairColor: '#b5523b', hat: 'none', top: 'tee', front: '#f2b544', back: '#d99a2f', legs: 'jeans', legsColor: '#3b4a6b', feet: 'shoes', hands: 'none', trim: '#fff3d6' } },
  { place: 'grass', x: 13.6, twist: -0.95, fit: { skin: '#de9468', shape: 'even', build: 'medium', hair: 'puffs', hairColor: '#201820', hat: 'none', top: 'long', front: '#f3ead2', back: '#d8cfb8', legs: 'tights', legsColor: '#5b4a8a', feet: 'shoes', hands: 'none', trim: '#ff8a5c' } },
  { place: 'up', x: 15, twist: -2.1, fit: { skin: '#ffd3b5', shape: 'broad', build: 'strong', hair: 'curtains', hairColor: '#5a3a22', hat: 'back', hatColor: '#d8433b', top: 'tee', front: '#55688c', back: '#435473', legs: 'joggers', legsColor: '#8a7a5a', feet: 'high', hands: 'none', trim: '#fff3d6' } },
];

/** Friends at the tricking spot. Each is painted once for each way they feel, when it first comes up. */
export class Crew {
  private seen: Record<Feeling, Plate>[] = [];
  private feeling: Feeling = 'calm';
  private left = 0; // s it lasts
  private age = 0;

  resize(m: number): void {
    m *= SMALL;
    this.seen = FRIENDS.map((who) => {
      const plate = (f: Feeling) => new Plate(WIDE * m, TALL * m, (c, p) => this.paint(c, p, m, who, f));
      return { calm: plate('calm'), yes: plate('yes'), no: plate('no') };
    });
  }

  /** Something worth shouting about, 0..1, or below that for a crash. */
  feel(much: number): void {
    if (much > 0 && much < 0.3) return;
    this.feeling = much < 0 ? 'no' : 'yes';
    this.left = much < 0 ? 1.8 : 0.7 + much;
    this.age = 0;
  }
  clear(): void {
    this.left = 0;
  }

  private paint(c: Ctx, p: Palette, m: number, { fit, place, twist }: Friend, feeling: Feeling): void {
    c.setTransform(m, 0, 0, -m, (WIDE / 2) * m, (TALL - FLOOR) * m);
    const shape = shapeOf(SITS[place](feeling)), flat = placeJoints(shape, 0, 0, 0, twist), y = place === 'bench' ? SEAT - flat.pelvis.y : 0.02 - Math.min(lowest(flat), flat.pelvis.y - 0.11);
    c.globalAlpha = 0.28;
    c.fillStyle = '#04142a';
    c.beginPath();
    c.ellipse(0, 0.02, place === 'up' ? 0.32 : 0.5, 0.045, 0, 0, 7);
    c.fill();
    c.globalAlpha = 1;
    const body = { ...BODY }, ribbon = [...RIBBON];
    dress({ ...freshFit(), ...fit });
    const figure = new Figure();
    figure.mood = { calm: 0.3, yes: 1, no: -1 }[feeling];
    figure.draw(c, placeJoints(shape, 0, y, 0, twist), twist, 0, mixColor(p.sun[0], p.cloud[0], 0.35));
    Object.assign(BODY, body);
    RIBBON.splice(0, ribbon.length, ...ribbon);
    // A little further off than the jumper, so a little paler.
    c.globalCompositeOperation = 'source-atop';
    c.globalAlpha = 0.2;
    c.fillStyle = p.haze;
    c.fillRect(-WIDE, -1, WIDE * 2, TALL + 1);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }

  /** `at` is the height they stand at, `every` the length after which they come round again. */
  draw(c: Ctx, hour: Hour, at: number, from: number, to: number, every: number, dt: number): void {
    this.age += dt;
    this.left = Math.max(0, this.left - dt);
    const now = this.left ? this.feeling : 'calm';
    for (const [i, { x, place }] of FRIENDS.entries()) {
      // Each a moment after the last, and up off the ground for the good ones.
      const late = this.age - i * 0.06, hop = now === 'yes' && late > 0 ? Math.abs(Math.sin(late * 9)) * (place === 'up' ? 0.11 : 0.03) : 0;
      for (let n = Math.floor((from - x - WIDE) / every); n * every + x < to + WIDE; n++) {
        const left = n * every + x - (WIDE / 2) * SMALL;
        if (left > to || left + WIDE < from) continue;
        c.save();
        c.translate(left, at + (place === 'bench' ? 0 : 0.1) + hop + (TALL - FLOOR) * SMALL);
        c.scale(SMALL, -SMALL);
        this.seen[i][late > 0 ? now : 'calm'].draw(c, hour, 0, 0, WIDE, TALL);
        c.restore();
      }
    }
  }
}
