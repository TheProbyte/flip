import type { Style } from './moves';

/** What touched the bed. */
export type Surface = 'feet' | 'seat' | 'back' | 'front';
export type AirShape = 'tuck' | 'pike' | 'layout';

export interface TrickInput {
  from: Surface;
  to: Surface;
  /** Quarter turns of rotation, always positive. */
  quarters: number;
  forward: boolean; // relative to the way the jumper faced at take-off
  /** Half twists done during each flip, first to last. */
  twists: number[];
  shape: AirShape;
  /** Times the body opened right up and hung there between two tucks or pikes. */
  stalls?: number;
  /** Thrown at a slant: tipped off axis, or kicked up one leg first. */
  style?: Style;
  /** A leg was kicked out in the air. */
  kick?: boolean;
  /** The one half twist came straight off the bed, so the rest is a front flip. */
  early?: boolean;
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const COUNT = ['', '', 'double', 'triple', 'quad', 'quint', 'sextuple', 'septuple', 'octuple', 'nonuple', 'decuple', 'undecuple', 'duodecuple'];
export const count = (n: number) => COUNT[n] ?? `${n}x`;
/** How many flips, as called out in the air. */
export const howMany = (n: number) => (n === 1 ? 'Single' : cap(count(n)));

/** Twist in words, as said on its own: "1½", "double full". Counted in half twists. */
function twistWord(h: number): string {
  if (h % 2) return h === 1 ? 'half' : `${(h - 1) / 2}½`;
  return h === 2 ? 'full' : `${count(h / 2)} full`;
}
/** Front flips have their own names for the odd twists. */
const FRONT_ODD: Record<number, string> = { 1: 'barani', 3: 'rudi', 5: 'randi', 7: 'adolph', 9: 'frydolph' };
const partWord = (h: number, forward: boolean) => (forward && FRONT_ODD[h]) || twistWord(h);

function flipName(flips: number, forward: boolean, twists: number[], shape: AirShape): string {
  const dir = forward ? 'front' : 'back';
  const total = sum(twists);

  if (flips === 1) {
    if (total) {
      if (forward) return FRONT_ODD[total] ?? `front ${twistWord(total)}`;
      return total % 2 ? `back ${twistWord(total)}` : twistWord(total);
    }
    return `${dir} ${shape}`;
  }

  const base = `${count(flips)} ${dir}`;
  if (!total) {
    if (shape === 'layout') return forward ? `${base} layout` : `${count(flips)} layout`;
    return shape === 'pike' ? `${base} pike` : base;
  }
  if (flips > 3) return `${base}, ${total / 2} twist${total > 2 ? 's' : ''}`;

  // Name each flip that had twist in it by its place: in, mid or out.
  const place = flips === 2 ? ['in', 'out'] : ['in', 'mid', 'out'];
  const key = `${flips}${forward ? 'f' : 'b'}${twists.join('')}`;
  if (key === '2b24') return 'miller';
  if (key === '2b44') return 'killer';
  if (key === '3f001') return 'triffis';
  const parts = twists
    // An odd half twist turns a back into a front for the next flip: half-in rudi-out.
    .map((h, i) => {
      const odd = sum(twists.slice(0, i)) % 2 > 0;
      return h ? `${partWord(h, forward ? !odd : odd && h > 1)}-${place[i]}` : '';
    })
    .filter(Boolean)
    .join(' ');
  return flips === 2 ? parts : `${parts} ${base}`;
}

/** Corks and B-twists are counted by their twists; gainers and websters by what follows the kick. */
function styled(t: TrickInput, style: Style, flips: number): string {
  const { forward, shape } = t, h = sum(t.twists);
  const plain = nameTrick({ ...t, style: undefined });
  const inner = plain === 'Coca-Cola' ? plain : plain.charAt(0).toLowerCase() + plain.slice(1);
  if (style === 'cork') {
    if (flips === 2 && !forward && t.twists[0] === 2) return t.twists[1] ? `Cork-in ${partWord(t.twists[1], false)}-out` : 'Snatch cannon';
    if (flips > 1 || !h || h % 2) return `Corked ${inner}`;
    return cap(`${count(h / 2)} ${forward ? 'B-twist' : 'cork'}`.trim());
  }
  if (style === 'side') {
    if (flips > 1) return h ? `Side ${inner}` : `${cap(count(flips))} side flip`;
    if (!h) return shape === 'layout' ? 'Aerial' : 'Side flip';
    return h % 2 ? `Aerial ${twistWord(h)}` : cap(`${count(h / 2)} aerial twist`.trim());
  }
  if (style === 'raiz') { // both turn half round on their own
    const name = forward ? 'Butterfly kick' : 'Raiz';
    return flips > 1 ? `${name} ${inner}` : h < 2 ? name : h === 3 && !forward ? 'Raiz twist' : `${name} ${twistWord(h)}`;
  }
  const kick = forward ? 'Webster' : 'Gainer';
  if (flips > 1) return forward && !h && shape === 'tuck' && !t.stalls ? `${cap(count(flips))} ${kick}` : `${kick} ${inner}`;
  if (!h) return shape === 'tuck' ? kick : `${kick} ${shape}`;
  return `${kick} ${twistWord(h)}`;
}

/** Kicks in the air: some have names of their own, the rest say so at the end. */
function kicked(t: TrickInput): string {
  const h = sum(t.twists), name = nameTrick({ ...t, kick: false });
  if (t.to !== 'feet') return name;
  if (t.quarters === 0) return h ? `${h * 180} kick` : 'Jump kick';
  if (t.quarters === 4 && t.from === 'feet' && !h && !t.forward) {
    if (!t.style) return 'Flashkick';
    if (t.style === 'gainer') return 'Gainer switch';
  }
  if (t.style === 'cork' && t.quarters === 4 && h === 2) return t.forward ? 'Shuriken twist' : 'Boxcutter';
  return name && !/kick|raiz/i.test(name) ? `${name} kick` : name;
}

/** The trick's name, or '' for an ordinary bounce. */
export function nameTrick(t: TrickInput): string {
  if (t.kick) return kicked(t);
  const { from, to, quarters: q, forward, shape } = t;
  const h = sum(t.twists);

  // Down onto the bed is named for the landing alone, however it got there.
  if (to === 'seat') return from === 'seat' && q === 0 && h ? (h === 1 ? 'Swivel hips' : 'Roller') : 'Seat drop';
  if (to !== 'feet') return from === 'back' && to === 'back' && q === 2 && h === 1 ? 'Cradle' : to === 'back' ? 'Back drop' : 'Front drop';

  if (q === 0) {
    if (h) return cap(`${twistWord(h).replace(/ full$/, '')} turn`);
    return { tuck: 'Tuck jump', pike: 'Pike jump', layout: '' }[shape];
  }

  // Up out of a drop. A quarter turn is just standing up again.
  if (from === 'back' || from === 'front') {
    if (q === 1) return '';
    const home = (from === 'back') === forward; // the short way round to the feet
    const flips = home ? (q - 1) / 4 : (q + 1) / 4;
    const many = flips > 1 ? `${count(flips)} ` : '';
    const twist = h ? `${partWord(h, forward)} ` : '';
    if (from === 'front') return cap(`${many}${twist}${forward ? 'front out' : 'cody'}`);
    return cap(`${many}${twist}${forward ? 'ball-out' : 'kaboom'}`);
  }
  const flips = Math.round(q / 4);
  if (t.style && flips) return styled(t, t.style, flips);
  if (t.stalls && flips > 1 && !h) {
    // Flip, open and hang, flip again.
    const kind = `${forward ? 'front ' : ''}${shape === 'pike' ? 'pike ' : ''}coca-cola`;
    return cap(flips === 2 ? kind : `${count(flips)} ${kind}`).replace(/coca-cola/i, 'Coca-Cola');
  }
  if (t.early && flips === 1 && !forward && h === 1) return 'Arabian';
  return cap(flipName(flips, forward, t.twists, shape));
}
