import { makeAsk, placeOf, PLACES, worth, type Ask } from './asks';
import { GIFTS, had, nextGift } from './looks';
import { el, Panel } from './dom';
import { Figure } from './render/figure';
import { BED, WALL as FACE } from './render/palette';
import { Guide, icon, isClimb, StepRow, twoThumbs, type Page, type Step } from './guide';
import { store, type Save } from './save';
import { BOOK, ENTRIES } from './sim/book';
import type { Joints } from './sim/body';
import { Climber, CLIMBS } from './sim/climb';
import { Demo } from './sim/demo';
import { DEMOS } from './sim/demos';
import { STEP } from './sim/trampoline';
import { WALL_H, WALL_X } from './sim/wall';
import { fitTo, giftPicture, isPlace, leavePage, Picker, PLACE_NAMES, Places, price, showNew, Wardrobe } from './wardrobe';

type Tab = 'tricks' | 'looks' | 'world' | 'pick';
/** The trick book: every trick played out with the thumb that does it, the combo to land, and all there is to wear and play on. */
export class Book extends Panel {
  private tab: Tab = 'tricks';
  private shown = ''; // the trick playing
  private playing: HTMLElement | null = null;
  private pictures!: Pictures;
  private wardrobe: Wardrobe;
  private places: Places;
  private picker: Picker;

  constructor(root: HTMLElement, private save: Save, changed: () => void, private practise: (e: Page) => void, dressUp: () => void) {
    super(root, () => this.sheet(), changed);
    this.wardrobe = new Wardrobe(save, dressUp);
    this.places = new Places(save, dressUp);
    this.picker = new Picker(save, () => this.turnTo('tricks'));
  }

  /** Opens on the tricks, on choosing what to unlock next, or right at something new. */
  openAt(tab: 'tricks' | 'pick' | { key: string }): void {
    if (tab === 'pick') this.picker.turnTo(placeOf(this.save));
    if (typeof tab === 'string') this.tab = tab;
    else {
      this.tab = isPlace(tab.key) ? 'world' : 'looks';
      this.wardrobe.goTo(tab.key);
    }
    this.open();
    if (typeof tab !== 'string') showNew(this.root);
  }

  private turnTo(tab: Tab): void {
    leavePage(this.save);
    this.tab = tab;
    this.shown = '';
    this.redraw();
    this.root.scrollTop = 0;
    if (tab === 'looks' || tab === 'world') showNew(this.root);
  }

  close(): void {
    leavePage(this.save);
    store(this.save);
    super.close();
  }

  private sheet(): Node[] {
    const done = el('button', { textContent: 'Done', onclick: () => this.close() });
    const tab = (id: Tab, label: string) => {
      const b = el('button', { textContent: label, onclick: () => this.turnTo(id) });
      b.setAttribute('aria-pressed', String(this.tab === id));
      b.classList.toggle('news', id !== 'tricks' && this.save.unseen.some((k) => isPlace(k) === (id === 'world')));
      return b;
    };
    this.playing = null;
    if (this.tab === 'pick') return [
      el('div', { className: 'bar' }, el('h2', { textContent: 'Go for what next?' }), el('button', { textContent: 'Back', onclick: () => this.turnTo('tricks') })),
      ...this.picker.build(),
    ];
    return [
      el('div', { className: 'bar' }, el('div', { className: 'tabs' }, tab('tricks', 'Tricks'), tab('looks', 'Character'), tab('world', 'World')), done),
      ...(this.tab === 'tricks' ? this.tricks() : this.tab === 'looks' ? this.wardrobe.build() : this.places.build()),
    ];
  }

  private tricks(): Node[] {
    const { tricks, combo } = this.save;
    const got = ENTRIES.filter((e) => tricks[e.name]).length;
    const all = el('progress', { max: ENTRIES.length, value: got });
    all.setAttribute('aria-label', 'Tricks landed');
    const out: Node[] = [this.line(), this.goals(), this.how(), el('div', { className: 'total' },
      el('p', {}, el('b', { textContent: `${got}` }), ` of ${ENTRIES.length} tricks landed`), all)];
    this.pictures = new Pictures(this.root);
    for (const g of BOOK) {
      const list = el('ul', { className: 'tricks' });
      for (const e of g.entries) list.append(this.row(e));
      const n = g.entries.filter((e) => tricks[e.name]).length;
      out.push(el('h3', {}, g.title, el('small', { textContent: `${n}/${g.entries.length}` })), list);
    }
    const list = el('ul', { className: 'tricks wall' });
    for (const e of CLIMBS) list.append(this.row(e));
    out.splice(placeOf(this.save) === 'wall' ? 4 : out.length, 0, el('h3', {}, 'With the wall', el('small', { textContent: `${CLIMBS.filter((e) => tricks[e.name]).length}/${CLIMBS.length}` })), list);
    const others = Object.entries(tricks).filter(([name]) => !CLIMBS.some((e) => e.name === name) && !ENTRIES.some((e) => e.name === name)).sort((a, b) => b[1] - a[1]);
    if (others.length) {
      const list = el('div', { className: 'found' });
      for (const [name, n] of others) list.append(el('span', { textContent: name }), el('span', { textContent: `${n}` }));
      out.push(el('h3', { textContent: 'Your own' }), list);
    }
    if (combo.length > 1) {
      out.push(el('h3', { textContent: 'Best combo' }),
        el('p', { textContent: `${combo.length} tricks: ${combo.slice(0, 12).join(' × ')}${combo.length > 12 ? ' …' : ''}` }));
    }
    return out;
  }

  /** Every control in one place, folded away. */
  private how(): Node {
    const MOVES: [Pick<Step, 'icon' | 'way'>, string, string][] = [
      [{ icon: 'down' }, 'Hold on the way down', 'Let go when the two lights meet to jump higher'],
      [{ icon: 'swipe', way: [-1, 0] }, 'Swipe while you hold', 'Close to the trampoline, that picks a flip. You have until it is nearly at its lowest'],
      [{ icon: 'swipe', way: [1, 0] }, 'Or flick high up', 'A quick flick on the way down picks your next trick early. Hold and slide still twists'],
      [{ icon: 'swipe', way: [-1, 1] }, 'Swipe slanting down', 'Backwards a cork, forwards a B-twist'],
      [{ icon: 'swipe', way: [-1, -1] }, 'Swipe slanting up', 'Backwards a gainer, forwards a webster'],
      [{ icon: 'low' }, 'Swipe straight down', 'Stay low, and your next flip spins faster. Straight up jumps higher'],
      [{ icon: 'whip' }, 'Curve down, then across', 'One smooth swipe for a low, fast flip. The higher you came from, the faster it spins'],
      [{ icon: 'up' }, 'Let go at the lights', 'A stronger throw. Or keep holding, and you tuck as soon as you leave'],
      [{ icon: 'down' }, 'Hold in the air', 'Loose tuck. Let go when you see Single or Double'],
      [{ icon: 'body' }, 'Slide up while tucked', 'Tight tuck. Spins about a third faster'],
      [{ icon: 'across' }, 'Slide left or right in the air', 'Twist. Further is faster. Back inside the ring tucks again'],
      [{ icon: 'low' }, 'Slide down in the air', 'Pike'],
      [{ icon: 'swipe', way: [0, -1] }, 'Quick flick up in the air', 'Land on your back. Down is for your stomach, and the same flick again puts you back on your feet. Works in the middle of a flip'],
    ];
    const WALL: typeof MOVES = [
      [{ icon: 'up' }, 'Hold, let go at the lights', 'You land on your back here, so your feet run up the wall. Then you drop back down'],
      [{ icon: 'swipe', way: [0, -1] }, 'Swipe up first', 'Run up and stand on top'],
      [{ icon: 'swipe', way: [1, 0] }, 'Swipe right first', 'Flip on to the top'],
      [{ icon: 'swipe', way: [-1, 0] }, 'Swipe left first', 'Flip off the wall. Hold in the air to tuck, or slide to twist'],
      [{ icon: 'down' }, 'On top, touch and let go', 'Drop back in. Swipe left or right instead to flip in, and slant it for a cork or a gainer'],
      [{ icon: 'swipe', way: [0, 1] }, 'Quick flick down in the air', 'Land on your feet instead'],
    ];
    const SPOT: typeof MOVES = [
      [{ icon: 'up' }, 'Hold to run, let go at the lights', 'A tornado kick. Slide left or right in the air for a 720 or a 900'],
      [{ icon: 'swipe', way: [-1, 0] }, 'Swipe before you let go', 'The same swipes as everywhere else. Slanted ones go off one leg, straight ones off two'],
      [{ icon: 'down' }, 'Hold again before you land', 'You come down on the leg that trick lands on and go straight into the next one'],
      [{ icon: 'low' }, 'Thumb off as you land', 'Both feet down, and you stick it'],
    ];
    const LINKS: [string, string][] = [
      ['J-step', 'The way in. Two steps round a curve turn your back to where you are going, so a cork or a backflip travels backward'],
      ['Wrap', 'Land on one leg and swing the other round the outside as you turn. Gainer into cork, webster into cork'],
      ['Swingthrough', 'Land on one leg, swing the other past without touching, and take off from the leg you landed on. Cork into cork'],
      ['Reversal', 'The same, but the free foot taps the ground on its way. Happens when the landing was sketchy'],
      ['Vanish', 'Land on one leg, step onto the other and take off from that. B-twist into webster'],
      ['Pop', 'Land one foot then the other, and jump off both. Cork into full'],
      ['Reverse pop', 'Land on both, leave from one. Backflip into cork'],
      ['Punch', 'Two feet to two feet, straight back up'],
    ];
    const OTHER: typeof MOVES = [
      [{ icon: 'both' }, 'Both down when you swipe', 'Side flips: aerial, raiz, butterfly kick'],
      [{ icon: 'other' }, 'Tap it in the air', 'Kick'],
    ];
    const list = (m: typeof MOVES) => el('ul', {}, ...m.map(([i, what, does]) => el('li', {}, icon(i), el('div', {}, el('b', { textContent: what }), el('span', { textContent: does })))));
    return el('details', { className: 'how' }, el('summary', { textContent: 'How to play' }),
      el('h4', { textContent: 'One thumb, anywhere on the screen' }), list(MOVES),
      el('h4', { textContent: 'By the wall' }), list(WALL),
      el('h4', { textContent: 'On the tricking spot' }), list(SPOT),
      el('h4', { textContent: 'Getting from one trick to the next' }), el('p', { textContent: 'These happen by themselves. Which one you get depends on the two tricks, and each different one in a run is worth more than the last.' }),
      el('ul', {}, ...LINKS.map(([what, does]) => el('li', {}, el('div', {}, el('b', { textContent: what }), el('span', { textContent: does }))))),
      el('h4', { textContent: 'Your other thumb' }),
      el('p', { textContent: "Optional. Use the opposite side of the screen from the thumb you swipe with, so it doesn't matter which hand is which." }), list(OTHER));
  }

  private line(): Node {
    const { save } = this, place = placeOf(save), ask = (save.asks[place] ??= makeAsk(place, 0, save));
    const card = el('div', { className: 'card' }, el('h3', { textContent: { cliff: ask.tricks.length > 1 ? 'Combo into a dive' : 'Dive to do', floor: 'Combo for the track', spot: 'Combo for the grass', wall: 'Combo for the wall', bed: 'Combo to land' }[place] }), lineText(ask, 0));
    card.append(el('p', { textContent: `Worth ${worth(ask)} point${worth(ask) > 1 ? 's' : ''}. ${place === 'cliff' ? `${ask.tricks.length > 1 ? 'Go straight from the trampoline into the dive, without a plain bounce between. Tap Jump off during the last trick. ' : ''}Fold in time and it counts.` : 'In a row, without a plain bounce between.'} ${place === 'cliff' ? '' : 'Any five different tricks in a row count too. '}${save.lines ? `${save.lines} landed so far.` : ''}` }));
    if (place === 'spot' && ask.tricks.some((t) => /kick$/.test(t) && !/^Butterfly/.test(t))) card.append(el('p', { textContent: 'For a kick, hold and let go without a swipe. It is a 540 when your thumb is down again before you land, and a tornado kick when it isn\'t.' }));
    const from: Page[] = place === 'wall' ? [...CLIMBS, ...ENTRIES] : ENTRIES;
    const known = [...new Set(ask.tricks)].map((name) => from.find((e) => e.name === name)).filter((e) => !!e);
    if (known.length) card.append(el('div', { className: 'hows' }, el('span', { textContent: 'See how:' }), ...known.map((e) => el('button', { textContent: e.name, onclick: () => this.showTrick(e.name, isClimb(e)) }))));
    card.append(el('button', { className: 'quiet', textContent: 'Swap it', onclick: () => {
      save.asks[place] = makeAsk(place, ask.n + 1, save);
      store(save);
      this.redraw();
    } }));
    return card;
  }

  /** What the combos at each place are going toward. A tap changes it. */
  private goals(): Node {
    const { save } = this, here = placeOf(save), have = GIFTS.filter((q) => had(q, save)).length;
    const card = el('div', { className: 'card goals' }, el('h3', { textContent: 'Pick what to unlock next' }));
    for (const place of [here, ...PLACES.filter((p) => p !== here)]) {
      const g = nextGift(save, place), picture = el('canvas', {});
      if (g) requestAnimationFrame(() => { if (picture.isConnected) giftPicture(picture, g, save); });
      card.append(el('button', { className: 'goal', disabled: !g, onclick: () => { this.picker.turnTo(place); this.turnTo('pick'); } }, picture,
        el('div', {}, el('small', { textContent: place === 'cliff' ? 'Dives' : `${PLACE_NAMES[place]} combos` }), el('strong', { textContent: g?.name ?? 'All unlocked' }), ...(g ? [price(save, g)] : [])),
        ...(g ? [el('span', { className: 'pick', textContent: 'Change' })] : [])));
    }
    card.append(el('p', { textContent: `Some things only come from the wall, the track, the tricking spot or the dives. Longer combos pay more, and so does a perfect fold. ${have} of ${GIFTS.length} unlocked.` }));
    return card;
  }

  /** Opens a trick further down, and goes there. */
  private showTrick(name: string, wall = false): void {
    for (const b of this.root.querySelectorAll<HTMLButtonElement>(`.tricks${wall ? '.wall' : ':not(.wall)'} button`)) if (b.querySelector('span')?.textContent === name) {
      if (b.getAttribute('aria-expanded') !== 'true') b.click();
      else b.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
  }

  private row(e: Page): Node {
    const n = this.save.tricks[e.name] ?? 0;
    const picture = el('canvas', {});
    picture.setAttribute('aria-hidden', 'true');
    const button = el('button', { className: n ? 'got' : '' }, picture, el('span', { textContent: e.name }), el('span', { textContent: n ? `${n}` : '' }));
    if (n) button.lastElementChild!.setAttribute('aria-label', `landed ${n} times`);
    this.pictures.add(picture, e, n > 0);
    const item = el('li', {}, button);
    const show = (on: boolean) => {
      button.setAttribute('aria-expanded', String(on));
      if (on) item.prepend(this.demo(e));
      else item.querySelector('.demo')?.remove();
    };
    button.onclick = () => {
      const key = `${isClimb(e)}${e.name}`, on = this.shown !== key;
      this.playing?.querySelector('[aria-expanded]')!.setAttribute('aria-expanded', 'false');
      this.playing?.querySelector('.demo')?.remove();
      this.shown = on ? key : '';
      this.playing = on ? item : null;
      show(on);
      if (on) item.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    show(false);
    return item;
  }

  private demo(e: Page): Node {
    const h = isClimb(e) ? 0 : DEMOS[e.name].h;
    if (twoThumbs(e)) this.save.twoHands = true; // they are about to try it
    const canvas = el('canvas', {});
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${e.name}, played with the thumb that does it`);
    const guide = new Guide(e), row = new StepRow(guide);
    playDemo(canvas, e, guide, row);
    const go = el('button', { className: 'go', textContent: 'Practise this', onclick: () => { this.close(); this.practise(e); } });
    return el('div', { className: 'demo' }, canvas, row.root,
      el('p', { textContent: `${e.how}${h > 3 ? ` Works from about ${Math.ceil(h)} m.` : ''}` }), go);
  }
}

/** Back tuck × Full × Back layout, with the part already done picked out. */
export function lineText(line: Ask, upTo: number): HTMLElement {
  const p = el('p', { className: 'names' });
  line.tricks.forEach((name, i) => {
    if (i) p.append(el('i', { textContent: '×' }), el('wbr'));
    p.append(el('span', { textContent: line.dive && i && i === line.tricks.length - 1 ? `${name} dive` : name, className: i < upTo ? 'got' : '' }));
  });
  return p;
}

type Ctx = CanvasRenderingContext2D;
/** Draws a small strobe picture of each trick as it scrolls into view, one per frame so scrolling stays smooth. */
class Pictures {
  private waiting: [HTMLCanvasElement, Page, boolean][] = [];
  private busy = false;
  private what = new Map<Element, [Page, boolean]>();
  private seen: IntersectionObserver;

  constructor(root: HTMLElement) {
    this.seen = new IntersectionObserver((list) => {
      for (const { target, isIntersecting } of list) {
        const w = this.what.get(target);
        if (!isIntersecting || !w) continue;
        this.seen.unobserve(target);
        this.what.delete(target);
        this.waiting.push([target as HTMLCanvasElement, ...w]);
      }
      this.next();
    }, { root, rootMargin: '300px' });
  }

  add(canvas: HTMLCanvasElement, e: Page, got: boolean): void {
    this.what.set(canvas, [e, got]);
    this.seen.observe(canvas);
  }

  private next(): void {
    if (this.busy || !this.waiting.length) return;
    this.busy = true;
    requestAnimationFrame(() => {
      this.busy = false;
      const [canvas, e, got] = this.waiting.shift()!;
      if (canvas.isConnected) strobe(canvas, e, got);
      this.next();
    });
  }
}

const SHOTS = 6;
const begin = (e: Page): Demo | Climber => (isClimb(e) ? new Climber(e.plan, 2.2) : new Demo(DEMOS[e.name], e.t.from));
/** One trick as a row of poses along its arc. Not landed yet, it is only a shadow. */
function strobe(canvas: HTMLCanvasElement, e: Page, got: boolean): void {
  const [c, w, h] = fitTo(canvas), demo = begin(e);
  const frames: { joints: Joints; twist: number; x: number; y: number }[] = [];
  for (let i = 0; i < 4000 && !demo.landed; i++) {
    demo.step();
    const { sim } = demo;
    if (demo.up && (sim.phase === 'air' || sim.phase === 'wall')) frames.push({ ...sim.view(1), x: sim.x });
  }
  if (!frames.length) return;
  const s = h / 4, last = frames.length - 1;
  for (let k = 0; k < SHOTS; k++) {
    const t = (k + 0.35) / (SHOTS - 0.3), v = frames[Math.round(t * last)];
    c.save();
    c.translate(w * (0.09 + 0.82 * (k / (SHOTS - 1))), h * (0.7 - 0.36 * 4 * t * (1 - t)));
    c.scale(s, -s);
    c.translate(-v.x, -v.y);
    const figure = new Figure(); // a new one each time, or the hair is still where the last one was
    if (got) figure.draw(c, v.joints, v.twist, 0);
    else figure.silhouette(c, v.joints, v.twist, '#7f9cc4');
    c.restore();
  }
}

/** Loops one trick in the real physics for as long as its canvas is on the page. */
function playDemo(canvas: HTMLCanvasElement, e: Page, guide: Guide, row: StepRow): void {
  const both = twoThumbs(e);
  let demo = begin(e), figure = new Figure();
  let c: Ctx, w = 0, h = 0, last = 0, owed = 0, rest = 0, cam = 0;
  const frame = (now: number) => {
    if (!canvas.isConnected) return;
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    if (w !== canvas.clientWidth) [c, w, h] = fitTo(canvas);
    const dt = last ? Math.min(0.05, Math.max(0, now - last) / 1000) : 0;
    last = now;
    for (owed += dt; owed >= STEP; owed -= STEP) {
      demo.step();
      if (!demo.landed) guide.follow(demo.sim);
    }
    row.show(1);
    if (demo.landed && (rest += dt) > 1.1) {
      demo = begin(e);
      figure = new Figure();
      rest = owed = cam = 0;
    }
    draw(dt);
  };
  const draw = (dt: number) => {
    const { sim, thumb } = demo, v = sim.view(owed / STEP), s = h / 4.6;
    const target = Math.max(1.75, v.y);
    cam = cam ? cam + (target - cam) * (1 - Math.exp(-14 * dt)) : target;
    c.clearRect(0, 0, w, h);
    // The sun, low behind it all.
    const sun = c.createLinearGradient(0, h * 0.34, 0, h * 0.86);
    sun.addColorStop(0, '#fff6c8');
    sun.addColorStop(1, '#ff8a45');
    c.fillStyle = sun;
    c.beginPath();
    c.arc(w * 0.3, h * 0.6 + cam * 3, h * 0.24, 0, 7);
    c.fill();
    c.save();
    c.translate(w * 0.42 - (sim.wall ? 0.35 : sim.x) * s, h * 0.5 + cam * s);
    c.scale(s, -s);
    // A mark each metre shows how high it is.
    c.fillStyle = '#ffffff26';
    for (let m = Math.max(1, Math.floor(cam - 3)); m < cam + 3; m++) c.fillRect(sim.x - 9, m, 18, 0.018);
    if (sim.wall) {
      c.fillStyle = FACE.face;
      c.fillRect(WALL_X + 0.03, -1.2, 1.3, WALL_H + 1.2);
      c.fillStyle = FACE.top;
      c.fillRect(WALL_X + 0.03, WALL_H - 0.1, 1.3, 0.1);
    }
    c.lineCap = 'round';
    c.strokeStyle = BED.leg;
    c.lineWidth = 0.07;
    c.beginPath();
    for (const s of [-1, 1]) {
      c.moveTo(s * 1.75, -0.1);
      c.lineTo(s * 1.6, -1.1);
      c.moveTo(s * 1.35, -0.1);
      c.lineTo(s * 1.5, -1.1);
    }
    c.stroke();
    for (const [color, wide, low] of [[BED.under, 0.09, 0.05], [BED.mat, 0.05, 0.02]] as const) {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(-1.7, -low);
      c.quadraticCurveTo(-0.7, -low, sim.x - 0.3, -v.sag - low);
      c.lineTo(sim.x + 0.3, -v.sag - low);
      c.quadraticCurveTo(0.7, -low, 1.7, -low);
      c.stroke();
    }
    c.strokeStyle = BED.pad;
    c.lineWidth = 0.14;
    c.beginPath();
    for (const s of [-1, 1]) {
      c.moveTo(s * 1.45, -0.04);
      c.lineTo(s * 1.95, -0.04);
    }
    c.stroke();
    figure.draw(c, v.joints, v.twist, dt);
    c.restore();

    // The thumb: a ring where it went down, a dot where it is now. The other hand is on the other side.
    const x = w - 84, y = h - 74, r = 17;
    const name = (text: string, at: number) => {
      c.font = '600 14px Gabarito, sans-serif';
      c.textAlign = 'center';
      c.lineWidth = 4;
      c.lineJoin = 'round';
      c.strokeStyle = '#0b1a3a';
      c.strokeText(text, at, y - r - 10);
      c.fillStyle = '#fff';
      c.fillText(text, at, y - r - 10);
    };
    if (both) {
      name('Other thumb', 62);
      name('Thumb', x);
      c.strokeStyle = '#ffffff90';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(62, y, r + 5, 0, 7);
      c.stroke();
      if (thumb.second) {
        c.fillStyle = '#ffc55c';
        c.beginPath();
        c.arc(62, y, r, 0, 7);
        c.fill();
      }
    }
    c.strokeStyle = '#ffffff90';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, r + 5, 0, 7);
    c.stroke();
    if (!thumb.down) return;
    const tx = x + thumb.dx * 0.42, ty = y + thumb.dy * 0.42;
    c.strokeStyle = '#ffffff50';
    c.lineWidth = r * 1.1;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(tx, ty);
    c.stroke();
    c.fillStyle = '#fff3d6';
    c.beginPath();
    c.arc(tx, ty, r, 0, 7);
    c.fill();
  };
  requestAnimationFrame(frame);
}
