import { el, Panel } from './dom';
import { appVersion, bridge, type UpdateState } from './native';
import { store, tuningOf, type Save } from './save';
import { DEFAULTS, type Tuning } from './sim/tuning';

const FAILED: Record<string, string> = {
  offline: "Couldn't reach the update page. Check your connection and try again.",
  download: 'The download stopped partway. Try again.',
  damaged: "The download didn't match the release, so it was thrown away. Try again.",
  install: "Android couldn't install the update. Try again.",
  cancelled: 'Update cancelled. It will still be here when you want it.',
};

const SWITCHES: [keyof Save & ('cliff' | 'floor' | 'spot' | 'atWall' | 'sound' | 'music' | 'vibration' | 'glow' | 'guides' | 'replays' | 'showLine' | 'weather' | 'calm' | 'smooth' | 'autoCheck'), string][] = [
  ['atWall', 'Trampoline wall'],
  ['floor', 'Spring floor'],
  ['spot', 'Tricking spot'],
  ['cliff', 'Cliff diving'],
  ['sound', 'Sound'],
  ['music', 'Soft music in combos'],
  ['vibration', 'Vibration'],
  ['glow', 'Landing glow'],
  ['guides', 'Name moves until I know them'],
  ['replays', 'Replay button'],
  ['showLine', 'Combos to land'],
  ['weather', 'Weather'],
  ['calm', 'Steady camera'],
  ['smooth', '120 frames a second (warmer phone)'],
];

const SLIDERS: [keyof Tuning, string, number, number, number][] = [
  ['gravity', 'Gravity', 3, 10, 0.1],
  ['spin', 'Flip speed', 1.2, 4.5, 0.1],
  ['tuckRatio', 'Tuck power', 2, 4.6, 0.1],
  ['twistRate', 'Twist speed', 8, 30, 0.5],
  ['perfect', 'Perfect window', 0.05, 0.2, 0.005],
  ['assist', 'Landing help', 0, 45, 1],
  ['bedTime', 'Trampoline softness', 0.6, 1.8, 0.05],
];

export class Settings extends Panel {
  update: UpdateState = { state: 'idle' };
  private updateBox = el('div', { className: 'update' });

  constructor(root: HTMLElement, private save: Save, private applied: () => void) {
    super(root, () => this.sheet(), applied);
  }

  setUpdate(s: UpdateState): void {
    this.update = s;
    this.drawUpdate();
  }

  private sheet(): Node[] {
    const done = el('button', { textContent: 'Done', onclick: () => this.close() });
    const out: Node[] = [el('div', { className: 'bar' }, el('h2', { textContent: 'Settings' }), done)];
    for (const [key, label] of SWITCHES) out.push(this.toggle(key, label));

    out.push(el('h3', { textContent: 'Updates' }));
    this.drawUpdate();
    out.push(this.updateBox);
    if (bridge()) out.push(this.toggle('autoCheck', 'Check once a day'));

    out.push(el('h3', { textContent: 'Feel lab' }));
    out.push(el('p', { textContent: "Change how the trampoline feels. If you find something better, copy it and send it over." }));
    const t = tuningOf(this.save);
    for (const [key, label, min, max, step] of SLIDERS) out.push(this.slider(key, label, min, max, step, t[key]));
    const copy = el('button', { className: 'quiet', textContent: 'Copy my feel' });
    copy.onclick = async () => {
      const now = tuningOf(this.save);
      const text = SLIDERS.map(([k, l]) => `${l}: ${now[k]}`).join('\n');
      copy.textContent = (await copyText(text)) ? 'Copied' : "Couldn't copy";
      setTimeout(() => (copy.textContent = 'Copy my feel'), 1600);
    };
    const reset = el('button', { className: 'quiet', textContent: 'Reset feel' });
    reset.onclick = () => {
      this.save.tuning = {};
      this.commit();
      this.root.querySelectorAll<HTMLInputElement>('.slider input').forEach((i) => {
        i.value = String(DEFAULTS[i.name as keyof Tuning]);
        (i.parentElement!.querySelector('output') as HTMLOutputElement).value = i.value;
      });
    };
    out.push(el('div', { className: 'actions' }, copy, reset));
    out.push(el('h3', { textContent: 'Thanks' }));
    out.push(el('p', { textContent: 'The wind, birds, crickets, frogs and stream were recorded in US national parks by the National Park Service and the MSU Acoustic Atlas (Jennifer Jerrett). Waves by Felicity Ford, leaves by Peter Cusack, splashes by gradha.' }));
    return out;
  }

  private toggle(key: (typeof SWITCHES)[number][0], label: string): Node {
    const box = el('input', { type: 'checkbox', className: 'switch', checked: this.save[key] });
    box.setAttribute('role', 'switch');
    box.onchange = () => {
      this.save[key] = box.checked;
      if (key === 'guides') this.save.used = {}; // turned back on, it starts over
      this.commit();
    };
    return el('label', { className: 'row' }, label, box);
  }

  private slider(key: keyof Tuning, label: string, min: number, max: number, step: number, value: number): Node {
    const out = el('output', { value: String(value) });
    const range = el('input', { type: 'range', name: key, min: `${min}`, max: `${max}`, step: `${step}` });
    range.value = String(value);
    range.oninput = () => {
      const v = Number(range.value);
      out.value = range.value;
      if (v === DEFAULTS[key]) delete this.save.tuning[key];
      else this.save.tuning[key] = v;
      this.commit();
    };
    return el('label', { className: 'slider' }, el('span', { textContent: label }), out, range);
  }

  private commit(): void {
    store(this.save);
    this.applied();
  }

  private drawUpdate(): void {
    const app = bridge();
    const say = (text: string) => el('p', { textContent: text });
    const check = (text = 'Check for updates') =>
      el('button', { textContent: text, onclick: () => app?.checkForUpdate() });
    const s = this.update;
    const you = `You have version ${appVersion()}.`;
    let body: Node[];
    if (!app) body = [say('Updates arrive through the Android app. This is the browser version, which is always the latest.')];
    else {
      switch (s.state) {
        case 'idle': body = [say(you), check()]; break;
        case 'checking': {
          const b = check('Checking…');
          b.disabled = true;
          body = [say(you), b];
          break;
        }
        case 'current': body = [say(`${you} That's the newest one.`), check('Check again')]; break;
        case 'available': {
          const notes = el('ul');
          for (const n of s.notes) notes.append(el('li', { textContent: n }));
          body = [
            say(`Version ${s.version} is ready (${(s.size / 1048576).toFixed(1)} MB). ${you}`), notes,
            el('button', { textContent: 'Update', onclick: () => app.startUpdate() }),
          ];
          break;
        }
        case 'downloading':
          body = [say(`Downloading, ${Math.round(s.progress * 100)}%`), el('progress', { max: 1, value: s.progress })];
          break;
        case 'installing': body = [say('Android will ask you to confirm. Your progress stays put.')]; break;
        case 'blocked':
          body = [
            say('Android needs your OK before Flip can install its own updates. Turn on "Allow from this source", then come back.'),
            el('button', { textContent: 'Open Android settings', onclick: () => app.openInstallSettings() }),
          ];
          break;
        case 'failed': body = [say(FAILED[s.reason] ?? FAILED.install), check('Try again')]; break;
      }
    }
    this.updateBox.replaceChildren(...body);
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = el('textarea', { value: text });
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}
