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
  private slow = 1;
  private jump = { time: 0, flips: 0, left: 0 };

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
      this.music.start();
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
    this.mix?.close(away ? 700 : 20000, 0.12);
    this.levels(0.12);
  }

  private levels(slowly: number): void {
    const { mix, on, away } = this;
    if (!mix) return;
    if (on && !document.hidden) void mix.ctx.resume();
    mix.level(on ? LOUD : 0, slowly);
    mix.level(this.tuneful ? MUSIC * (away ? 0.7 : 1) : 0, slowly, 'music');
    mix.level(away ? 0 : 1, slowly, 'world');
    mix.level(FAR * (away ? 0.5 : 1), slowly, 'far');
  }

  /** Every frame: `dt` s of the body's time went by, at `pace` times the usual. `watched` when it is a replay. */
  follow(sim: Trampoline, place: Place, dt: number, pace: number, watched = false): void {
    const { mix, foley, jump } = this;
    if (!mix || !foley) return;
    this.hard = sim.hard;
    this.slow = 0.62 + 0.38 * pace;
    foley.follow(sim, dt, pace);
    foley.around(place, Math.max(0, sim.y), dt / (pace || 1));
    this.music.height(Math.min(1, sim.height / 11));
    if (sim.phase !== 'air') { jump.time = 0; return; }
    const left = sim.airLeft;
    if (!jump.time) {
      jump.time = left + sim.airTime;
      if (!watched) this.music.leave(jump.time);
    }
    if (!watched && dt > 0) this.music.fly(1 - left / jump.time, 0.034 / jump.time, jump.time, pace);
  }
  /** Time jumped, as when a replay goes back to its start. */
  cut(): void {
    this.foley?.cut();
    this.jump.time = 0;
  }

  /** How many tricks there have been in a row. */
  set run(n: number) {
    if (this.mix) this.music.heat = Math.min(1, n / 7);
  }

  /** Down on it, 0..1 hard, standing or not. */
  touch(strength: number, trick = false, watched = false): void {
    const s = this.slow;
    this.mix?.play(this.hard ? 'floorIn' : 'bedIn', { gain: 0.4 + 0.75 * strength, rate: about((1.12 - 0.2 * strength) * s), wet: 0.1 });
    if (this.hard || strength < 0.25) { if (!watched) this.tone(strength, trick); return; }
    this.mix?.play('bedDown', { gain: 0.3 + 0.9 * strength, rate: about((1.1 - 0.15 * strength) * s), after: 0.03, wet: 0.05 });
    if (!watched) this.tone(strength, trick);
  }
  private tone(strength: number, trick: boolean): void {
    if (this.mix) this.music.land(strength, trick);
  }

  /** Off it again. `drive`: 0..1 how well the moment was met. */
  launch(height: number, drive: number): void {
    const v = Math.min(1, height / 8);
    this.mix?.play(this.hard ? 'floorOut' : 'bedOut', { gain: 0.35 + 0.55 * v + 0.3 * drive, rate: about((0.86 + 0.26 * v) * this.slow, 0.03), wet: 0.12 });
  }

  /** `in` s from now is the moment to let go: a swell that ends just there. */
  swell(when: number): void {
    const from = 0.55 - when;
    if (this.mix && this.tuneful && from < 0.4) this.music.note('back', 74, { from: Math.max(0, from), after: Math.max(0, -from), gain: 0.55, wet: 0.2 });
  }

  /** Let go: a bell when it was perfect, less when it was not. */
  timing(call: string, row: number): void {
    if (!this.mix) return;
    if (call === 'perfect') {
      this.music.perfect(row);
      this.mix.play('spark', { gain: 0.6 + 0.08 * Math.min(6, row), bus: 'near' });
    } else if (call === 'good') this.music.note('mallet', 74, { gain: 0.5, bus: 'near' });
    else this.mix.play('tap', { gain: 0.5, rate: 0.7, bus: 'near' });
  }

  /** Landed. `size`: how much of a trick it was, in flips. `grade`: 0..1. */
  trick(run: number, size: number, grade: number): void {
    if (!this.mix) return;
    this.run = run;
    this.music.trick(run, size, grade);
    if (grade === 1) this.mix.play('slam', { gain: 0.5 + 0.12 * Math.min(4, size), rate: 0.8, wet: 0.16 }); // stomped
  }
  /** A move on the way, hands down. */
  step(run: number): void {
    if (this.mix) this.music.step(run);
  }
  bell(row: number): void {
    if (this.mix) this.music.perfect(row);
  }
  /** Tricks are over, and it was more than one. */
  cheer(): void {
    if (this.mix) this.music.cheer();
  }
  ended(): void {
    this.run = 0;
  }

  /** A hand or a body on the floor again. */
  slam(force: number): void {
    if (this.hard && force <= 0.1) this.mix?.play('hand', { rate: about(this.slow), pan: Math.random() * 0.3 - 0.15 });
    else this.mix?.play('slam', { gain: 0.35 + 0.85 * force, rate: about(this.slow) });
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
    mix.close(420, 0.03, 0.04);
    mix.close(20000, 0.35, 0.25 + 0.4 * force);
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
    this.mix?.play('riser', { from: Math.max(0, 1.5 - when), bus: this.tuneful ? 'music' : 'world', gain: 1.2, wet: 0.2 });
  }

  /** Buttons and the like. */
  tap(up = 0): void {
    this.mix?.play('tap', { rate: about(1 + 0.18 * up, 0.02), bus: 'near', wet: 0.03 });
  }
  paper(up: boolean): void {
    this.mix?.play('paper', { rate: up ? 1.08 : 0.86, gain: up ? 1 : 0.8, bus: 'near', wet: 0.05 });
  }
  tick(rate = 1): void {
    this.mix?.play('tick', { rate, bus: 'near', wet: 0.03 });
  }
  /** Something new in the book. */
  gift(): void {
    if (this.mix) [81, 86, 90].forEach((n, i) => this.music.note('bell', n, { after: 0.9 + i * 0.11, gain: 0.4, bus: 'near', wet: 0.5 }));
  }
}
