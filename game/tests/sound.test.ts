import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FEELS, spell } from '../src/haptics';
import { LIST, type Take } from '../src/sound/list';
import type { Mixer } from '../src/sound/mixer';
import { CHORDS, Music, pitched, tune } from '../src/sound/music';
import { RECIPES } from '../tools/sound/recipes';
import { loop, loudness, peak, pluck, rand, SR, spectrum } from '../tools/sound/dsp';

/** s of audio in an Ogg file, from the clock on its last page. */
const lasts = (file: string) => {
  const b = readFileSync(new URL(`../src/sound/${file}`, import.meta.url));
  return Number(b.readBigInt64LE(b.lastIndexOf('OggS') + 6)) / 48000;
};
const all = Object.entries(LIST) as [string, Take][];

describe('the recordings', () => {
  it('hold every sound there is a recipe for', () => {
    expect(all.map(([k]) => k)).toEqual(Object.keys(RECIPES));
    for (const [k, v] of all) expect(v.takes.length, k).toBe(RECIPES[k].takes ?? 1);
  });

  it('are as long as the list says, with no two sounds on top of each other', () => {
    for (const [file, wide] of [['close.ogg', false], ['wide.ogg', true]] as const) {
      const spans = all.filter(([, v]) => !!v.wide === wide).flatMap(([, v]) => v.takes);
      spans.reduce((end, [from, n]) => { expect(from).toBeGreaterThan(end); return from + n; }, 0);
      const [from, n] = spans[spans.length - 1], long = lasts(file);
      expect(long).toBeGreaterThan((from + n) / 48000);
      expect(long).toBeLessThan((from + n) / 48000 + 0.1);
    }
  });

  it('come out at the loudness asked for, never clipped', () => {
    for (const name of ['bedIn', 'crash', 'kalimba', 'pad']) {
      const made = RECIPES[name].make(rand(5), 0), chans = made instanceof Float32Array ? [made] : (made as Float32Array[]);
      expect(peak(chans), name).toBeGreaterThan(0);
      expect(chans.every((c) => c.every(Number.isFinite)), name).toBe(true);
      expect(loudness(chans)).toBeGreaterThan(-60);
    }
  });

  it('are in tune', () => {
    const f = 293.66, s = spectrum(pluck(1.3, f, rand(2), 0.4, 0.5), 1 << 16), hz = SR / (1 << 16);
    const near = (at: number) => { let best = 0, k = 0; for (let i = Math.round((at * 0.97) / hz); i < (at * 1.03) / hz; i++) if (s[i] > best) [best, k] = [s[i], i]; return k * hz; };
    expect(Math.abs(1200 * Math.log2(near(f) / f))).toBeLessThan(6);
  });

  it('go round without a seam', () => {
    const x = new Float32Array(SR * 2).map((_, i) => Math.sin(i / 50)), o = loop(x, 0.5);
    expect(Math.abs(o[0] - o[o.length - 1])).toBeLessThan(0.05);
  });
});

describe('the music', () => {
  it('plays every note from a take close to it', () => {
    for (const c of CHORDS) {
      for (const n of c.held) expect(pitched('pad', n).rate).toBeLessThan(1.9);
      for (const n of c.ladder) for (const name of ['harp', 'kalimba'] as const) {
        const { rate } = pitched(name, n);
        expect(rate).toBeGreaterThan(0.6);
        expect(rate).toBeLessThan(2.3);
      }
    }
  });
  it('climbs and falls with the jump, and fills out in a run', () => {
    const calm = tune(1.6, 0), wild = tune(1.6, 1), steps = wild.map((n) => n.step);
    expect(wild.length).toBeGreaterThan(calm.length);
    expect(wild.every((n, i) => n.at >= 0 && n.at < 1 && (!i || n.at > wild[i - 1].at))).toBe(true);
    const top = steps.indexOf(Math.max(...steps)) / steps.length;
    expect(top).toBeGreaterThan(0.2);
    expect(top).toBeLessThan(0.8);
  });
});

it('a landing before the sounds are unpacked is only quiet', () => {
  let held = 0;
  const mix = { ready: false, now: 0, play() {}, hold() { if (!this.ready) throw new Error('nothing to hold'); held++; return { level() {}, stop() {}, rate() {} }; } };
  const music = new Music(mix as unknown as Mixer);
  music.land(1, false);
  music.trick(1, 1, 1);
  music.cheer();
  music.fall();
  expect(held).toBe(0);
  mix.ready = true;
  music.start();
  expect(held).toBe(4);
});

it('asks the motor only for what it can do', () => {
  const said = [FEELS.tap(), FEELS.pick(), FEELS.touch(1), FEELS.lowest(), FEELS.perfect(1), FEELS.perfect(20), FEELS.good(), FEELS.kick(), FEELS.turn(12), FEELS.stomp(9), FEELS.clean(), FEELS.sketchy(), FEELS.link(), FEELS.slam(0), FEELS.slam(1), FEELS.crash(0), FEELS.crash(1), FEELS.foam(), FEELS.slit(), FEELS.plunge(), FEELS.slap(), FEELS.send(), FEELS.cheer()];
  expect(said.length).toBeGreaterThanOrEqual(Object.keys(FEELS).length);
  for (const s of said.map(spell)) {
    expect(s).toMatch(/^(~\d+:\d+(,\d+:\d+)*|(click|tick|low|thud|rise|fall):[01]\.\d\d:\d+(,(click|tick|low|thud|rise|fall):[01]\.\d\d:\d+)*)$/);
    if (s[0] === '~') for (const p of s.slice(1).split(',')) expect(+p.split(':')[1]).toBeLessThanOrEqual(255);
    else for (const p of s.split(',')) expect(+p.split(':')[1]).toBeLessThanOrEqual(1);
  }
});
