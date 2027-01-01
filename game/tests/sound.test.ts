import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FEELS, spell } from '../src/haptics';
import { SCENERY } from '../src/render/scenery';
import { LIST, type SoundName, type Take } from '../src/sound/list';
import type { Mixer } from '../src/sound/mixer';
import { AIRS } from '../src/sound/places';
import { CHORDS, Music, pitched } from '../src/sound/music';
import { RECIPES } from '../tools/sound/recipes';
import { hz, loop, loudness, peak, rand, SR, spectrum, type Buf } from '../tools/sound/dsp';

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
    for (const pack of new Set(all.map(([, v]) => v.pack))) {
      const file = `${pack}.ogg`, spans = all.filter(([, v]) => v.pack === pack).flatMap(([, v]) => v.takes);
      spans.reduce((end, [from, n]) => { expect(from).toBeGreaterThan(end); return from + n; }, 0);
      const [from, n] = spans[spans.length - 1], long = lasts(file);
      expect(long).toBeGreaterThan((from + n) / 48000);
      expect(long).toBeLessThan((from + n) / 48000 + 0.1);
    }
  });

  it('come out at the loudness asked for, never clipped', () => {
    for (const name of ['bedIn', 'floorIn', 'slam', 'step', 'tap', 'pad']) {
      const made = RECIPES[name].make(rand(5), 0), chans = made instanceof Float32Array ? [made] : (made as Float32Array[]);
      expect(peak(chans), name).toBeGreaterThan(0);
      expect(chans.every((c) => c.every(Number.isFinite)), name).toBe(true);
      expect(loudness(chans)).toBeGreaterThan(-60);
    }
  });

  it('are in tune', () => {
    const [left] = RECIPES.pad.make(rand(2), 1) as [Buf, Buf], s = spectrum(left, 1 << 17), top = s.indexOf(Math.max(...s)) * (SR / (1 << 17));
    expect(Math.abs(1200 * Math.log2(top / hz(62)))).toBeLessThan(20);
  });

  it('credit every real recording used', () => {
    const at = (p: string) => new URL(`../tools/sound/${p}`, import.meta.url), credits = readFileSync(at('nature/CREDITS.md'), 'utf8');
    for (const [, name] of readFileSync(at('recipes.ts'), 'utf8').matchAll(/wild\('(\w+)'/g)) expect(credits, name).toContain(`| \`${name}\` |`);
    for (const name of ['thrush', 'lark', 'robin', 'sparrow', 'loon', 'gulls', 'chickadee', 'raven', 'geese', 'crow', 'whale']) expect(credits).toContain(`| \`${name}\` |`);
  });

  it('belong to one place each, so nothing is heard where it could not be', () => {
    expect(Object.keys(AIRS).sort()).toEqual(Object.keys(SCENERY).sort());
    const pack = (n: SoundName) => LIST[n].pack, shared = ['close', 'wide', 'rain', 'shore'];
    for (const [id, a] of Object.entries(AIRS)) {
      for (const n of [a.low, a.high, a.call, a.late]) if (n) expect([id, ...(id === 'beach' ? ['shore'] : [])], `${n} at the ${id}`).toContain(pack(n));
      expect((LIST[a.low] as Take).loop, id).toBe(true);
      expect(shared, a.stir).toContain(pack(a.stir));
    }
    for (const id of ['moon', 'wave', 'city', 'volcano']) expect(AIRS[id].call, id).toBeUndefined();
    expect(new Set(Object.values(AIRS).map((a) => a.low)).size).toBe(14);
  });

  it('go round without a seam', () => {
    const x = new Float32Array(SR * 2).map((_, i) => Math.sin(i / 50)), o = loop(x, 0.5);
    expect(Math.abs(o[0] - o[o.length - 1])).toBeLessThan(0.05);
  });
});

describe('the music', () => {
  const stage = () => {
    const mix = { ready: false, now: 0, on: 0, struck: 0, play() { mix.struck++; }, hold() { if (!mix.ready) throw new Error('nothing to hold'); mix.on++; return { level() {}, rate() {}, tone: { frequency: { setTargetAtTime() {} } }, stop() { mix.on--; } }; } };
    return { mix, music: new Music(mix as unknown as Mixer) };
  };

  it('plays every note from a take close to it', () => {
    for (const n of CHORDS.flat()) {
      expect(pitched(n).rate).toBeGreaterThan(0.6);
      expect(pitched(n).rate).toBeLessThan(1.6);
    }
  });

  it('is not there for plain bouncing or one trick, comes with a run, and leaves by itself', () => {
    const { mix, music } = stage();
    mix.ready = true;
    music.trick(1);
    expect(mix.on).toBe(0);
    music.trick(2);
    expect(mix.on).toBe(4);
    music.trick(3);
    expect(mix.on).toBe(4); // the last chord made way
    for (let t = 0; t < 6; t += 0.1) music.follow(0.1, 0.5);
    expect(mix.on).toBe(0);
    expect(mix.struck).toBe(0);
  });

  it('is only quiet when a landing comes before the sounds are unpacked', () => {
    const { mix, music } = stage();
    music.trick(5);
    music.cheer();
    music.fall();
    music.follow(0.1, 1);
    expect(mix.on).toBe(0);
  });
});

it('asks the motor only for what it can do', () => {
  const said = [FEELS.tap(), FEELS.pick(), FEELS.touch(1), FEELS.lowest(), FEELS.perfect(1), FEELS.perfect(20), FEELS.good(), FEELS.kick(), FEELS.turn(12), FEELS.half(), FEELS.stomp(9), FEELS.clean(), FEELS.sketchy(), FEELS.link(), FEELS.slam(0), FEELS.slam(1), FEELS.crash(0), FEELS.crash(1), FEELS.foam(), FEELS.slit(), FEELS.plunge(), FEELS.slap(), FEELS.send(), FEELS.cheer()];
  expect(said.length).toBeGreaterThanOrEqual(Object.keys(FEELS).length);
  for (const s of said.map(spell)) {
    expect(s).toMatch(/^(~\d+:\d+(,\d+:\d+)*|(click|tick|low|thud|rise|fall):[01]\.\d\d:\d+(,(click|tick|low|thud|rise|fall):[01]\.\d\d:\d+)*)$/);
    if (s[0] === '~') for (const p of s.slice(1).split(',')) expect(+p.split(':')[1]).toBeLessThanOrEqual(255);
    else for (const p of s.split(',')) expect(+p.split(':')[1]).toBeLessThanOrEqual(1);
  }
});
