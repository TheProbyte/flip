import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { db, gain, loudness, peak, rand, SR, type Buf } from './dsp';
import { RECIPES } from './recipes';

// `npm run sounds` makes every sound in the game, by itself and from nothing, and packs them into a narrow and a wide
// recording, and one for each place, with a list of where each begins. Names after it make only those, as separate files to look at in $OUT.
const only = process.argv.slice(2), out = process.env.OUT ?? join(tmpdir(), 'flip-sounds');
mkdirSync(out, { recursive: true });

function wav(file: string, chans: Buf[]): void {
  const n = chans[0].length, c = chans.length, b = Buffer.alloc(44 + n * c * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(c, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * c * 4, 28); b.writeUInt16LE(c * 4, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(n * c * 4, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeFloatLE(chans[k][i], 44 + (i * c + k) * 4);
  writeFileSync(file, b);
}

const GAP = Math.round(0.03 * SR); // of quiet between two, or of a loop going on, so packing blurs nothing
const packs: Record<string, { chans: Buf[][]; at: number; wide: boolean }> = {};
const list: Record<string, { pack: string; wide?: true; loop?: true; takes: [from: number, length: number][] }> = {};
Object.entries(RECIPES).forEach(([name, q], id) => {
  if (only.length && !only.includes(name)) return;
  const takes: [number, number][] = [], to_ = q.pack ?? (q.wide ? 'wide' : 'close'), pack = (packs[to_] ??= { chans: [], at: 0, wide: to_ !== 'close' });
  for (let i = 0; i < (q.takes ?? 1); i++) {
    const made = q.make(rand(id * 100 + i + 1), i);
    let chans = made instanceof Float32Array ? [made] : (made as Buf[]);
    chans = chans.map((c) => { const m = c.reduce((a, v) => a + v, 0) / c.length; return q.loop ? c.map((v) => v - m) : c; });
    const by = Math.min(db(q.level - loudness(chans)), db(-1.5) / peak(chans)); // sharp ones stop at full scale
    chans = chans.map((c) => gain(c, by));
    let n = chans[0].length;
    if (!q.loop) { // stop once it can no longer be heard, and never with a click
      while (n > 480 && chans.every((c) => Math.abs(c[n - 1]) < 0.0004)) n--;
      const fade = Math.min(n, 480);
      chans = chans.map((c) => c.slice(0, n).map((v, k) => (n - k < fade ? v * ((n - k) / fade) : v)));
    }
    if (only.length) wav(join(out, `${name}${i}.wav`), chans);
    console.log(`${name.padEnd(9)}${i} ${(n / SR).toFixed(2)} s  loud ${loudness(chans).toFixed(1)}  peak ${(20 * Math.log10(peak(chans))).toFixed(1)}`);
    takes.push([pack.at + GAP, n]);
    pack.at += n + 2 * GAP;
    if (pack.wide && chans.length < 2) chans = [chans[0], chans[0]];
    pack.chans.push(chans.map((c) => {
      const o = new Float32Array(n + 2 * GAP);
      o.set(c, GAP);
      if (q.loop) { o.set(c.slice(n - GAP), 0); o.set(c.slice(0, GAP), GAP + n); }
      return o;
    }));
  }
  list[name] = { pack: to_, ...(q.wide && { wide: true as const }), ...(q.loop && { loop: true as const }), takes };
});
if (!only.length) {
  Object.entries(packs).forEach(([k, p]) => {
    const all = Array.from({ length: p.wide ? 2 : 1 }, (_, c) => { const o = new Float32Array(p.at); let at = 0; for (const s of p.chans) { o.set(s[c], at); at += s[c].length; } return o; });
    const file = join(out, `${k}.wav`), to = new URL(`../../src/sound/${k}.ogg`, import.meta.url).pathname;
    mkdirSync(join(to, '..'), { recursive: true });
    wav(file, all);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-c:a', 'libopus', '-b:a', k === 'wide' ? '64k' : p.wide ? '56k' : '48k', '-vbr', 'on', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', to]);
    console.log(to, (p.at / SR).toFixed(1), 's', Math.round(readFileSync(to).length / 1024), 'KB');
    rmSync(file);
  });
  const row = (v: object) => JSON.stringify(v).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'").replace(/,/g, ', ');
  writeFileSync(new URL('../../src/sound/list.ts', import.meta.url), `/** Made by \`npm run sounds\`: where each sound is in its recording, in samples at 48 kHz. */
export interface Take { pack: string; wide?: true; loop?: true; takes: [from: number, length: number][] }
export const LIST = {
${Object.entries(list).map(([k, v]) => `  ${k}: ${row(v)},`).join('\n')}
} satisfies Record<string, Take>;
export type SoundName = keyof typeof LIST;
`);
}
