import { el } from './dom';
import type { Scene } from './render/scene';
import { store, type Save } from './save';
import { Playback, type Clip } from './sim/tape';
import { STEP, type GameEvent } from './sim/trampoline';

const SPEEDS: [number, string][] = [[1, 'Normal'], [0.5, 'Slow'], [0.2, 'Slowest']];
const REST = 0.7; // s it stays on the last moment before going round again

/** Watching the last trick, combo, dive or crash again. */
export class Replay {
  private play: Playback | null = null;
  private clips: Clip[] = [];
  private owed = 0;
  private rest = 0;
  private paused = false;
  private dragging = false;
  private bar = el('input', { type: 'range', min: '0', step: '1', ariaLabel: 'Moment' });
  private go = el('button', { className: 'go', onclick: () => this.toggle() });
  private title = el('strong', {});

  constructor(private root: HTMLElement, private save: Save, private scene: Scene, private echo: (e: GameEvent, sim: Playback['sim']) => void, private closed: () => void) {
    this.bar.oninput = () => { this.dragging = true; this.seek(+this.bar.value); };
    this.bar.onchange = () => { this.dragging = false; };
    // Anywhere on the picture stops it and starts it.
    root.onclick = (e) => { if (e.target === root) this.toggle(); };
  }

  get isOpen(): boolean {
    return !!this.play;
  }

  get sim(): Playback['sim'] {
    return this.play!.sim;
  }
  /** s of its own time in the last frame. */
  passed = 0;

  /** How fast it goes now, for the sound of the air. */
  get rate(): number {
    return this.paused || this.dragging ? 0 : this.save.replaySpeed;
  }

  open(clips: Clip[]): void {
    if (!clips.length) return;
    this.clips = clips;
    this.root.hidden = false;
    this.show(clips[0]);
  }

  close(): void {
    if (!this.play) return;
    this.play = null;
    this.clips = [];
    this.root.hidden = true;
    this.closed();
  }

  private show(clip: Clip): void {
    this.play = new Playback(clip);
    this.owed = this.rest = 0;
    this.paused = this.dragging = false;
    this.bar.max = `${this.play.length}`;
    this.title.textContent = clip.name;
    this.sheet(clip);
    this.scene.high = clip.cliff;
    this.scene.walled = clip.start.wall;
    this.scene.room = (this.root.querySelector('.deck') as HTMLElement).offsetHeight + 72;
    this.again();
  }

  private sheet(now: Clip): void {
    const { save } = this;
    const choice = (text: string, on: boolean, pick: () => void) => {
      const b = el('button', { textContent: text, onclick: pick });
      b.setAttribute('aria-pressed', `${on}`);
      return b;
    };
    const set = (change: Partial<Save>) => { Object.assign(save, change); store(save); this.sheet(now); };
    const top = el('div', { className: 'top' }, this.title, el('button', { textContent: 'Done', onclick: () => this.close() }));
    const what = this.clips.length > 1 ? [el('div', { className: 'pick' }, ...this.clips.map((c, i) => choice(i ? 'Whole combo' : 'Last trick', c === now, () => this.show(c))))] : [];
    const speeds = el('div', { className: 'pick' }, ...SPEEDS.map(([v, name]) => choice(name, save.replaySpeed === v, () => set({ replaySpeed: v }))));
    const repeat = choice('Repeat', save.replayLoop, () => set({ replayLoop: !save.replayLoop }));
    repeat.className = 'repeat';
    this.root.replaceChildren(el('div', { className: 'deck' }, top, ...what, el('div', { className: 'line' }, this.go, this.bar), el('div', { className: 'line' }, speeds, repeat)));
    this.mark();
  }

  private mark(): void {
    const still = this.paused || (!!this.play?.over && !this.save.replayLoop);
    this.go.classList.toggle('still', still);
    this.go.setAttribute('aria-label', still ? 'Play' : 'Pause');
  }

  private toggle(): void {
    if (!this.play) return;
    if (this.play.over) this.again();
    else this.paused = !this.paused;
    this.mark();
  }

  private again(): void {
    this.paused = false;
    this.seek(0);
  }

  private seek(to: number): void {
    const play = this.play!;
    this.scene.cut();
    this.owed = this.rest = 0;
    play.seek(to, (sim, at) => { if (at > to - 100) this.scene.trace(sim); });
    this.mark();
  }

  /** One frame, `real` seconds after the last. */
  frame(real: number): void {
    const play = this.play!;
    let passed = real * this.rate;
    if (play.over && !this.dragging) {
      this.rest += real;
      passed = 0;
      if (this.rest > REST && this.save.replayLoop && !this.paused) this.again();
      this.mark();
    }
    this.passed = passed;
    this.owed += passed;
    while (this.owed >= STEP && !play.over) {
      this.owed -= STEP;
      for (const e of play.step()) this.echo(e, play.sim);
      this.scene.trace(play.sim);
    }
    if (play.over) this.owed = 0;
    if (!this.dragging) this.bar.value = `${play.at}`;
    this.bar.style.setProperty('--done', `${(play.at / play.length) * 100}%`);
    this.scene.draw(play.sim, passed, { glow: false, calm: this.save.calm, title: false }, play.over ? 1 : this.owed / STEP);
  }
}
