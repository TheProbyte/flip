export interface TrickInput {
  flips: number; // whole somersaults
  forward: boolean; // relative to the way the jumper faced at take-off
  halfTwists: number;
  tucked: boolean; // tucked at any point
  twistedEarly: boolean; // most of the twist came before the halfway point
}

export interface Trick {
  /** Stable id for the trick book. */
  id: string;
  name: string;
}

const COUNT = ['', '', 'Double', 'Triple', 'Quad', 'Quint'];
const HALVES = ['', 'half', 'full', '1½', 'double', '2½', 'triple', '3½', 'quad'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const twistWord = (h: number) => HALVES[h] ?? `${h / 2}x`;

/** Names with real trampoline history. Key: flips, direction, half twists. */
const FAMOUS: Record<string, string> = {
  '1f1': 'Barani', '1f3': 'Rudi', '1f5': 'Randi', '1f7': 'Adolph',
  '1b2': 'Full', '1b4': 'Double full', '1b6': 'Triple full',
  '2b4': 'Full-in full-out', '2b6': 'Miller', '2b8': 'Killer',
  '2f3': 'Rudi-out', '3f1': 'Triffis',
};

export function nameTrick(t: TrickInput): Trick {
  const id = `${t.flips}${t.forward ? 'f' : 'b'}${t.halfTwists}`;
  if (t.flips === 0) {
    if (t.halfTwists) return { id: `0t${t.halfTwists}`, name: `${cap(twistWord(t.halfTwists))} turn` };
    return t.tucked ? { id: '0tuck', name: 'Tuck jump' } : { id: '0', name: '' };
  }
  if (id === '2b2') {
    return t.twistedEarly ? { id: '2b2i', name: 'Full-in' } : { id: '2b2o', name: 'Full-out' };
  }
  if (id === '2f1' ) {
    return t.twistedEarly ? { id: '2f1i', name: 'Barani-in' } : { id: '2f1o', name: 'Barani-out' };
  }
  if (FAMOUS[id]) return { id, name: FAMOUS[id] };

  const dir = t.forward ? 'front' : 'back';
  const count = t.flips === 1 ? '' : (COUNT[t.flips] ?? `${t.flips}x`);
  const twist = t.halfTwists ? `, ${twistWord(t.halfTwists)} twist` : '';
  const shape = !t.tucked && !t.halfTwists ? ' layout' : t.flips === 1 ? ' flip' : '';
  return { id: id + (shape === ' layout' ? 'L' : ''), name: cap(`${count} ${dir}${shape}${twist}`.trim()) };
}
