import { el } from './dom';
import type { Entry } from './sim/book';
import type { Climb } from './sim/climb';
import { DEMOS } from './sim/demos';
import { wayOf } from './sim/moves';
import type { Trampoline } from './sim/trampoline';
import { howMany, type TrickInput } from './sim/tricks';

/** What to do with your thumbs, one step at a time. */
export interface Step {
  icon: 'down' | 'both' | 'up' | 'swipe' | 'across' | 'low' | 'other' | 'body' | 'whip';
  text: string;
  /** Finished, so the next step lights up. Only asked in the air. */
  done?: (s: Trampoline) => boolean;
  /** Which way a swipe goes: 1 the way the jumper faces, and how much it slants down. */
  way?: [ahead: number, down: number];
}

const flipsIn = (t: TrickInput): number => Math.max(0, Math.round((t.quarters + (t.from === 'feet' ? 0 : 0.01)) / 4));
const twists = (h: number): string => (h === 1 ? 'half a twist' : h === 2 ? 'one twist' : `${h % 2 ? `${(h - 1) / 2}½` : h / 2} twists`);
/** Anything there is a demonstration of: a trick, or one that takes the wall. */
export type Page = Entry | Climb;
export const isClimb = (e: Page): e is Climb => 'plan' in e;
export const twoThumbs = (e: Page): boolean => !isClimb(e) && !!(DEMOS[e.name].second || DEMOS[e.name].taps);

/** The steps for a trick. The first is always before landing, the second on the bed, the rest in the air. */
export function stepsFor(e: Entry): Step[] {
  const { t } = e, script = DEMOS[e.name], flips = flipsIn(t), back = !t.forward;
  const out: Step[] = [];
  const slant = script.slant ?? 0, small = Math.abs(script.swipe) < 30, long = Math.abs(script.swipe) > 100;
  if (script.flick) return [
    { icon: 'body', text: 'Bounce up' }, { icon: 'body', text: 'Take off' },
    { icon: 'swipe', way: [0, Math.sign(script.flick[1])], text: `Quick flick ${t.to === 'back' ? 'up' : 'down'}`, done: (s) => s.flat === t.to }, { icon: 'up', text: 'Lie flat' },
  ];
  const picks = t.quarters > 0 && !small, through = script.holds[0]?.[0] === 0; // chosen on the way down, and the thumb never leaves
  const way: Step['way'] = [back ? -1 : 1, Math.sign(slant)];
  const swipe = `${long ? 'long swipe' : 'swipe'}${slant > 0 ? ' slanting down' : slant < 0 ? ' slanting up' : ''}`;
  if (picks) out.push({
    icon: 'swipe', way,
    text: t.from !== 'feet' ? `Drop to your ${t.from}, and ${swipe} on the way` : script.second ? `Coming down, both thumbs, ${swipe}` : `Coming down, hold and ${swipe}`,
  }, through ? { icon: 'down', text: 'Keep holding' } : { icon: 'up', text: 'Let go at the lights' });
  else {
    if (t.from === 'feet') out.push({ icon: t.quarters ? 'down' : 'body', text: t.quarters ? 'Hold' : 'Bounce up' });
    else out.push({ icon: 'body', text: `Drop to your ${t.from === 'seat' ? 'seat' : t.from}` });
    out.push(t.quarters ? { icon: 'swipe', way, text: 'Short, slow slide' } : { icon: 'body', text: 'Take off' });
  }

  const total = Math.max(1, flips), free = flips ? wayOf(t.style, back).twists : 0;
  const landed = (s: Trampoline) => { const o = s.outlook(); return (o.flips >= total && o.good > 0.75) || s.hung > 0.15; };
  const kick: Step = { icon: 'other', text: 'Tap the other side to kick', done: (s) => s.kicked };
  const fold = (last: boolean, by: number): Step => ({
    icon: t.shape === 'pike' ? 'low' : 'down', text: t.shape === 'pike' ? 'Hold and slide down' : through && out.length === 2 ? 'Hold the tuck' : 'Hold to tuck',
    done: last ? landed : (s) => s.turned360 > by,
  });
  const release = (): Step => ({ icon: 'up', text: flips && t.shape !== 'layout' ? `Let go at ${howMany(total)}` : flips ? 'Let go, stay long' : 'Let go' });

  if (t.to === 'seat') out.push(...(t.twists.some(Boolean) ? [spin(t.twists[0])] : []), { icon: 'low', text: 'Hold and slide down till you sit' });
  else if (t.to !== 'feet') out.push(...(t.twists.some(Boolean) ? [spin(t.twists[0])] : []), { icon: 'up', text: 'Let go and lie flat' });
  else if (!flips) {
    const h = t.twists[0];
    if (h) out.push(spin(h));
    else if (!t.kick) out.push({ icon: t.shape === 'pike' ? 'low' : 'down', text: t.shape === 'pike' ? 'Hold and slide down' : 'Hold to tuck', done: (s) => s.vy < -2 });
    if (t.kick) out.push(kick);
    if (h || !t.kick) out.push(release());
  } else {
    let sum = 0;
    const own = t.twists.map((h, i) => Math.max(0, h - (i ? 0 : free)));
    if (own.some(Boolean)) {
      own.forEach((h, i) => {
        sum += t.twists[i];
        if (h && i && own[i - 1]) out.push({ icon: 'down', text: 'Tuck round', done: (s) => s.turned360 > i - 0.1 });
        if (h) out.push(spin(h, sum));
        else {
          const tuck = fold(i === total - 1, i + 0.7), before = out[out.length - 1];
          if (i && !own[i - 1]) before.done = tuck.done; // one long tuck
          else out.push(tuck);
        }
      });
      if (t.early) out.push({ icon: 'down', text: 'Hold to tuck', done: landed });
      if (t.kick) out.push(kick);
      out.push({ icon: 'up', text: 'Let go to land' });
    } else if (t.shape === 'layout') {
      out.push({ ...release(), done: t.kick ? (s) => (free ? s.turned360 > 0.5 : s.airTime > 0.15) : undefined });
      if (t.kick) out.push(kick);
    } else {
      for (let i = 0; i <= (t.stalls ?? 0); i++) {
        if (i) out.push({ icon: 'up', text: 'Let go and hang', done: (s) => s.hung > 0.22 });
        out.push(fold(i === (t.stalls ?? 0), i + 0.55));
      }
      out.push(release());
    }
  }
  return out;

  function spin(h: number, upTo = h): Step {
    return { icon: 'across', text: `Slide across: ${twists(h)}`, done: (s) => s.halfTwists >= upTo };
  }
}

/** Follows the game and knows which step is next. */
export class Guide {
  readonly steps: Step[];
  now = 0;
  private trying = false;
  private phase = '';

  constructor(readonly entry: Page) {
    this.steps = isClimb(entry) ? entry.steps : stepsFor(entry);
  }

  /** Call every frame. True when a different step lights up. */
  follow(s: Trampoline): boolean {
    const { entry } = this, was = this.now;
    if (isClimb(entry)) {
      const over = s.phase === 'air' && !s.springs, at = s.phase === 'wall' || s.phase === 'top' ? s.phase : over ? (s.outlook().good > 0.75 && s.airTime > 0.3 ? 'end' : 'off') : s.phase === 'bed' && s.surface === 'back' ? 'lie' : 'down';
      const i = entry.steps.findIndex((q) => q.at === at);
      if (i >= 0) this.now = i;
      else if (at !== 'end' && at !== 'off') this.now = Math.min(this.now, entry.steps.length - 1);
      return this.now !== was;
    }
    const { t } = entry;
    if (s.phase !== this.phase) {
      if (s.phase === 'air') this.trying = s.surface === t.from && (t.to === 'back' || t.to === 'front' || (t.quarters > 0) === s.spinning);
      this.phase = s.phase;
    }
    if (s.phase === 'bed') this.now = s.surface === t.from ? 1 : 0;
    else if (s.phase === 'flop' || !this.trying) {
      // A swipe can arrive a touch after take-off.
      if (s.phase === 'air' && t.quarters && s.spinning && s.surface === t.from) this.trying = true;
      this.now = 0;
    } else {
      this.now = Math.max(2, this.now);
      while (this.now < this.steps.length - 1 && this.steps[this.now].done?.(s)) this.now++;
    }
    return this.now !== was;
  }
}

const PATHS: Record<Step['icon'], string> = {
  down: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5" class="full"/>',
  up: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3.4 3.3"/>',
  swipe: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  across: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
  low: '<path d="M12 4v15M6 13l6 6 6-6"/>',
  other: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M12 4v16"/><circle cx="7.5" cy="12" r="1.8" class="full"/>',
  both: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M12 4v16"/><circle cx="7.5" cy="12" r="1.8" class="full"/><circle cx="16.5" cy="12" r="1.8" class="full"/>',
  whip: '<path d="M19 4v9q0 4-4 4H5M10 12l-5 5 5 5"/>',
  body: '<path d="M12 20V5M6 11l6-6 6 6"/>',
};
/** A line drawing of a step. Swipes point the way the thumb really goes on this screen. */
export function icon(step: Pick<Step, 'icon' | 'way'>, facing = 1): HTMLElement {
  const box = el('i', { className: 'move' });
  box.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[step.icon]}</svg>`;
  if (step.way) box.style.rotate = `${(Math.atan2(step.way[1] * 0.9, step.way[0] * facing) * 180) / Math.PI}deg`;
  return box;
}

/** The steps as a row, with the one to do now lit up. */
export class StepRow {
  readonly root = el('ol', { className: 'steps' });
  private facing = 0;
  constructor(private guide: Guide) {}

  show(facing: number): void {
    const { guide, root } = this;
    if (facing !== this.facing) {
      this.facing = facing;
      root.replaceChildren(...guide.steps.map((s) => el('li', {}, icon(s, facing), el('span', { textContent: s.text }))));
    }
    [...root.children].forEach((li, i) => {
      li.classList.toggle('now', i === guide.now);
      li.classList.toggle('past', i < guide.now);
    });
  }
}

/** The one thing most worth changing, from what was meant and what happened. */
export function advice(e: Entry, did: TrickInput, grade: string): string {
  const { t } = e, side = t.style === 'side' || t.style === 'raiz', got = did.style === 'side' || did.style === 'raiz';
  const flips = flipsIn(t), have = flipsIn(did), sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  if (did.from !== t.from) return t.from === 'feet' ? 'Start this one from your feet' : `Drop to your ${t.from} first`;
  if (t.quarters && !did.quarters) return t.to === 'feet' ? 'No flip that time. Hold and swipe on the way down' : `Flick ${t.to === 'back' ? 'up' : 'down'} while you are in the air, quick and short`;
  if (!t.quarters && did.quarters) return 'No swipe for this one. Just bounce straight up';
  if (t.quarters && did.forward !== t.forward) return 'Other way. Follow the arrow';
  if (t.to !== 'feet' && did.to === 'feet') return t.to === 'seat' ? 'Keep holding the pike until you sit' : `Flick ${t.to === 'back' ? 'up' : 'down'} while you are in the air, quick and short`;
  if (side && !got) return 'Put your other thumb down too, and keep it there while you swipe';
  if (!side && got) return 'Just one thumb down for the swipe';
  if (t.style !== did.style) {
    const down = t.style === 'cork' || t.style === 'raiz';
    return !t.style || t.style === 'side' ? 'Swipe straight across, with no slant' : `Slant the swipe ${down ? 'down' : 'up'} more, about halfway to straight ${down ? 'down' : 'up'}`;
  }
  if (grade === 'flop') return t.shape === 'layout' ? 'So close. Let go a little sooner' : `Let go when you see ${howMany(Math.max(1, flips))} by the jumper`;
  if (t.to === 'feet' && did.to !== 'feet') return 'Open up sooner, so your feet come round';
  if (have < flips) return t.twists.some(Boolean) ? 'One flip short. Tuck once the twist is done, or bounce higher' : t.shape === 'layout' ? 'One flip short. Make the swipe longer, or bounce higher' : 'One flip short. Slide up to tuck tighter, or bounce higher';
  if (have > flips) return 'One flip too many. Let go sooner';
  if (sum(did.twists) < sum(t.twists)) return 'Not enough twist. Slide sooner, or further';
  if (sum(did.twists) > sum(t.twists)) return 'Too much twist. Let go of the slide sooner';
  if (did.twists.join() !== t.twists.join()) return t.twists[0] < did.twists[0] ? 'Right twist, too early. Tuck first, then slide' : 'Right twist, too late. Slide as soon as you leave the bed';
  if (t.kick && !did.kick) return 'Now add the kick: tap the opposite side of the screen in the air';
  if (!t.kick && did.kick) return 'That one had a kick in it. Leave the other thumb out';
  if (t.early && !did.early) return 'Slide straight off the bed, then hold to tuck';
  if (!t.early && did.early) return 'Slide a little later, and leave out the tuck';
  if ((t.stalls ?? 0) !== (did.stalls ?? 0)) return t.stalls ? 'Let go between the two flips and hang for a moment' : 'Hold the whole way, with no gap';
  if (t.shape !== did.shape) return { tuck: 'Keep holding after the swipe to tuck', pike: 'Slide down while you hold, for the pike', layout: 'Let go after the swipe and stay long' }[t.shape];
  return 'Nearly. Have another go';
}
