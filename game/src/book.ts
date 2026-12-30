import { makeLine, progress, type Line } from './daily';
import { el, Panel } from './dom';
import { BEDS, OUTFITS, wear, type Look } from './looks';
import { Figure } from './render/figure';
import { BED } from './render/palette';
import { store, type Save } from './save';
import { BOOK, ENTRIES, type Entry } from './sim/book';
import { placeJoints, POSES, shapeOf, type Joints } from './sim/body';
import { Demo } from './sim/demo';
import { DEMOS } from './sim/demos';
import { STEP } from './sim/trampoline';

/** The trick book: every trick played out with the thumb that does it, the daily line, and looks to wear. */
export class Book extends Panel {
  private tab: 'tricks' | 'looks' = 'tricks';
  private shown = ''; // the trick playing
  private playing: HTMLElement | null = null;
  private pictures!: Pictures;

  constructor(root: HTMLElement, private save: Save, changed: () => void) {
    super(root, () => this.sheet(), changed);
  }

  /** Opens on a tab, such as looks when a new one was just earned. */
  openAt(tab: 'tricks' | 'looks'): void {
    this.tab = tab;
    this.open();
  }

  private sheet(): Node[] {
    const done = el('button', { textContent: 'Done', onclick: () => this.close() });
    const tab = (id: 'tricks' | 'looks', label: string) => {
      const b = el('button', { textContent: label, onclick: () => { this.tab = id; this.shown = ''; this.redraw(); } });
      b.setAttribute('aria-pressed', String(this.tab === id));
      return b;
    };
    this.playing = null;
    return [
      el('div', { className: 'bar' }, el('div', { className: 'tabs' }, tab('tricks', 'Tricks'), tab('looks', 'Looks')), done),
      ...(this.tab === 'tricks' ? this.tricks() : this.looks()),
    ];
  }

  private tricks(): Node[] {
    const { tricks, combo } = this.save;
    const got = ENTRIES.filter((e) => tricks[e.name]).length;
    const all = el('progress', { max: ENTRIES.length, value: got });
    all.setAttribute('aria-label', 'Tricks landed');
    const out: Node[] = [this.line(), el('div', { className: 'total' },
      el('p', {}, el('b', { textContent: `${got}` }), ` of ${ENTRIES.length} tricks landed`), all)];
    this.pictures = new Pictures(this.root);
    for (const g of BOOK) {
      const list = el('ul', { className: 'tricks' });
      for (const e of g.entries) list.append(this.row(e));
      const n = g.entries.filter((e) => tricks[e.name]).length;
      out.push(el('h3', {}, g.title, el('small', { textContent: `${n}/${g.entries.length}` })), list);
    }
    const others = Object.entries(tricks).filter(([name]) => !ENTRIES.some((e) => e.name === name)).sort((a, b) => b[1] - a[1]);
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

  private line(): Node {
    const { save } = this, line = save.day!;
    const card = el('div', { className: 'card' }, el('h3', { textContent: line.n ? 'Extra line' : "Today's line" }), lineText(line, 0));
    card.append(el('p', { textContent: line.done
      ? `Landed. That makes ${save.lines} line${save.lines === 1 ? '' : 's'} so far.`
      : 'Land these three in a row. Bounce as high as you like first.' }));
    card.append(el('button', { className: 'quiet', textContent: line.done ? 'Another line' : 'Swap this line', onclick: () => {
      save.day = makeLine(line.day, line.n + 1, save.best, save.tricks);
      store(save);
      this.redraw();
    } }));
    return card;
  }

  private row(e: Entry): Node {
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
      const on = this.shown !== e.name;
      this.playing?.querySelector('button')!.setAttribute('aria-expanded', 'false');
      this.playing?.querySelector('.demo')?.remove();
      this.shown = on ? e.name : '';
      this.playing = on ? item : null;
      show(on);
      if (on) item.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    show(false);
    return item;
  }

  private demo(e: Entry): Node {
    const { h } = DEMOS[e.name];
    const canvas = el('canvas', {});
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${e.name}, played with the thumb that does it`);
    playDemo(canvas, e);
    return el('div', { className: 'demo' }, canvas,
      el('p', { textContent: `${e.how}${h > 3 ? ` Works from about ${Math.ceil(h)} m.` : ''}` }));
  }

  private looks(): Node[] {
    const { save } = this;
    const grid = <T>(title: string, looks: Look<T>[], key: 'outfit' | 'bed') => {
      const box = el('div', { className: 'looks' });
      for (const l of looks) {
        const got = l.got(save), canvas = el('canvas', {});
        const b = el('button', { disabled: !got }, canvas, el('strong', { textContent: l.name }), el('span', { textContent: got ? (save[key] === l.id ? 'On' : '') : l.need }));
        b.setAttribute('aria-pressed', String(save[key] === l.id));
        b.onclick = () => {
          save[key] = l.id;
          store(save);
          wear(save.outfit, save.bed);
          const top = this.root.scrollTop;
          this.redraw();
          this.root.scrollTop = top;
        };
        requestAnimationFrame(() => {
          wear(key === 'outfit' ? l.id : save.outfit, key === 'bed' ? l.id : save.bed);
          (key === 'outfit' ? drawOutfit : drawBed)(canvas);
          wear(save.outfit, save.bed);
        });
        box.append(b);
      }
      return [el('h3', { textContent: title }), box];
    };
    return [...grid('Jumper', OUTFITS, 'outfit'), ...grid('Trampoline', BEDS, 'bed')];
  }
}

/** Back tuck × Full × Back layout, with the part already done picked out. */
export function lineText(line: Line, upTo: number): HTMLElement {
  const p = el('p', { className: 'names' });
  line.tricks.forEach((name, i) => {
    if (i) p.append(el('i', { textContent: '×' }), el('wbr'));
    p.append(el('span', { textContent: name, className: line.done || i < upTo ? 'got' : '' }));
  });
  return p;
}
export { progress };

type Ctx = CanvasRenderingContext2D;
/** Sizes a canvas to its box for this screen. Returns its context in CSS pixels. */
function fit(canvas: HTMLCanvasElement): [Ctx, number, number] {
  const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(3, devicePixelRatio || 1);
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const c = canvas.getContext('2d')!;
  c.scale(k, k);
  return [c, w, h];
}

function drawOutfit(canvas: HTMLCanvasElement): void {
  const [c, w, h] = fit(canvas), s = h / 2;
  c.translate(w / 2, h * 0.56);
  c.scale(s, -s);
  // Turned a little toward us so the front and the back both show.
  const twist = -0.75;
  new Figure().draw(c, placeJoints(shapeOf({ ...POSES.stand, shoulder: 0.35, split: 0.12 }), 0, 0.08, 0, twist), twist, 0);
}

function drawBed(canvas: HTMLCanvasElement): void {
  const [c, w, h] = fit(canvas), x = w * 0.08, X = w * 0.92, y = h * 0.62, back = h * 0.3, in_ = w * 0.09;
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

/** Draws a small strobe picture of each trick as it scrolls into view, one per frame so scrolling stays smooth. */
class Pictures {
  private waiting: [HTMLCanvasElement, Entry, boolean][] = [];
  private busy = false;
  private what = new Map<Element, [Entry, boolean]>();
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

  add(canvas: HTMLCanvasElement, e: Entry, got: boolean): void {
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
/** One trick as a row of poses along its arc. Not landed yet, it is only a shadow. */
function strobe(canvas: HTMLCanvasElement, e: Entry, got: boolean): void {
  const [c, w, h] = fit(canvas), demo = new Demo(DEMOS[e.name], e.t.from), figure = new Figure();
  const frames: { joints: Joints; twist: number; x: number; y: number }[] = [];
  for (let i = 0; i < 4000 && !demo.landed; i++) {
    demo.step();
    const { sim } = demo;
    if (demo.up && sim.phase === 'air') frames.push({ ...sim.view(1), x: sim.x });
  }
  if (!frames.length) return;
  const s = h / 4, last = frames.length - 1;
  for (let k = 0; k < SHOTS; k++) {
    const t = (k + 0.35) / (SHOTS - 0.3), v = frames[Math.round(t * last)];
    c.save();
    c.translate(w * (0.09 + 0.82 * (k / (SHOTS - 1))), h * (0.7 - 0.36 * 4 * t * (1 - t)));
    c.scale(s, -s);
    c.translate(-v.x, -v.y);
    if (got) figure.draw(c, v.joints, v.twist, 0);
    else figure.silhouette(c, v.joints, v.twist, '#7f9cc4');
    c.restore();
  }
}

/** Loops one trick in the real physics for as long as its canvas is on the page. */
function playDemo(canvas: HTMLCanvasElement, e: Entry): void {
  const script = DEMOS[e.name];
  let demo = new Demo(script, e.t.from), figure = new Figure();
  let c: Ctx, w = 0, h = 0, last = 0, owed = 0, rest = 0, cam = 0;
  const frame = (now: number) => {
    if (!canvas.isConnected) return;
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    if (w !== canvas.clientWidth) [c, w, h] = fit(canvas);
    const dt = last ? Math.min(0.05, Math.max(0, now - last) / 1000) : 0;
    last = now;
    for (owed += dt; owed >= STEP; owed -= STEP) demo.step();
    if (demo.landed && (rest += dt) > 1.1) {
      demo = new Demo(script, e.t.from);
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
    c.translate(w * 0.42 - sim.x * s, h * 0.5 + cam * s);
    c.scale(s, -s);
    // A mark each metre shows how high it is.
    c.fillStyle = '#ffffff26';
    for (let m = Math.max(1, Math.floor(cam - 3)); m < cam + 3; m++) c.fillRect(sim.x - 9, m, 18, 0.018);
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

    // The thumb: a ring where it went down, a dot where it is now.
    const x = w - 84, y = h - 74, r = 17;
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
