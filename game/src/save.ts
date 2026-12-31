import type { Line } from './daily';
import { freshFit, SETS, type Fit } from './looks';
import { count } from './sim/tricks';
import { DEFAULTS, type Tuning } from './sim/tuning';

/** Everything kept between plays. Bump VERSION and add a step in `load` when the shape changes. */
const KEY = 'flip-save';
const VERSION = 11;

export interface Save {
  version: number;
  best: number;
  streak: number;
  perfects: number;
  combo: string[]; // the longest run of tricks in a row
  tricks: Record<string, number>; // times landed, by name
  lessons: number;
  twoHands: boolean; // has used a second finger
  toldPractice: boolean; // has been told tricks can be practised
  day: Line | null; // the line being tried
  lines: number; // landed so far
  showLine: boolean;
  fit: Fit;
  closet: Fit[]; // looks the player kept
  bed: string;
  looks: string[]; // earned and announced
  sound: boolean;
  music: boolean;
  vibration: boolean;
  glow: boolean;
  guides: boolean; // say what each swipe was, until it is known
  used: Record<string, number>; // times each move was named on screen
  calm: boolean;
  replays: boolean; // offer to watch things again
  replaySpeed: number;
  replayLoop: boolean;
  smooth: boolean; // as many frames as the screen can show
  cliff: boolean; // the trampoline stands on the cliff
  cliffSeen: boolean; // has been there
  floor: boolean; // tumbling along the spring floor instead
  floorSeen: boolean;
  floorLessons: number;
  pass: string[]; // the moves of the best pass
  passBest: number; // and its points
  dives: Record<string, number>; // best score for each
  autoCheck: boolean;
  lastCheck: number;
  lastVersion: string;
  tuning: Partial<Tuning>; // only what differs from the defaults
}

export const fresh = (): Save => ({
  version: VERSION, best: 0, streak: 0, perfects: 0, combo: [], tricks: {}, lessons: 0, twoHands: false, toldPractice: false,
  day: null, lines: 0, showLine: true, fit: freshFit(), closet: [], bed: 'coral', looks: [],
  sound: true, music: true, vibration: true, glow: true, guides: true, used: {}, replays: true, replaySpeed: 0.5, replayLoop: true, smooth: false, cliff: false, cliffSeen: false, floor: false, floorSeen: false, floorLessons: 0, pass: [], passBest: 0, dives: {},
  calm: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  autoCheck: true, lastCheck: 0, lastVersion: '', tuning: {},
});

const BASICS = ['tuck', 'twist', 'pike', 'Back', 'Front', 'Back drop', 'Front drop', 'Fast back', 'Fast front', 'Push', 'Stay low'];

/** 0.1 called a few tricks something else. */
const RENAMED: Record<string, string> = {
  'Back flip': 'Back tuck', 'Front flip': 'Front tuck',
  'Back flip, half twist': 'Back half', 'Front flip, full twist': 'Front full',
};

/** 0.3 names a drop for the landing alone, and has no splits. '' drops the entry. */
function since03(name: string): string {
  if (/ to seat$/.test(name)) return 'Seat drop';
  if (/ to back$/.test(name)) return 'Back drop';
  if (/ to (stomach|front)$/.test(name)) return 'Front drop';
  const part = /^\d*([¼¾]) (back|front)/.exec(name);
  if (part) return (part[1] === '¼') === (part[2] === 'back') ? 'Back drop' : 'Front drop';
  if (/ to feet$/.test(name) || /^\d*½ /.test(name) || name === 'Split jump') return '';
  return name.replace(/flash kick/i, (m) => (m[0] === 'F' ? 'Back layout' : 'layout')).replace(/front split/i, (m) => (m[0] === 'F' ? 'Front layout' : 'front layout'));
}

const renamed = (all: Record<string, number> = {}, name: (t: string) => string) => Object.fromEntries(Object.entries(all).map(([t, n]) => [name(t), n]));

export function upgrade(old: Save): Save {
  if (old.version < 2) {
    const tricks: Record<string, number> = {};
    for (const t of Object.values(old.tricks as unknown as Record<string, { name: string; count: number }>)) {
      const name = RENAMED[t.name] ?? t.name;
      tricks[name] = (tricks[name] ?? 0) + t.count;
    }
    old.tricks = tricks;
  }
  if (old.version < 3) {
    const tricks: Record<string, number> = {};
    for (const [name, n] of Object.entries(old.tricks)) {
      const now = since03(name);
      if (now) tricks[now] = (tricks[now] ?? 0) + n;
    }
    old.tricks = tricks;
    old.lessons = 0; // flips are thrown differently now
  }
  if (old.version < 4 && old.tricks['Front 4½']) {
    old.tricks.Frydolph = old.tricks['Front 4½'];
    delete old.tricks['Front 4½'];
  }
  if (old.version < 6) { // whole outfits became parts
    const { outfit } = old as unknown as { outfit?: string };
    old.fit = { ...freshFit(), ...SETS.find((s) => s.id === (outfit === 'star' ? 'stardust' : outfit))?.clothes };
    if (outfit === 'dojo' || outfit === 'street') old.fit.hair = 'short';
    delete (old as unknown as { outfit?: string }).outfit;
  }
  if (old.version < 7) { // its real name
    const was = 'Cork-in back-out', now = 'Snatch cannon', name = (t: string) => (t === was ? now : t);
    if (old.tricks[was]) old.tricks[now] = old.tricks[was];
    delete old.tricks[was];
    old.combo = old.combo?.map(name);
    if (old.day) old.day.tricks = old.day.tricks.map(name);
    // Someone who has been at it a while doesn't need the basics spelled out again.
    if (Object.values(old.tricks).reduce((a, b) => a + b, 0) >= 40) old.used = Object.fromEntries(BASICS.map((w) => [w, 99]));
  }
  if (old.version < 8 && old.lessons >= 3) old.lessons++; // one more came in before the fourth
  if (old.version < 9) { // past quint there were only numbers
    const name = (t: string) => t.replace(/\b(\d+)x /g, (_, n) => `${count(+n)} `).replace(/^./, (c) => c.toUpperCase());
    old.tricks = renamed(old.tricks, name);
    old.dives = renamed(old.dives, name);
    old.combo = old.combo?.map(name);
  }
  old.fit = { ...freshFit(), ...old.fit };
  if (old.version < 10) old.floorLessons = 0; // the floor is taught from the start now
  if (old.version < 11) {
    if (old.lessons === 12) old.lessons++; // the last tip used to stay up for good
    old.floorLessons = Math.min(old.floorLessons, 3); // the floor has an end to reach now
    old.pass = [];
  }
  return { ...old, version: VERSION };
}

export function load(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') return upgrade({ ...fresh(), ...raw });
  } catch { /* unreadable save: start fresh */ }
  return fresh();
}

export function store(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch { /* storage full or blocked: keep playing */ }
}

export const tuningOf = (save: Save): Tuning => ({ ...DEFAULTS, ...save.tuning });
