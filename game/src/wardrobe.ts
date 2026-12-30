import { el } from './dom';
import { BEDS, clothesOf, owns, PARTS, SETS, surprise, wear, type Fit, type Look, type Part } from './looks';
import { Figure } from './render/figure';
import { BED } from './render/palette';
import { store, type Save } from './save';
import { placeJoints, POSES, shapeOf } from './sim/body';

type Ctx = CanvasRenderingContext2D;
const ROOM = 6; // looks that can be kept
const TABS = ['Fits', ...PARTS.map((p) => p.title), 'Trampoline'];

/** The character maker: a jumper to turn round at the top, and below it one part at a time. */
export class Wardrobe {
  private tab = 'Fits';
  private body = el('div', { className: 'parts' });
  private chips = el('div', { className: 'chips' });

  constructor(private save: Save) {}

  build(): Node[] {
    const canvas = el('canvas', {});
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Your jumper. Drag to turn, tap to flip');
    mirror(canvas);
    const dice = el('button', { className: 'dice', textContent: 'Surprise me', onclick: () => this.put(surprise(this.save)) });
    this.chips.replaceChildren(...TABS.map((name) => {
      const b = el('button', { textContent: name, onclick: () => { this.tab = name; this.show(); this.body.closest('.panel')!.scrollTop = 0; } });
      return b;
    }));
    this.show();
    return [el('div', { className: 'mirror' }, canvas, dice, this.chips), this.body];
  }

  private put(change: Partial<Fit>): void {
    Object.assign(this.save.fit, change);
    store(this.save);
    wear(this.save.fit, this.save.bed);
    this.show();
  }

  private show(): void {
    for (const b of this.chips.children) {
      const on = b.textContent === this.tab;
      b.setAttribute('aria-pressed', String(on));
      if (on) requestAnimationFrame(() => this.chips.scrollTo({ left: (b as HTMLElement).offsetLeft - this.chips.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' }));
    }
    const part = PARTS.find((p) => p.title === this.tab);
    const had = this.body.contains(document.activeElement) ? [...this.body.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1;
    this.body.replaceChildren(...(part ? this.part(part) : this.tab === 'Fits' ? this.fits() : this.beds()));
    if (had >= 0) this.body.querySelectorAll('button')[had]?.focus({ preventScroll: true });
  }

  private part(part: Part): Node[] {
    const { fit } = this.save, out: Node[] = [], key = part.style;
    if (key) {
      const grid = el('div', { className: 'looks' });
      for (const o of part.options) grid.append(this.card(o, fit[key] === o.id, () => this.put({ [key]: o.id }), (c) => portrait(c, { ...fit, [key]: o.id } as Fit, this.save, part.view)));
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
    closet.forEach((f, i) => mine.append(this.card({ id: `${i}`, name: `Mine ${i + 1}` }, i === kept, () => this.put({ ...f }), (c) => portrait(c, f, save, 'body'))));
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
    for (const s of SETS) sets.append(this.card(s, same(clothesOf(fit), s.clothes), () => this.put(s.clothes), (c) => portrait(c, { ...fit, ...s.clothes }, save, 'body')));
    return [...(closet.length ? [el('h3', { textContent: 'Yours' }), mine] : []), keep, el('h3', { textContent: 'Outfits to start from' }), sets];
  }

  private beds(): Node[] {
    const { save } = this, grid = el('div', { className: 'looks' });
    for (const b of BEDS) {
      grid.append(this.card(b, save.bed === b.id, () => { save.bed = b.id; this.put({}); }, (c) => {
        wear(save.fit, b.id);
        drawBed(c);
        wear(save.fit, save.bed);
      }));
    }
    return [grid];
  }

  private card(l: Look, on: boolean, choose: () => void, paint: (c: HTMLCanvasElement) => void): Node {
    const canvas = el('canvas', {}), got = owns(l, this.save);
    const b = el('button', { disabled: !got, onclick: choose }, canvas, el('strong', { textContent: l.name }), ...(got ? [] : [el('span', { textContent: l.need! })]));
    b.setAttribute('aria-pressed', String(on));
    requestAnimationFrame(() => { if (canvas.isConnected) paint(canvas); });
    return b;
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
  wear(fit, worn.bed);
  new Figure().draw(c, j, twist, 0);
  wear(worn.fit, worn.bed);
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
  c.fillStyle = BED.light;
  c.fillRect(x + w * 0.02, y - h * 0.012, X - x - w * 0.04, h * 0.024);
  c.fillStyle = BED.now;
  c.fillRect(w * 0.46, y - h * 0.025, w * 0.08, h * 0.05);
}
