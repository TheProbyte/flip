import { nameTrick, type AirShape, type Surface, type TrickInput } from './tricks';

/** Every trick in the book. Names come from the same code that names a landing, so they can't drift apart. */
export interface Entry {
  name: string;
  how: string;
  t: TrickInput;
}
export interface Group {
  title: string;
  entries: Entry[];
}

type More = Partial<Pick<TrickInput, 'from' | 'to' | 'quarters' | 'stalls' | 'style' | 'kick' | 'early'>>;
function entry(how: string, dir: 'back' | 'front', twists: number[], shape: AirShape = 'tuck', more: More = {}): Entry {
  const t: TrickInput = { from: 'feet', to: 'feet', quarters: twists.length * 4, forward: dir === 'front', twists, shape, ...more };
  return { name: nameTrick(t), how, t };
}
const jump = (how: string, h: number, shape: AirShape = 'layout', to: Surface = 'feet', from: Surface = 'feet') =>
  entry(how, 'back', [h], shape, { quarters: 0, to, from });
const out = (how: string, from: Surface, dir: 'back' | 'front', quarters: number, twists: number[], shape: AirShape = 'tuck') =>
  entry(how, dir, twists, shape, { from, quarters });

const cork = (how: string, dir: 'back' | 'front', twists: number[]) => entry(how, dir, twists, 'layout', { style: 'cork' });
const kick = (how: string, dir: 'back' | 'front', twists: number[], shape: AirShape = 'tuck') => entry(how, dir, twists, shape, { style: 'gainer' });

const two = (how: string, dir: 'back' | 'front', twists: number[], style: 'side' | 'raiz', shape: AirShape = 'layout') => entry(how, dir, twists, shape, { style });
const tap = (how: string, twists: number[], more: More = {}) => entry(how, 'back', twists, 'layout', { kick: true, ...more });

export const BOOK: Group[] = [
  { title: 'Jumps', entries: [
    jump('Bounce straight up, then hold and let go before you land.', 0, 'tuck'),
    jump('Bounce straight up, hold and slide down.', 0, 'pike'),
    jump('Slide across a little in the air, then let go.', 1),
    jump('Slide across and hold for one whole turn.', 2),
    jump('Slide further, so there is time for one and a half.', 3),
    jump('Slide right across for two whole turns.', 4),
  ] },
  { title: 'Drops', entries: [
    jump('Pike late and keep holding until you sit on the bed.', 0, 'pike', 'seat'),
    entry('Flick up in the air, and you lie back to land on your back. It works in the middle of a flip too.', 'back', [0], 'layout', { quarters: 1, to: 'back' }),
    entry('Flick down in the air, and you tip forward onto your stomach. It works in the middle of a flip too.', 'front', [0], 'layout', { quarters: 1, to: 'front' }),
    jump('From a seat drop, half turn and sit down again.', 1, 'pike', 'seat', 'seat'),
    jump('From a seat drop, a full turn and sit down again.', 2, 'pike', 'seat', 'seat'),
  ] },
  { title: 'Out of a drop', entries: [
    out('From your back, swipe forward and tuck round to your feet.', 'back', 'front', 5, [0]),
    out('A ball-out with a half twist on the way.', 'back', 'front', 5, [1]),
    out('A ball-out with one and a half twists.', 'back', 'front', 5, [3]),
    out('Coming down onto your back, hold and swipe back. Keep holding to tuck, and let go at Single.', 'back', 'back', 3, [0]),
    out('A kaboom with a full twist.', 'back', 'back', 3, [2]),
    out('From your front, swipe back and tuck.', 'front', 'back', 5, [0]),
    out('A cody with a full twist.', 'front', 'back', 5, [2]),
    out('From your back, forward for one flip more than a ball-out.', 'back', 'front', 9, [0, 0]),
    out('From your front, back for one flip more than a cody.', 'front', 'back', 9, [0, 0]),
  ] },
  { title: 'Back flips', entries: [
    entry('Swipe back, behind the jumper, when the lights meet. Keep holding to tuck.', 'back', [0]),
    entry('Swipe back, then hold and slide down.', 'back', [0], 'pike'),
    entry('Swipe back and let go. Stay long and float it round.', 'back', [0], 'layout'),
    entry('Swipe back, then slide across for half a twist.', 'back', [1]),
    entry('Half a twist straight off the bed, then hold to tuck it round forwards.', 'back', [1], 'tuck', { early: true }),
    entry('Swipe back, slide across, let go after one twist.', 'back', [2]),
    entry('A full with half a twist more.', 'back', [3]),
    entry('Slide further so two twists fit in one flip.', 'back', [4]),
    entry('Slide right across, and start as soon as you leave the bed.', 'back', [6]),
    entry('Four twists in one flip. Full slide, straight away, from up high.', 'back', [8]),
  ] },
  { title: 'Front flips', entries: [
    entry('Swipe forward, the way the jumper faces, when the lights meet. Keep holding to tuck.', 'front', [0]),
    entry('Swipe forward, then hold and slide down.', 'front', [0], 'pike'),
    entry('Swipe forward and let go. Stay long.', 'front', [0], 'layout'),
    entry('A front with half a twist, so you see the bed all the way.', 'front', [1]),
    entry('A front with one twist.', 'front', [2]),
    entry('A front with one and a half twists.', 'front', [3]),
    entry('A front with two and a half twists. Slide far.', 'front', [5]),
    entry('A front with three and a half twists. Slide all the way.', 'front', [7]),
    entry('A front with four and a half twists. Go high and wrap up at once.', 'front', [9]),
  ] },
  { title: 'Off axis', entries: [
    cork('Swipe back and down at a slant, then let go. The twist comes with it.', 'back', [2]),
    cork('Throw a cork, then slide across for a second twist.', 'back', [4]),
    cork('Throw a cork and slide right across for three twists.', 'back', [6]),
    entry('Throw a cork, then tuck a second flip.', 'back', [2, 0], 'tuck', { style: 'cork' }),
    cork('Swipe forward and down at a slant, then let go.', 'front', [2]),
    cork('Throw a B-twist, then slide across for a second twist.', 'front', [4]),
    cork('Throw a B-twist and slide right across for three.', 'front', [6]),
  ] },
  { title: 'Gainers and websters', entries: [
    kick('Swipe back and up at a slant to kick one leg through. Hold to tuck.', 'back', [0]),
    kick('Swipe back and up, let go and stay long.', 'back', [0], 'layout'),
    kick('A gainer with one twist.', 'back', [2]),
    kick('A gainer with two twists.', 'back', [4]),
    kick('Keep the tuck and let go at Double.', 'back', [0, 0]),
    kick('Swipe forward and up at a slant. Hold to tuck.', 'front', [0]),
    kick('A webster with half a twist.', 'front', [1]),
    kick('A webster with one twist.', 'front', [2]),
    kick('Keep the tuck and let go at Double.', 'front', [0, 0]),
  ] },
  { title: 'Double backs', entries: [
    entry('Keep holding the tuck and let go at Double.', 'back', [0, 0]),
    entry('A double back in a pike.', 'back', [0, 0], 'pike'),
    entry('Make the swipe extra long, then let go and stay long for both flips.', 'back', [0, 0], 'layout'),
    entry('Tuck one flip, let go and hang, then tuck again.', 'back', [0, 0], 'tuck', { stalls: 1 }),
    entry('The same with two pikes.', 'back', [0, 0], 'pike', { stalls: 1 }),
    entry('Twist once in the first flip, then tuck the second.', 'back', [2, 0]),
    entry('Tuck the first flip, then twist once in the second.', 'back', [0, 2]),
    entry('Half a twist in each flip.', 'back', [1, 1]),
    entry('One twist in each flip.', 'back', [2, 2]),
    entry('Half a twist first, then one and a half.', 'back', [1, 3]),
    entry('One twist first, then two.', 'back', [2, 4]),
    entry('Two twists in each flip.', 'back', [4, 4]),
  ] },
  { title: 'Double fronts', entries: [
    entry('Swipe forward, hold the tuck and let go at Double.', 'front', [0, 0]),
    entry('A double front in a pike.', 'front', [0, 0], 'pike'),
    entry('Tuck one front, hang open, tuck another.', 'front', [0, 0], 'tuck', { stalls: 1 }),
    entry('A double front with half a twist in the second flip.', 'front', [0, 1]),
    entry('A double front with one and a half twists in the second.', 'front', [0, 3]),
    entry('A double front with two and a half twists in the second.', 'front', [0, 5]),
  ] },
  { title: 'Triples and more', entries: [
    entry('Hold the tuck until Triple.', 'back', [0, 0, 0]),
    entry('Three fronts in one tuck.', 'front', [0, 0, 0]),
    entry('Three flips in a pike.', 'back', [0, 0, 0], 'pike'),
    entry('A triple front with half a twist in the last flip.', 'front', [0, 0, 1]),
    entry('A triple back with the twist in the first flip.', 'back', [2, 0, 0]),
    entry('A triple back with the twist in the last flip.', 'back', [0, 0, 2]),
    entry('Three flips, hanging open between each.', 'back', [0, 0, 0], 'tuck', { stalls: 2 }),
    entry('Hold on for four.', 'back', [0, 0, 0, 0]),
  ] },
  { title: 'Two thumbs: side flips', entries: [
    two('Hold with both thumbs, one each side of the screen, and swipe with one. Legs go over wide, no hands.', 'back', [0], 'side'),
    two('The same, but keep holding to tuck.', 'back', [0], 'side', 'tuck'),
    two('Throw an aerial, then slide across for one twist.', 'back', [2], 'side'),
    two('Hold with both thumbs and swipe one back and down at a slant.', 'back', [1], 'raiz'),
    two('Throw a raiz, then slide across for one more twist.', 'back', [3], 'raiz'),
    two('Hold with both thumbs and swipe one forward and down at a slant. Chest to the floor.', 'front', [1], 'raiz'),
    two('Hold with both thumbs, swipe, keep the tuck and let go at Double.', 'back', [0, 0], 'side', 'tuck'),
  ] },
  { title: 'Two thumbs: kicks', entries: [
    tap('Near the top of a plain bounce, tap the opposite side of the screen from your usual thumb.', [0], { quarters: 0 }),
    tap('Slide for one turn, then tap the opposite side to kick.', [2], { quarters: 0 }),
    tap('One and a half turns, and tap the opposite side to kick.', [3], { quarters: 0 }),
    tap('Two turns, sliding right across, and tap the opposite side to kick.', [4], { quarters: 0 }),
    tap('Throw a back layout and tap the opposite side of the screen as you go over.', [0]),
    tap('Throw a gainer and tap the opposite side as you go over: the legs switch.', [0], { style: 'gainer' }),
    tap('A full, then tap the opposite side on the way out.', [2]),
    tap('A cork, then tap the opposite side on the way out, for a hook at the end.', [2], { style: 'cork' }),
    entry('A B-twist, then tap the opposite side on the way out.', 'front', [2], 'layout', { style: 'cork', kick: true }),
  ] },
];

export const ENTRIES: Entry[] = BOOK.flatMap((g) => g.entries);
