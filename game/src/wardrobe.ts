import { PLACES, placeOf, type Place } from './asks';
import { el } from './dom';
import { BEDS, costOf, dress, GIFTS, had, keyOf, lay, nextGift, owns, PARTS, SCENES, SETS, surprise, TRACKS, TRAILS, WALL_LOOKS, type Clothes, type Fit, comesFrom, goFor, type Gift, type Look, type Part, type World } from './looks';
import { Backdrop } from './render/backdrop';
import { glyph } from './render/brush';
import { Figure } from './render/figure';
import { laneArt, matArt, padArt } from './render/mats';
import { BED, mixColor, RIBBON, TRACK } from './render/palette';
import { goTo, SCENE } from './render/scenery';
import { paintWall } from './render/wall';
import { store, type Save } from './save';
import { placeJoints, POSES, shapeOf } from './sim/body';

type Ctx = CanvasRenderingContext2D;
const ROOM = 6; // looks that can be kept
const TABS = ['Fits', ...PARTS.map((p) => p.title)];

/** Pictures are drawn a couple at a time, so a long page of them opens at once. */
const waiting: [HTMLCanvasElement, (c: HTMLCanvasElement) => void][] = [];
function soon(canvas: HTMLCanvasElement, paint: (c: HTMLCanvasElement) => void): void {
  if (waiting.push([canvas, paint]) === 1) requestAnimationFrame(next);
}
function next(): void {
  const end = performance.now() + 7;
  do {
    const [canvas, paint] = waiting.shift()!;
    if (canvas.isConnected) paint(canvas);
  } while (waiting.length && performance.now() < end);
  if (waiting.length) requestAnimationFrame(next);
}

/** New things that have been on screen. They stop being new when the page is left. */
const seen = new Set<string>();
const looker = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) seen.add((e.target as HTMLElement).dataset.key!); }, { threshold: 0.6 });
export function leavePage(save: Save): void {
  if (seen.size) save.unseen = save.unseen.filter((k) => !seen.has(k));
  seen.clear();
  looker.disconnect();
}
/** Where in the book a thing is. */
export const isPlace = (key: string): boolean => /^(scene|bed|track|wall|trail):/.test(key);
const partOf = (key: string): string[] => (key.startsWith('set:') ? ['Fits'] : PARTS.filter((p) => p.style && key.startsWith(`${p.style === 'legsPrint' ? 'print' : p.style}:`)).map((p) => p.title));

export const PLACE_NAMES: Record<Place, string> = { bed: 'Trampoline', wall: 'Wall', floor: 'Tumble track', spot: 'Tricking', cliff: 'Diving' };
/** What a locked thing takes, and how far along it is when it is the one being gone for. */
export function price(save: Save, g: Gift): HTMLElement {
  const from = g.place ?? placeOf(save), has = save.toward[from], all = costOf(g, save), on = nextGift(save, from) === g, box = el('div', { className: 'price' });
  box.setAttribute('aria-label', on ? `${has} of ${all} points` : `${all} points`);
  for (let i = 0; i < all; i++) box.append(el('i', { className: on && i < has ? 'on' : '' }));
  return box;
}

/** Says so when a thing can't be unlocked just anywhere. */
const onlyFrom = (g: Gift): Node[] => (g.place ? [el('span', { className: `from ${g.place}`, textContent: { floor: 'Track only', spot: 'Tricking only', cliff: 'Dives only', wall: 'Wall only' }[g.place] })] : []);

/** One thing to choose. What isn't unlocked yet can be picked as the next to go for. */
function card(save: Save, kind: string, l: Look, on: boolean, choose: () => void, again: () => void, paint: (c: HTMLCanvasElement) => void): Node {
  const canvas = el('canvas', {}), got = owns(l, save), key = keyOf(kind, l), fresh = got && save.unseen.includes(key);
  const g = got || !l.gift ? undefined : GIFTS.find((q) => q.key === l.gift), next = !!g && nextGift(save, g.place ?? placeOf(save)) === g;
  const b = el('button', { disabled: !got && !g, className: got ? (fresh ? 'fresh' : '') : `shut${next ? ' next' : ''}`, onclick: () => {
    if (got) {
      save.unseen = save.unseen.filter((k) => k !== key);
      return choose();
    }
    goFor(save, g!, placeOf(save));
    store(save);
    again();
  } }, canvas, el('strong', { textContent: l.name }), ...(got ? [] : g ? [...onlyFrom(g), price(save, g), el('span', { className: 'pick', textContent: next ? 'Going for it' : 'Go for this' })] : [el('span', { textContent: l.need! })]));
  b.setAttribute('aria-pressed', String(on));
  if (fresh) {
    b.dataset.key = key;
    b.setAttribute('aria-label', `${l.name}, new`);
    looker.observe(b);
  }
  soon(canvas, paint);
  return b;
}

/** The character maker: a jumper to turn round at the top, and below it one part at a time. */
export class Wardrobe {
  private tab = 'Fits';
  private body = el('div', { className: 'parts' });
  private chips = el('div', { className: 'chips' });

  constructor(private save: Save, private changed: () => void) {}

  /** Turns to the page a thing is on. */
  goTo(key: string): void {
    this.tab = partOf(key)[0] ?? this.tab;
  }

  build(): Node[] {
    const canvas = el('canvas', {});
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Your jumper. Drag to turn, tap to flip');
    mirror(canvas);
    const dice = el('button', { className: 'dice', textContent: 'Surprise me', onclick: () => this.put(surprise(this.save)) });
    this.chips.replaceChildren(...TABS.map((name) => {
      const b = el('button', { textContent: name, onclick: () => { leavePage(this.save); this.tab = name; this.show(); this.body.closest('.panel')!.scrollTop = 0; showNew(this.body); } });
      return b;
    }));
    this.show();
    return [el('div', { className: 'mirror' }, canvas, dice, this.chips), this.body];
  }

  private put(change: Partial<Fit>): void {
    Object.assign(this.save.fit, change);
    store(this.save);
    this.changed();
    this.show();
  }

  private show(): void {
    const news = new Set(this.save.unseen.flatMap(partOf));
    for (const b of this.chips.children) {
      b.classList.toggle('news', news.has(b.textContent!));
      const on = b.textContent === this.tab;
      b.setAttribute('aria-pressed', String(on));
      if (on) requestAnimationFrame(() => this.chips.scrollTo({ left: (b as HTMLElement).offsetLeft - this.chips.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' }));
    }
    const part = PARTS.find((p) => p.title === this.tab);
    const had = this.body.contains(document.activeElement) ? [...this.body.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1;
    this.body.replaceChildren(...(part ? this.part(part) : this.fits()));
    if (had >= 0) this.body.querySelectorAll('button')[had]?.focus({ preventScroll: true });
  }

  private part(part: Part): Node[] {
    const { fit } = this.save, out: Node[] = [], key = part.style;
    if (key) {
      const grid = el('div', { className: 'looks' });
      for (const o of part.options) if (o.id !== 'bare' || fit.shape === 'broad' || key !== 'top') grid.append(this.card(key, o, fit[key] === o.id, () => this.put({ [key]: o.id }), (c) => portrait(c, { ...fit, [key]: o.id } as Fit, this.save, part.view)));
      out.push(grid);
    }
    for (const { key: color, name, from } of part.colors) {
      const row = el('div', { className: 'swatches' });
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', name);
      from.forEach((hex, i) => {
        const b = el('button', { onclick: () => this.put({ [color]: hex }) });
        b.style.background = hex;
        b.setAttribute('aria-label', `${name} ${i + 1}`);
        b.setAttribute('aria-pressed', String(fit[color] === hex));
        row.append(b);
      });
      out.push(el('h3', { textContent: name }), row);
    }
    return out;
  }

  private fits(): Node[] {
    const { save } = this, { fit, closet } = save, same = (a: object, b: object) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
    const mine = el('div', { className: 'looks' }), kept = closet.findIndex((f) => same(f, fit));
    closet.forEach((f, i) => mine.append(this.card('mine', { id: `${i}`, name: `Mine ${i + 1}` }, i === kept, () => this.put({ ...f }), (c) => portrait(c, f, save, 'body'))));
    const keep = el('button', { className: 'keep' });
    if (kept >= 0) {
      keep.textContent = `Remove Mine ${kept + 1}`;
      keep.onclick = () => { closet.splice(kept, 1); this.put({}); };
    } else {
      keep.textContent = closet.length < ROOM ? 'Keep this look' : `All ${ROOM} places are full. Wear one to remove it.`;
      keep.disabled = closet.length >= ROOM;
      keep.onclick = () => { closet.push({ ...fit }); this.put({}); };
    }
    const sets = el('div', { className: 'looks' });
    const wearing = (s: Clothes) => Object.entries(s).every(([k, v]) => fit[k as keyof Fit] === v);
    const rank = (s: Look) => (save.unseen.includes(keyOf('set', s)) ? 2 : owns(s, save) ? 1 : 0); // new ones first
    for (const s of [...SETS].sort((a, b) => rank(b) - rank(a))) sets.append(this.card('set', s, wearing(s.clothes), () => this.put(whole(fit, s.clothes)), (c) => portrait(c, { ...fit, ...s.clothes }, save, 'body')));
    return [...(closet.length ? [el('h3', { textContent: 'Yours' }), mine] : []), keep, el('h3', { textContent: 'Outfits' }), sets];
  }

  private card(kind: string, l: Look, on: boolean, choose: () => void, paint: (c: HTMLCanvasElement) => void): Node {
    return card(this.save, kind, l, on, choose, () => this.show(), paint);
  }
}

/** A costume leaves the face alone, unless what is on it came with the last costume. */
function whole(fit: Fit, clothes: Partial<Fit>): Partial<Fit> {
  const costume = SETS.some((s) => s.clothes.face === fit.face && s.clothes.hat === fit.hat && s.clothes.top === fit.top);
  return { ...(costume && { face: 'none' }), ...clothes };
}
/** Straight on, or straight there. */
export function putOn(save: Save, g: Gift): void {
  Object.assign(save.fit, g.key.startsWith('set:') ? whole(save.fit, g.change) : g.change);
  Object.assign(save, g.world);
}

/** Where to play, on what, and what follows the feet. */
export class Places {
  private body = el('div', { className: 'parts' });
  constructor(private save: Save, private changed: () => void) {}

  build(): Node[] {
    this.show();
    return [this.body];
  }

  private show(): void {
    const { save } = this;
    const at = this.body.contains(document.activeElement) ? [...this.body.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1;
    const grid = (title: string, key: keyof World, list: Look[], paint: (id: string, c: HTMLCanvasElement) => void) => {
      const box = el('div', { className: 'looks' });
      for (const l of list) box.append(card(save, key, l, save[key] === l.id, () => { save[key] = l.id; store(save); this.changed(); this.show(); }, () => this.show(), (c) => paint(l.id, c)));
      return [el('h3', { textContent: title }), box];
    };
    this.body.replaceChildren(
      ...grid('Place', 'scene', SCENES, drawScene),
      ...grid('Trampoline', 'bed', BEDS, (id, c) => { lay({ ...save, bed: id }); drawBed(c); lay(save); }),
      ...grid('Tumble track', 'track', TRACKS, (id, c) => { lay({ ...save, track: id }); drawLane(c); lay(save); }),
      ...grid('Wall', 'wall', WALL_LOOKS, (id, c) => { lay({ ...save, wall: id }); drawWall(c); lay(save); }),
      ...grid('Trail', 'trail', TRAILS, drawTrail),
    );
    if (at >= 0) this.body.querySelectorAll('button')[at]?.focus({ preventScroll: true });
  }
}

/** Brings the first new thing on a page into view. */
export function showNew(page: HTMLElement): void {
  requestAnimationFrame(() => page.querySelector('.fresh')?.scrollIntoView({ block: 'center' }));
}

/** Everything still locked at a place, a kind at a time, cheapest first. A tap makes it the one to go for there. */
export class Picker {
  private kind = '';
  private place: Place = 'bed';
  constructor(private save: Save, private done: () => void) {}

  turnTo(place: Place): void {
    this.place = place;
    this.kind = '';
  }

  build(): Node[] {
    const { save, place } = this, left = GIFTS.filter((g) => !had(g, save) && comesFrom(g, place)), next = nextGift(save, place);
    const ONLY = 'Only here', redo = () => { const now = this.build(); [tabs, chips, box].forEach((e, i) => e.replaceWith(now[i])); return now[1] as HTMLElement; };
    const tabs = el('div', { className: 'tabs where' }, ...PLACES.map((p) => {
      const b = el('button', { textContent: PLACE_NAMES[p], onclick: () => { this.turnTo(p); redo(); } });
      b.setAttribute('aria-pressed', String(p === place));
      return b;
    }));
    const of = (k: string) => left.filter((g) => (k === ONLY ? g.place : g.what === k && !g.place));
    const kinds = [...new Set([ONLY, 'Outfit', 'Place', 'Trampoline', 'Tumble track', 'Wall', 'Trail', ...left.map((g) => g.what)])].filter((k) => of(k).length);
    if (!kinds.includes(this.kind)) this.kind = kinds[0];
    const chips = el('div', { className: 'chips' }, ...kinds.map((k) => {
      const b = el('button', { textContent: k, onclick: () => { this.kind = k; const at = chips.scrollLeft; redo().scrollLeft = at; } });
      b.setAttribute('aria-pressed', String(k === this.kind));
      return b;
    }));
    const box = el('div', { className: 'looks' }, ...of(this.kind).sort((a, b) => a.cost - b.cost).map((g) => {
      const canvas = el('canvas', {}), b = el('button', { className: `shut${g === next ? ' next' : ''}`, onclick: () => { goFor(save, g, place); store(save); this.done(); } },
        canvas, el('strong', { textContent: g.name }), price(save, g), el('span', { className: 'pick', textContent: g === next ? 'Going for it' : 'Go for this' }));
      soon(canvas, (c) => giftPicture(c, g, save));
      return b;
    }));
    if (!left.length) box.append(el('p', { textContent: 'Everything you can unlock here is yours.' }));
    return [tabs, chips, box];
  }
}

/** What a gift looks like, whatever it is. */
export function giftPicture(canvas: HTMLCanvasElement, g: Gift, save: Save): void {
  const { scene, bed, track, wall, trail } = g.world;
  if (scene) drawScene(scene, canvas);
  else if (trail) drawTrail(trail, canvas);
  else if (bed || track || wall) {
    lay({ ...save, ...g.world });
    if (bed) drawBed(canvas); else if (track) drawLane(canvas); else drawWall(canvas);
    lay(save);
  } else {
    const key = Object.keys(g.change), part = key.length === 1 ? PARTS.find((p) => p.style === key[0]) : undefined;
    portrait(canvas, { ...save.fit, ...g.change }, save, part?.view ?? 'body');
  }
}

/** Sizes a canvas to its box for this screen. Returns its context in CSS pixels. */
export function fitTo(canvas: HTMLCanvasElement): [Ctx, number, number] {
  const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(3, devicePixelRatio || 1);
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const c = canvas.getContext('2d')!;
  c.scale(k, k);
  return [c, w, h];
}

const VIEWS = { head: { tall: 0.6, mid: 0.64 }, body: { tall: 1.9, mid: -0.02 }, top: { tall: 1.25, mid: 0.32 }, legs: { tall: 1.3, mid: -0.42 }, feet: { tall: 0.8, mid: -0.62 } };
const STAND = { ...POSES.stand, shoulder: 0.12, elbow: 0.35, wide: 0.42, split: 0.12 };
/** A still of someone, close up on what matters. */
function portrait(canvas: HTMLCanvasElement, fit: Fit, worn: Save, view: Part['view']): void {
  const [c, w, h] = fitTo(canvas), { tall, mid } = VIEWS[view], s = h / tall, twist = view === 'body' ? -1.25 : -0.75;
  const j = placeJoints(shapeOf(STAND), 0, 0, 0, twist);
  const x = view === 'head' ? j.head.x : 0;
  c.translate(w / 2 - x * s, h / 2 + mid * s);
  c.scale(s, -s);
  dress(fit);
  new Figure().draw(c, j, twist, 0);
  dress(worn.fit);
}

/** The jumper, live: breathing, turned by a drag, and flipping when tapped. */
function mirror(canvas: HTMLCanvasElement): void {
  const figure = new Figure();
  let c: Ctx, w = 0, h = 0, last = 0, time = 0, turn = -0.8, rate = 0, drag: { id: number; x: number; turn: number; moved: boolean } | null = null;
  let flip = 0, touched = false;
  canvas.onpointerdown = (e) => {
    drag = { id: e.pointerId, x: e.clientX, turn, moved: false };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
  };
  canvas.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const by = e.clientX - drag.x;
    if (Math.abs(by) > 8) drag.moved = touched = true;
    if (!drag.moved) return;
    const to = drag.turn - by * 0.014;
    rate = (to - turn) * 30;
    turn = to;
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    if (drag && !drag.moved && !flip && e.type === 'pointerup') flip = 1e-6;
    drag = null;
  };
  const frame = (now: number) => {
    if (!canvas.isConnected) return;
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    if (w !== canvas.clientWidth) [c, w, h] = fitTo(canvas);
    const dt = last ? Math.min(0.05, Math.max(0, now - last) / 1000) : 0;
    last = now;
    time += dt;
    if (!drag) {
      turn += rate * dt;
      rate *= Math.exp(-3 * dt);
      if (!touched) turn = -0.8 - 1.25 * (1 - Math.cos(time * 0.55)); // shows the back too, until it is dragged
    }
    if (flip && (flip += dt / 1.15) >= 1) flip = 0;
    const up = flip ? 4 * flip * (1 - flip) : 0, tuck = Math.min(1, up * 1.4), e = flip * flip * (3 - 2 * flip);
    const breath = Math.sin(time * 1.9) * 0.03;
    const pose = { ...STAND, shoulder: STAND.shoulder + breath * 2, spine: STAND.spine + breath };
    for (const k of Object.keys(pose) as (keyof typeof pose)[]) pose[k] += (POSES.tuck[k] - pose[k]) * tuck;
    c.clearRect(0, 0, w, h);
    const s = h / 2.3;
    c.fillStyle = '#0b182840';
    c.beginPath();
    c.ellipse(w / 2, h * 0.925, s * 0.36 * (1 - up * 0.4), s * 0.06, 0, 0, 7);
    c.fill();
    c.save();
    c.translate(w / 2, h * 0.53 - up * s * 0.35);
    c.scale(s, -s);
    figure.mood = flip ? 1 : 0.4;
    figure.draw(c, placeJoints(shapeOf(pose), 0, 0, -Math.PI * 2 * e * (Math.cos(turn) >= 0 ? 1 : -1), turn), turn, dt);
    c.restore();
  };
  requestAnimationFrame(frame);
}

function drawBed(canvas: HTMLCanvasElement): void {
  const [c, w, h] = fitTo(canvas), x = w * 0.08, X = w * 0.92, y = h * 0.62, back = h * 0.3, in_ = w * 0.09;
  const quad = (color: string, p: number[]) => {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 8; i += 2) c.lineTo(p[i], p[i + 1]);
    c.fill();
  };
  c.strokeStyle = BED.leg;
  c.lineWidth = h * 0.045;
  c.lineCap = 'round';
  for (const [a, d] of [[x + w * 0.1, -1], [X - w * 0.1, 1]]) {
    c.beginPath();
    c.moveTo(a, y);
    c.lineTo(a + d * w * 0.03, h * 0.92);
    c.stroke();
  }
  quad(BED.padFar, [x + in_, back, X - in_, back, X, y, x, y]);
  quad(BED.mat, [x + in_ + w * 0.05, back + h * 0.05, X - in_ - w * 0.05, back + h * 0.05, X - w * 0.075, y - h * 0.05, x + w * 0.075, y - h * 0.05]);
  const L = x + in_ + w * 0.05, R = X - in_ - w * 0.05, l = x + w * 0.075, r = X - w * 0.075, T = back + h * 0.05, B = y - h * 0.05;
  for (const { color, at } of matArt(BED.art) ?? []) {
    c.fillStyle = color;
    c.beginPath();
    for (const [u, v] of at) { const t = (1 - v) / 2, a = L + (l - L) * t, b = R + (r - R) * t; c.lineTo(a + ((b - a) * (u + 1)) / 2, T + (B - T) * t); }
    c.fill();
  }
  c.strokeStyle = BED.mark;
  c.lineWidth = h * 0.018;
  c.beginPath();
  c.moveTo(w * 0.44, h * 0.45);
  c.lineTo(w * 0.56, h * 0.45);
  c.moveTo(w * 0.5, h * 0.4);
  c.lineTo(w * 0.5, h * 0.5);
  c.stroke();
  c.fillStyle = BED.pad;
  c.beginPath();
  c.roundRect(x - w * 0.02, y - h * 0.06, X - x + w * 0.04, h * 0.12, h * 0.06);
  c.fill();
  padArt(c, BED.padArt, BED.padInk, x, X, y, h * 0.1, w * 0.07);
  c.fillStyle = BED.light;
  c.fillRect(x + w * 0.02, y - h * 0.012, X - x - w * 0.04, h * 0.024);
  c.fillStyle = BED.now;
  c.fillRect(w * 0.46, y - h * 0.025, w * 0.08, h * 0.05);
}

/** A length of the tumble track. */
function drawLane(canvas: HTMLCanvasElement): void {
  const [c, w, h] = fitTo(canvas), k = h / 1.5;
  c.beginPath();
  c.roundRect(w * 0.04, h * 0.18, w * 0.92, h * 0.64, h * 0.06);
  c.clip();
  c.translate(0, h * 0.54);
  c.scale(k, -k);
  const W = w / k, lo = -0.22, hi = 0.52;
  c.fillStyle = TRACK.carpet;
  c.fillRect(0, lo, W, hi - lo);
  laneArt(c, TRACK.art, TRACK.ink, 4.8, lo, hi);
  c.fillStyle = TRACK.mark;
  c.fillRect(0, lo, W, 0.022);
  c.fillStyle = TRACK.pad;
  c.fillRect(0, lo - 0.24, W, 0.24);
  padArt(c, TRACK.padArt, TRACK.padInk, 0, W, lo - 0.12, 0.2, 0.24);
  c.fillStyle = mixColor(TRACK.pad, '#fff6e0', 0.42);
  c.fillRect(0, lo - 0.03, W, 0.03);
}

/** The side of the wall, trimmed to the card. */
function drawWall(canvas: HTMLCanvasElement): void {
  const [c, w, h] = fitTo(canvas), k = h / 2.9;
  c.translate((w - 1.5 * k) / 2, h * 0.96);
  c.scale(k, -k);
  paintWall(c, 0, 0, 1.5, 2.7);
}

let painter: Backdrop | null = null;
function drawScene(id: string, canvas: HTMLCanvasElement): void {
  const [c, w, h] = fitTo(canvas), was = SCENE.id;
  goTo(id);
  c.beginPath();
  c.roundRect(0, 0, w, h, 9);
  c.clip();
  (painter ??= new Backdrop()).thumb(c, w, h);
  goTo(was);
}

const DOTS: Record<string, [string, string[]]> = {
  stars: ['star', ['#ffe15c', '#fff6cf', '#ffb93a']], hearts: ['heart', ['#ff5d8a', '#ff9fc0']], petals: ['leaf', ['#ffc4d8', '#ff9fc0']], leaves: ['leaf', ['#e2571f', '#ffb52e', '#c43a2a']],
  bubbles: ['ring', ['#dffaff', '#a8ecff']], snow: ['dot', ['#ffffff']], bolts: ['bolt', ['#fff27a', '#8ae8ff']], confetti: ['dot', ['#ff5d7a', '#ffd34f', '#4fcf9f', '#3f9bff']],
  fire: ['dot', ['#ff4a1f', '#ff9a2e', '#ffe98a']], comet: ['dot', ['#3f6bff', '#7ac8ff', '#ffffff']],
};
/** A trail along the arc of a jump. */
function drawTrail(id: string, canvas: HTMLCanvasElement): void {
  const [c, w, h] = fitTo(canvas), at = (t: number, off = 0): [number, number] => [w * (0.12 + 0.76 * t), h * (0.82 - 2.5 * t * (1.22 - t) * 0.72) + off];
  const line = (color: string, off: number, wide: number) => {
    for (let i = 0; i < 20; i++) { c.strokeStyle = color; c.globalAlpha = 0.25 + 0.7 * (i / 20); c.lineWidth = wide * (0.25 + 0.75 * (i / 20)); c.beginPath(); c.moveTo(...at(i / 20, off)); c.lineTo(...at((i + 1.1) / 20, off)); c.stroke(); }
  };
  c.lineCap = 'round';
  if (id === 'ribbon') line(RIBBON[0], 0, h * 0.09);
  else if (id === 'rainbow') ['#ff5d5d', '#ffa24a', '#ffe15c', '#5ecf7a', '#4a9bff', '#a56bff'].forEach((q, i) => line(q, (i - 2.5) * h * 0.05, h * 0.055));
  else if (id === 'neon') ['#ff3fc8', '#3ff0ff'].forEach((q, i) => line(q, (i - 0.5) * h * 0.14, h * 0.045));
  const dots = DOTS[id];
  if (dots) for (let i = 0; i < 13; i++) {
    const [shape, colors] = dots, t = i / 12, [x, y] = at(t, id === 'fire' || id === 'comet' ? 0 : Math.sin(i * 2.4) * h * 0.06), s = h * (id === 'snow' || id === 'confetti' ? 0.045 : 0.08) * (0.4 + 0.75 * t);
    c.globalAlpha = 0.35 + 0.65 * t;
    c.fillStyle = c.strokeStyle = colors[i % colors.length];
    if (shape === 'ring') { c.lineWidth = s * 0.25; c.beginPath(); c.arc(x, y, s, 0, 7); c.stroke(); } else glyph(c, shape, x, y, s, shape === 'leaf' ? i : 0);
  }
  c.globalAlpha = 1;
}
