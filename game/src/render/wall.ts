import type { Ctx } from './brush';
import { mixColor, WALL } from './palette';

/** The face of the wall, metres with y up: `x`, `y` is its lower left corner. Every kind is painted over its plain colour. */
export function paintWall(c: Ctx, x: number, y: number, w: number, h: number): void {
  const { face, art, ink } = WALL, [a, b] = ink;
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  c.fillStyle = face;
  c.fillRect(0, 0, w, h);
  c.lineCap = c.lineJoin = 'round';
  const box = (q: string, X: number, Y: number, W: number, H: number, r = 0) => { c.fillStyle = q; c.beginPath(); if (r) c.roundRect(X, Y, W, H, r); else c.rect(X, Y, W, H); c.fill(); };
  const dot = (q: string, X: number, Y: number, r: number, squash = 1, turn = 0) => { c.fillStyle = q; c.beginPath(); c.ellipse(X, Y, r, r * squash, turn, 0, 7); c.fill(); };
  const poly = (q: string, ...p: number[]) => { c.fillStyle = q; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
  const line = (q: string, wide: number, ...p: number[]) => { c.strokeStyle = q; c.lineWidth = wide; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
  const of = (i: number) => ink[((i % ink.length) + ink.length) % ink.length], wave = (i: number, k = 0.618) => (i * k) % 1;
  const drop = (q: string, low: number, high: number, bend: (X: number) => number) => { // a band with a shaped top
    c.fillStyle = q;
    c.beginPath();
    c.moveTo(0, low);
    for (let i = 0; i <= 30; i++) c.lineTo((i / 30) * w, high + bend((i / 30) * w));
    c.lineTo(w, low);
    c.fill();
  };
  const rows = (tall: number, f: (row: number, Y: number) => void) => { for (let r = 0, Y = h - tall; Y > -tall; r++, Y -= tall) f(r, Y); };
  if (art === 'pads') rows(0.78, (r, Y) => { // gym mats, one above the other
    box(r % 2 ? mixColor(face, a, 0.16) : face, 0, Y, w, 0.78);
    box(mixColor(face, '#fff6e0', 0.3), 0.05, Y + 0.7, w, 0.03, 0.015);
    box(mixColor(face, a, 0.7), 0, Y - 0.012, w, 0.026);
    for (const X of [0.62, 1.4]) dot(mixColor(face, a, 0.45), X, Y + 0.38, 0.03);
  });
  else if (art === 'brick') rows(0.19, (r, Y) => {
    for (let i = -1; i < w / 0.44 + 1; i++) { const n = r * 7 + i * 3; box(n % 5 === 0 ? a : n % 4 === 1 ? b : face, i * 0.44 + (r % 2 ? 0.22 : 0), Y, 0.44, 0.19); }
    c.globalAlpha = 0.5;
    box(ink[2], 0, Y - 0.01, w, 0.02);
    for (let i = -1; i < w / 0.44 + 1; i++) box(ink[2], i * 0.44 + (r % 2 ? 0.22 : 0) - 0.01, Y, 0.02, 0.19);
    c.globalAlpha = 1;
  });
  else if (art === 'holds') {
    c.globalAlpha = 0.35;
    rows(0.95, (_, Y) => box('#8a7560', 0, Y, w, 0.018));
    box('#8a7560', w * 0.56, 0, 0.018, h);
    for (let i = 0; i < 60; i++) dot('#8a7560', wave(i) * w, wave(i, 0.277) * h, 0.014);
    c.globalAlpha = 1;
    for (let i = 0; i < h * 6; i++) { // routes going up, each in its own colour
      const X = 0.12 + wave(i * 3 + 1) * (w - 0.24), Y = 0.14 + (i / (h * 6)) * h, r = 0.05 + 0.045 * wave(i, 0.37), q = of(i * 2 + Math.floor(i / 3));
      dot('#00000026', X + 0.015, Y - 0.03, r * 1.05, 0.75, i);
      dot(q, X, Y, r, 0.72, i);
      dot(mixColor(q, '#ffffff', 0.4), X - r * 0.25, Y + r * 0.25, r * 0.35, 0.6, i);
    }
  } else if (art === 'sunset') {
    drop(a, h * 0.5, h * 0.72, () => 0);
    box(mixColor(face, a, 0.5), 0, h * 0.72, w, h * 0.08);
    dot(ink[1], w * 0.5, h * 0.5, w * 0.34);
    for (let i = 0; i < 4; i++) box(a, 0, h * (0.5 + i * 0.035), w, 0.03 + 0.012 * (3 - i));
    drop(ink[2], 0, h * 0.5, (X) => 0.16 * Math.sin(X * 3.1 + 0.6) + 0.07 * Math.sin(X * 8));
    drop(ink[3], 0, h * 0.34, (X) => 0.13 * Math.sin(X * 4.3 + 2.4) + 0.05 * Math.sin(X * 11));
    for (const [X, tall] of [[0.34, 0.95], [0.62, 0.68], [w - 0.28, 0.82]]) { // palms
      line('#1d1838', 0.05, X, h * 0.3, X + 0.05, h * 0.3 + tall * 0.5, X + 0.13, h * 0.3 + tall);
      c.fillStyle = '#1d1838';
      for (const [dx, dy] of [[-0.34, -0.1], [-0.26, 0.1], [-0.08, 0.17], [0.14, 0.15], [0.3, 0.06], [0.33, -0.14]]) { // fronds: out, and hanging down at the ends
        const px = X + 0.13, py = h * 0.3 + tall;
        c.beginPath();
        c.moveTo(px, py - 0.02);
        c.quadraticCurveTo(px + dx * 0.55, py + dy + 0.16, px + dx, py + dy - 0.06);
        c.quadraticCurveTo(px + dx * 0.5, py + dy * 0.6 + 0.02, px, py - 0.02);
        c.fill();
      }
    }
  } else if (art === 'blocks') rows(0.34, (r, Y) => {
    for (let i = -1; i < w / 0.68 + 1; i++) {
      const X = i * 0.68 + (r % 2 ? 0.34 : 0), q = of(i * 3 + r * 2 + (r >> 1));
      box(q, X, Y, 0.68, 0.34);
      box(mixColor(q, '#ffffff', 0.28), X, Y + 0.3, 0.68, 0.04);
      box(mixColor(q, '#20102a', 0.28), X, Y, 0.68, 0.03);
      box(mixColor(q, '#20102a', 0.22), X + 0.66, Y, 0.02, 0.34);
      for (const k of [0.17, 0.51]) { dot(mixColor(q, '#20102a', 0.2), X + k + 0.01, Y + 0.16, 0.085); dot(mixColor(q, '#ffffff', 0.14), X + k, Y + 0.175, 0.08); }
    }
  });
  else if (art === 'waves') {
    for (let r = 5; r >= 0; r--) {
      const Y = (r + 0.7) * h * 0.135, bend = (X: number) => 0.09 * Math.sin(X * 4.6 + r * 2.1);
      drop(ink[2], 0, Y + 0.05, bend);
      drop(mixColor(a, b, r / 5), 0, Y, bend);
    }
    dot('#ffd873', w * 0.7, h * 0.91, 0.16);
  } else if (art === 'crates') rows(0.86, (r, Y) => {
    for (let i = -1; i < w / 0.86 + 1; i++) {
      const X = i * 0.86 + (r % 2 ? 0.3 : 0);
      box(mixColor(face, b, 0.35), X, Y, 0.86, 0.86);
      for (let k = 0; k < 4; k++) box(k % 2 ? face : mixColor(face, a, 0.5), X + 0.02, Y + 0.03 + k * 0.205, 0.82, 0.19);
      poly(a, X + 0.05, Y + 0.16, X + 0.16, Y + 0.05, X + 0.81, Y + 0.7, X + 0.7, Y + 0.81);
      for (const [dx, dy, W, H] of [[0, 0, 0.86, 0.11], [0, 0.75, 0.86, 0.11], [0, 0, 0.11, 0.86], [0.75, 0, 0.11, 0.86]]) box(a, X + dx, Y + dy, W, H);
      for (const [dx, dy] of [[0.055, 0.055], [0.805, 0.055], [0.055, 0.805], [0.805, 0.805]]) dot(b, X + dx, Y + dy, 0.02);
      box(b, X - 0.01, Y, 0.02, 0.86);
      box(b, X, Y - 0.01, 0.86, 0.02);
    }
  });
  else if (art === 'tag') { // big soft shapes of spray paint
    c.globalAlpha = 0.25;
    rows(0.5, (_, Y) => box('#5d6478', 0, Y, w, 0.015));
    c.globalAlpha = 1;
    for (const [X, Y, r, q] of [[w * 0.3, h * 0.86, 0.5, b], [w * 0.72, h * 0.52, 0.55, ink[2]], [w * 0.28, h * 0.2, 0.52, b]] as const) { // clouds of colour behind
      c.globalAlpha = 0.85;
      for (let i = 0; i < 6; i++) dot(q, X + Math.cos(i * 1.05) * r * 0.6, Y + Math.sin(i * 1.05) * r * 0.5, r * (0.42 + 0.12 * (i % 3)));
    }
    c.globalAlpha = 1;
    c.font = '900 1.02px Gabarito, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    [...'FLIP'].forEach((letter, i) => { // from the top down, each leaning its own way
      const Y = h * (0.85 - i * 0.236), X = w * (i % 2 ? 0.57 : 0.44), lean = i % 2 ? 0.14 : -0.12;
      for (const X of [w * 0.3, w * 0.6]) line(a, 0.026, X + lean, Y - 0.2, X + lean, Y - 0.5 - 0.1 * wave(i * 7 + X * 9));
      c.save();
      c.translate(X, Y);
      c.rotate(lean);
      c.scale(1, -1);
      for (const [q, k, dx, dy] of [[ink[3], 0.3, 0.05, 0.06], [ink[3], 0.26, 0, 0], ['#ffffff', 0.13, 0, 0], [a, 0.07, 0, 0]] as const) { c.strokeStyle = q; c.lineWidth = k; c.strokeText(letter, dx, dy); }
      c.fillStyle = a;
      c.fillText(letter, 0, 0);
      c.restore();
    });
  } else if (art === 'tower') {
    rows(0.3, (r, Y) => { for (let i = -1; i < w / 0.56 + 1; i++) { const X = i * 0.56 + (r % 2 ? 0.28 : 0), n = r * 5 + i * 3; box(n % 4 === 0 ? a : n % 7 === 2 ? mixColor(face, b, 0.3) : face, X, Y, 0.55, 0.29); } c.globalAlpha = 0.55; box(b, 0, Y - 0.012, w, 0.022); for (let i = -1; i < w / 0.56 + 1; i++) box(b, i * 0.56 + (r % 2 ? 0.28 : 0) - 0.011, Y, 0.022, 0.3); c.globalAlpha = 1; });
    for (const Y of [h * 0.62, h * 0.24]) { box(b, w * 0.5 - 0.2, Y, 0.4, 0.36); dot(b, w * 0.5, Y + 0.36, 0.2); box(ink[2], w * 0.5 - 0.14, Y + 0.04, 0.28, 0.32); dot(ink[2], w * 0.5, Y + 0.36, 0.14); box(b, w * 0.5 - 0.018, Y, 0.036, 0.52); }
    for (const [X, long] of [[0.16, 1.5], [0.34, 0.8], [w - 0.2, 1.2]]) for (let i = 0; i < long * 11; i++) dot(i % 3 ? ink[3] : mixColor(ink[3], '#ffffff', 0.25), X + 0.07 * Math.sin(i * 1.9), h - i * 0.09, 0.05, 0.7, i);
  } else if (art === 'fish') {
    drop(mixColor(face, '#0a2a5c', 0.3), 0, h * 0.45, (X) => 0.05 * Math.sin(X * 5));
    drop('#e8d09a', 0, 0.3, (X) => 0.05 * Math.sin(X * 4));
    for (const [X, tall] of [[0.2, 1], [0.34, 0.6], [w - 0.3, 1.25], [w - 0.16, 0.7]]) line(ink[3], 0.06, ...Array.from({ length: 9 }, (_, i) => [X + 0.05 * Math.sin(i * 1.3 + X * 9), 0.25 + (tall * i) / 8]).flat());
    for (let i = 0; i < 7; i++) {
      const X = 0.3 + wave(i * 3 + 2) * (w - 0.6), Y = h * (0.24 + 0.1 * i), d = i % 2 ? 1 : -1, r = 0.1 + 0.05 * wave(i, 0.4), q = of(i % 2);
      poly(q, X - d * r * 0.7, Y, X - d * r * 1.7, Y + r * 0.7, X - d * r * 1.7, Y - r * 0.7);
      dot(q, X, Y, r, 0.62);
      dot('#ffffff', X + d * r * 0.5, Y + r * 0.15, r * 0.2);
      dot('#23202b', X + d * r * 0.55, Y + r * 0.15, r * 0.11);
    }
    c.globalAlpha = 0.6;
    for (let i = 0; i < 16; i++) dot(ink[2], 0.1 + wave(i) * (w - 0.2), wave(i, 0.31) * h, 0.014 + 0.018 * wave(i, 0.7));
    c.globalAlpha = 0.14;
    poly('#ffffff', w * 0.1, h, w * 0.34, h, w * 0.05 + 0.1, 0, w * 0.05 - 0.14, 0);
    poly('#ffffff', w * 0.5, h, w * 0.58, h, w * 0.32, 0, w * 0.24, 0);
    c.globalAlpha = 1;
  }
  c.restore();
}

/** The face as a picture, made again only when it looks different or is seen closer. */
export class WallFace {
  private canvas: HTMLCanvasElement | null = null;
  private was = '';

  draw(c: Ctx, x: number, y: number, w: number, h: number, scale: number): void {
    const k = Math.ceil(scale / 40) * 40, now = `${k} ${w} ${h} ${JSON.stringify(WALL)} ${WALL.art !== 'tag' || document.fonts.check('900 20px Gabarito')}`;
    if (now !== this.was) {
      this.was = now;
      this.canvas ??= document.createElement('canvas');
      this.canvas.width = Math.round(w * k);
      this.canvas.height = Math.round(h * k);
      const on = this.canvas.getContext('2d')!;
      on.setTransform(k, 0, 0, -k, 0, h * k);
      paintWall(on, 0, 0, w, h);
    }
    c.save();
    c.transform(1, 0, 0, -1, x, y + h);
    c.drawImage(this.canvas!, 0, 0, w, h);
    c.restore();
  }
}
