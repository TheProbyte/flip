import { Floor, floorTuning } from '../src/sim/floor';
import { Spot, spotTuning } from '../src/sim/spot';
import { STEP, type Controls, type GameEvent } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';

/** '' lets go at the lights with no swipe. The rest swipe while it is coming, then hold for a tuck, or slide to twist. */
export type Move = '' | { x: number; y?: number; hold?: number; twist?: number; second?: boolean };

/** Plays the moves as a thumb would, then takes it away. */
export function pass(moves: Move[], each?: (s: Floor, c: Controls) => void, s = new Floor(floorTuning(DEFAULTS))) {
  const events: GameEvent[] = [];
  let n = 0, since = 0, wait = false, over = 0;
  for (let i = 0; i < 240 * 30 && over < 120; i++) {
    const { phase, airTime } = s, m = moves[n], prev = n ? moves[n - 1] : '';
    const coming = phase === 'run' || phase === 'link' || phase === 'bed' || (phase === 'air' && s.vy < 0 && (s instanceof Spot ? s.height < 0.62 && airTime > 0.25 + ((prev && prev.hold) || 0) : s.height < 1));
    const c: Controls = { down: false, dx: 0, dy: 0 };
    if (phase !== 'bed') wait = false;
    if (phase === 'stand') {
      c.down = !events.length && i > 60;
      over += events.length ? 1 : 0;
      since = 0;
    } else if (phase === 'air' && prev && !coming) {
      c.down = airTime > 0.2 && airTime < 0.2 + (prev.hold ?? 0);
      c.dx = airTime > 0.3 ? prev.twist ?? 0 : 0;
      since = 0;
    } else if (n < moves.length && coming && !wait) {
      since += STEP;
      c.down = true;
      if (m) {
        const k = Math.min(1, Math.max(0, since - 0.05) / 0.1);
        [c.dx, c.dy, c.second] = [m.x * k, (m.y ?? 0) * k, !!m.second];
      }
      if (phase === 'bed' && s.countdown >= 1) {
        [c.down, wait, since] = [false, true, 0];
        n++;
      }
    }
    each?.(s, c);
    s.step(c);
    events.push(...s.events.splice(0));
  }
  const names = events.flatMap((e) => (e.type === 'link' ? [e.name] : e.type === 'pit' ? [e.trick] : e.type === 'land' ? [e.grade === 'flop' ? 'crash' : e.trick] : []));
  return { s, events, names, stuck: events.find((e) => e.type === 'stick') };
}
/** The same on flat ground. */
export const trick = (moves: Move[], each?: (s: Floor, c: Controls) => void) => pass(moves, each, new Spot(spotTuning(DEFAULTS)));
/** A clear swipe, px. */
export const R = 80;
