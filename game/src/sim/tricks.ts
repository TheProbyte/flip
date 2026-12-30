/** What touched the bed. */
export type Surface = 'feet' | 'seat' | 'back' | 'front';
export type AirShape = 'tuck' | 'pike' | 'kick' | 'layout';

export interface TrickInput {
  from: Surface;
  to: Surface;
  /** Quarter turns of rotation, always positive. */
  quarters: number;
  forward: boolean; // relative to the way the jumper faced at take-off
  /** Half twists done during each flip, first to last. */
  twists: number[];
  shape: AirShape;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const COUNT = ['', '', 'double', 'triple', 'quad', 'quint'];
const count = (n: number) => COUNT[n] ?? `${n}x`;

/** Twist in words, as said on its own: "1½", "double full". Counted in half twists. */
function twistWord(h: number): string {
  if (h % 2) return h === 1 ? 'half' : `${(h - 1) / 2}½`;
  return h === 2 ? 'full' : `${count(h / 2)} full`;
}
/** Front flips have their own names for the odd twists. */
const FRONT_ODD: Record<number, string> = { 1: 'barani', 3: 'rudi', 5: 'randi', 7: 'adolph' };
const partWord = (h: number, forward: boolean) => (forward && FRONT_ODD[h]) || twistWord(h);

function flipName(flips: number, forward: boolean, twists: number[], shape: AirShape): string {
  const dir = forward ? 'front' : 'back';
  const total = sum(twists);

  if (flips === 1) {
    if (total) {
      if (forward) return FRONT_ODD[total] ?? `front ${twistWord(total)}`;
      return total % 2 ? `back ${twistWord(total)}` : twistWord(total);
    }
    if (shape === 'kick') return forward ? 'front split' : 'flash kick';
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
    .map((h, i) => (h ? `${partWord(h, forward && !(sum(twists.slice(0, i)) % 2))}-${place[i]}` : ''))
    .filter(Boolean)
    .join(' ');
  return flips === 2 ? parts : `${parts} ${base}`;
}

/** The trick's name, or '' for an ordinary bounce. */
export function nameTrick(t: TrickInput): string {
  const { from, to, quarters: q, forward, shape } = t;
  const h = sum(t.twists);
  const dir = forward ? 'front' : 'back';

  if (q === 0) {
    if (from === 'seat' && to === 'seat') return h === 1 ? 'Swivel hips' : h ? cap(`${twistWord(h)} to seat`) : 'Seat drop';
    if (to === 'seat') return h ? cap(`${twistWord(h)} to seat`) : 'Seat drop';
    if (to !== 'feet') return h ? cap(`${twistWord(h)} to ${to}`) : '';
    if (h) return cap(`${twistWord(h).replace(/ full$/, '')} turn`);
    return { tuck: 'Tuck jump', pike: 'Pike jump', kick: 'Split jump', layout: '' }[shape];
  }

  // Out of a drop, back up to the feet.
  if (to === 'feet' && from === 'back') {
    if (forward && q === 1) return h ? cap(`${twistWord(h)} to feet`) : '';
    if (forward && q % 4 === 1) {
      const n = (q - 1) / 4;
      return cap(`${n > 1 ? `${count(n)} ` : ''}${h ? `${partWord(h, true)} ` : ''}ball-out`);
    }
    if (!forward && q % 4 === 3) return cap(`${q > 3 ? `${count((q + 1) / 4)} ` : ''}${h ? `${twistWord(h)} ` : ''}kaboom`);
  }
  if (to === 'feet' && from === 'front') {
    if (!forward && q === 1) return h ? cap(`${twistWord(h)} to feet`) : '';
    if (!forward && q % 4 === 1) {
      const n = (q - 1) / 4;
      return cap(`${n > 1 ? `${count(n)} ` : ''}${h ? `${twistWord(h)} ` : ''}cody`);
    }
  }
  if (from === 'back' && to === 'back' && q === 2 && h === 1) return 'Cradle';

  const ends = to === 'feet' ? '' : ` to ${to === 'front' ? 'stomach' : to}`;
  if (q % 4 === 0) return cap(flipName(q / 4, forward, t.twists, shape) + ends);
  if (q === 1 && !h) return to === 'back' ? 'Back drop' : to === 'front' ? 'Front drop' : '';
  const amount = `${q >= 4 ? Math.floor(q / 4) : ''}${['', '¼', '½', '¾'][q % 4]}`;
  return cap(`${amount} ${dir}${h ? `, ${twistWord(h)} twist` : ''}${q === 1 ? ends : ''}`);
}
