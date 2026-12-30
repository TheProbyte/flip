import type { Joints, Vec } from '../sim/body';
import { BODY } from './palette';

const lerp = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Draws the jumper as flat rounded shapes. Works for any set of joints, posed or floppy. */
export class Figure {
  private bun: Vec | null = null;
  private bunVel: Vec = { x: 0, y: 0 };

  /** `twist` decides which side faces us and which way the head looks. Units are metres. */
  draw(c: CanvasRenderingContext2D, j: Joints, twist: number, dt: number): void {
    const facing = Math.cos(twist);
    const nearL = facing < 0;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    this.arm(c, j, nearL ? 'R' : 'L', true);
    this.leg(c, j, nearL ? 'R' : 'L', true);

    // Shoulders and hips look a touch wider front-on than side-on.
    const width = 0.25 + 0.06 * Math.abs(Math.sin(twist));
    line(c, BODY.shirt, width, lerp(j.pelvis, j.neck, 0.14), lerp(j.pelvis, j.neck, 0.9));
    line(c, BODY.shorts, width * 0.94, j.pelvis, lerp(j.pelvis, j.neck, 0.1));
    this.head(c, j, facing, dt);
    this.leg(c, j, nearL ? 'L' : 'R', false);
    this.arm(c, j, nearL ? 'L' : 'R', false);
  }

  private leg(c: CanvasRenderingContext2D, j: Joints, s: 'L' | 'R', far: boolean): void {
    const knee = j[`knee${s}`], ankle = j[`ankle${s}`], toe = j[`toe${s}`];
    const skin = far ? BODY.skinFar : BODY.skin;
    line(c, skin, 0.145, j.pelvis, knee);
    line(c, skin, 0.12, knee, ankle);
    line(c, far ? BODY.shirtFar : BODY.shirt, 0.115, lerp(knee, ankle, 0.82), ankle, toe);
    line(c, far ? BODY.shortsFar : BODY.shorts, 0.19, j.pelvis, lerp(j.pelvis, knee, 0.55));
  }

  private arm(c: CanvasRenderingContext2D, j: Joints, s: 'L' | 'R', far: boolean): void {
    const elbow = j[`elbow${s}`], hand = j[`hand${s}`];
    // Start a little out from the spine so the two arms read separately front-on.
    const shoulder = lerp(j.neck, elbow, 0.08);
    line(c, far ? BODY.skinFar : BODY.skin, 0.1, shoulder, elbow, hand);
    line(c, far ? BODY.shirtFar : BODY.shirt, 0.135, shoulder, lerp(j.neck, elbow, 0.45));
  }

  private head(c: CanvasRenderingContext2D, j: Joints, facing: number, dt: number): void {
    const dx = j.head.x - j.neck.x, dy = j.head.y - j.neck.y;
    const d = Math.hypot(dx, dy) || 1;
    const up = { x: dx / d, y: dy / d };
    const back = { x: -up.y * facing, y: up.x * facing };
    const at = (u: number, b: number): Vec => ({
      x: j.head.x + up.x * u + back.x * b, y: j.head.y + up.y * u + back.y * b,
    });
    line(c, BODY.skin, 0.1, j.neck, j.head);

    const rest = at(0.13, 0.15);
    if (!this.bun || Math.hypot(this.bun.x - rest.x, this.bun.y - rest.y) > 0.5) this.bun = rest;
    const pull = Math.min(dt, 1 / 30);
    for (const k of ['x', 'y'] as const) {
      this.bunVel[k] += ((rest[k] - this.bun[k]) * 900 - this.bunVel[k] * 34) * pull;
      this.bun[k] += this.bunVel[k] * pull;
    }
    const far = Math.hypot(this.bun.x - rest.x, this.bun.y - rest.y);
    const bun = far > 0.08 ? lerp(rest, this.bun, 0.08 / far) : this.bun;
    dot(c, BODY.skin, j.head, 0.14);
    dot(c, BODY.hair, at(0.035, 0.04), 0.133);
    dot(c, BODY.hair, bun, 0.07);
  }
}

function line(c: CanvasRenderingContext2D, color: string, width: number, ...pts: Vec[]): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.stroke();
}
function dot(c: CanvasRenderingContext2D, color: string, p: Vec, r: number): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, Math.PI * 2);
  c.fill();
}
