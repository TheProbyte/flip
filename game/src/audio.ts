import { Spot } from './sim/spot';
import { Foley, type Place } from './sound/foley';
import { fetchSounds, Mixer } from './sound/mixer';
import { Music } from './sound/music';
import type { Trampoline } from './sim/trampoline';

const LOUD = 0.95, MUSIC = 0.8, FAR = 1;
/** A touch higher or lower each time, as nothing real ever sounds the same twice. */
const about = (rate: number, by = 0.05) => rate * (1 - by + Math.random() * by * 2);

/** Everything there is to hear. The recordings are made by `npm run sounds`; this says when each is played, and how. */
export class Sound {
  private mix: Mixer | null = null;
  private music!: Music;
  private foley: Foley | null = null;
  private on = true;
  private tuneful = true;
  private away = false; // a sheet is over the game
  private hard = false;
  private grass = false;
  private slow = 1;

  constructor() {
    if (typeof OfflineAudioContext !== 'undefined') void fetchSounds().catch(() => {});
  }

  /** Browsers only allow audio after a touch, so call this from one. */
  unlock(): void {
    if (this.mix) {
      if (this.mix.ctx.state === 'suspended' && !document.hidden) void this.mix.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const mix = (this.mix = new Mixer(() => {
      this.foley = new Foley(mix);
    }));
    this.music = new Music(mix);
    this.levels(0.01);
  }

  setEnabled(on: boolean, music: boolean): void {
    if (on === this.on && music === this.tuneful) return;
    [this.on, this.tuneful] = [on, music];
    this.levels(0.05);
  }

  /** The app is out of sight. */
  pause(paused: boolean): void {
    if (this.mix) void (paused || !this.on ? this.mix.ctx.suspend() : this.mix.ctx.resume());
  }

  /** With a sheet over the game only the music goes on, as if from the next room. */
  behind(away: boolean): void {
    if (away === this.away) return;
    this.away = away;
    this.mix?.close(away ? 700 : this.mix.open, 0.12);
    this.levels(0.12);
  }

  private levels(slowly: number): void {
    const { mix, on, away } = this;
    if (!mix) return;
    if (on && !document.hidden) void mix.ctx.resume();
    else if (!on) setTimeout(() => { if (!this.on) void mix.ctx.suspend(); }, 400); // nothing to work out while it is off
    mix.level(on ? LOUD : 0, slowly);
    mix.level(this.tuneful ? MUSIC * (away ? 0.7 : 1) : 0, slowly, 'music');
    mix.level(away ? 0 : 1, slowly, 'world');
    mix.level(FAR * (away ? 0.5 : 1), slowly, 'far');
  }

  /** Every frame: `dt` s of the body's time went by, at `pace` times the usual. `watched` when it is a replay. */
  follow(sim: Trampoline, place: Place, dt: number, pace: number, watched = false): void {
    const { mix, foley } = this, real = dt / (pace || 1);
    if (!mix || !foley) return;
    this.hard = sim.hard;
    this.grass = sim instanceof Spot;
    this.slow = 0.62 + 0.38 * pace;
    foley.follow(sim, dt, pace);
    foley.around(place, Math.max(0, sim.y), real, watched ? 0 : this.music.heat);
    this.music.follow(real, Math.min(1, sim.height / 11));
  }
  /** Time jumped, as when a replay goes back to its start. */
  cut(): void {
    this.foley?.cut();
  }

  /** How many tricks there have been in a row. */
  set run(n: number) {
    if (this.mix) this.music.heat = Math.min(1, n / 7);
  }

  /** Down on it, 0..1 hard. */
  touch(strength: number): void {
    const s = this.slow;
    if (this.grass) { // feet on soft ground: a thud, and the grass giving way
      this.mix?.play('step', { gain: 0.5 + 0.4 * strength, rate: about((0.84 - 0.14 * strength) * s), wet: 0.08 });
      this.mix?.play('leaves', { gain: 0.05 + 0.1 * strength, rate: about(1.25 * s, 0.08), wet: 0.05 });
      return;
    }
    this.mix?.play(this.hard ? 'floorIn' : 'bedIn', { gain: 0.24 + 0.4 * strength, rate: about((1.02 - 0.16 * strength) * s), wet: 0.12 });
    if (!this.hard && strength > 0.25) this.mix?.play('bedDown', { gain: 0.2 + 0.35 * strength, rate: about((1.0 - 0.15 * strength) * s), after: 0.02, wet: 0.05 });
  }

  /** Off it again. `drive`: 0..1 how well the moment was met. */
  launch(height: number, drive: number): void {
    const v = Math.min(1, height / 8);
    if (this.grass) {
      this.mix?.play('step', { gain: 0.3 + 0.3 * drive, rate: about(1.12 * this.slow), wet: 0.08 });
      this.mix?.play('swish', { gain: 0.16 + 0.2 * v + 0.12 * drive, rate: about(0.86 * this.slow), wet: 0.12 });
      return;
    }
    this.mix?.play(this.hard ? 'floorOut' : 'bedOut', { gain: 0.2 + 0.32 * v + 0.16 * drive, rate: about((0.82 + 0.16 * v) * this.slow, 0.03), wet: 0.12 });
  }

  /** `when` s from now is the moment to let go: a breath in that ends just there. */
  swell(when: number): void {
    const from = 0.55 - when;
    if (from < 0.4) this.mix?.play('breath', { gain: 0.6, from: Math.max(0, from), after: Math.max(0, -from), wet: 0.05 });
  }

  /** Let go at just the right moment: everything opens up for a second. The first is the biggest, so it never wears out. */
  perfect(row: number): void {
    this.mix?.play('bloom', { gain: row > 1 ? 0.34 : 0.65, rate: about(1, 0.004), bus: 'near', wet: 0.35 });
  }

  /** Landed. `size`: how much of a trick it was, in flips. `grade`: 0..1. */
  trick(run: number, size: number, grade: number): void {
    if (!this.mix) return;
    this.run = run;
    this.music.trick(run);
    if (grade < 0.5) return;
    this.foley?.stir((0.35 + 0.12 * Math.min(5, size)) * (grade === 1 ? 1 : 0.6), about(1, 0.08), 0.03);
    if (grade === 1) this.mix.play('slam', { gain: 0.32 + 0.09 * Math.min(4, size), rate: 0.8, wet: 0.2 }); // stomped
  }
  /** Something to be proud of: the whole place joins in. */
  cheer(): void {
    if (!this.mix) return;
    this.music.cheer();
    this.mix.play('bloom', { gain: 0.7, bus: 'near', wet: 0.4 });
    this.foley?.stir(0.65, 1, 0.1);
    for (const after of [0.35, 1.3]) this.foley?.sing(0.7, after);
  }
  ended(): void {
    this.run = 0;
  }

  /** A hand or a body on the floor again. */
  slam(force: number): void {
    if (this.hard && force <= 0.1) this.mix?.play('hand', { gain: 0.65, rate: about(this.slow), pan: Math.random() * 0.3 - 0.15 });
    else this.mix?.play('slam', { gain: 0.35 + 0.85 * force, rate: about(this.slow) });
  }

  /** A foot on the wall, or both pushing off from it. */
  foot(push = false): void {
    this.mix?.play('step', { gain: push ? 0.75 : 0.5, rate: about((push ? 0.86 : 1.02) * this.slow, 0.05), pan: 0.3, wet: 0.1 });
    if (push) this.mix?.play('swish', { gain: 0.3, rate: about(0.9 * this.slow), wet: 0.12 });
  }

  /** The wall coming or going. */
  slide(here: boolean): void {
    this.mix?.play('swish', { gain: 0.3, rate: 0.55, pan: 0.5, wet: 0.15 });
    if (here) this.mix?.play('slam', { gain: 0.22, rate: 0.8, pan: 0.4, after: 0.72, wet: 0.15 });
  }

  kick(): void {
    this.mix?.play('kick', { rate: about(this.slow) });
  }

  /** The worst of it, then ears ringing while time stands still. */
  crash(force: number, watched = false): void {
    const { mix } = this;
    if (!mix) return;
    mix.play('crash', { gain: 0.55 + 0.55 * force, rate: about((1.08 - 0.16 * force) * this.slow), wet: 0.22, bus: 'near' });
    if (watched) return;
    this.run = 0;
    this.music.fall();
    this.foley?.hush();
    mix.close(420, 0.03, 0.04);
    mix.close(mix.open, 0.35, 0.25 + 0.4 * force);
    if (this.tuneful) mix.duck('music', 0.12, 0.7 + 0.5 * force, 0.8, MUSIC);
  }

  splash(kind: 'column' | 'plain' | 'sheet', force: number): void {
    const { mix } = this;
    if (!mix) return;
    mix.play(kind === 'sheet' ? 'slap' : kind === 'column' ? 'slit' : 'plunge', { gain: 0.7 + 0.4 * force, rate: about(this.slow, 0.03), bus: 'near', wet: 0.2 });
  }

  /** Into the foam. */
  foam(force: number): void {
    this.mix?.play('foam', { gain: 0.6 + 0.5 * force, rate: about(this.slow, 0.03), wet: 0.1 });
  }

  /** On the launch pad, `when` s before taking off. */
  send(when: number): void {
    this.mix?.play('riser', { from: Math.max(0, 1.5 - when), gain: 1.1, wet: 0.2 });
  }

  /** Buttons and the like. */
  tap(up = 0, gain = 1): void {
    this.mix?.play('tap', { gain, rate: about(1 + 0.12 * up, 0.03), bus: 'near', wet: 0.03 });
  }
  paper(up: boolean): void {
    this.mix?.play('paper', { rate: up ? 1.08 : 0.86, gain: up ? 1 : 0.8, bus: 'near', wet: 0.05 });
  }
  tick(rate = 1): void {
    this.mix?.play('tick', { rate, bus: 'near', wet: 0.03 });
  }
  /** Something new in the book. */
  gift(): void {
    this.mix?.play('bloom', { gain: 0.7, after: 0.9, bus: 'near', wet: 0.4 });
    this.foley?.sing(0.9, 1.2);
  }
}
