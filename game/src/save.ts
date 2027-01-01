import { makeAsk, PLACES, type Ask, type Place } from './asks';
import { earn, freshFit, GIFTS, goFor, SETS, type Fit } from './looks';
import { count } from './sim/tricks';
import { DEFAULTS, type Tuning } from './sim/tuning';

/** Everything kept between plays. Bump VERSION and add a step in `load` when the shape changes. */
const KEY = 'flip-save';
const VERSION = 19;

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
  asks: Partial<Record<Place, Ask>>; // the combo to land next in each place
  lines: number; // combos landed so far
  showLine: boolean; // combos on the screen at all
  lineAway: boolean; // and the card put away for now, with a button to bring it back
  gifts: string[]; // what they unlocked
  toward: Record<Place, number>; // points paid into the next one at each place
  want: Record<Place, string>; // the one picked to be next, if any
  unseen: string[]; // unlocked and not looked at yet
  fit: Fit;
  closet: Fit[]; // looks the player kept
  bed: string;
  track: string;
  wall: string;
  trail: string;
  scene: string;
  looks: string[]; // earned and announced
  sound: boolean;
  music: boolean;
  vibration: boolean;
  glow: boolean;
  guides: boolean; // say what each swipe was, until it is known
  used: Record<string, number>; // times each move was named on screen
  calm: boolean;
  weather: boolean; // rain, snow, wind, and light that changes
  replays: boolean; // offer to watch things again
  replaySpeed: number;
  replayLoop: boolean;
  smooth: boolean; // as many frames as the screen can show
  cliff: boolean; // the trampoline stands on the cliff
  cliffSeen: boolean; // has been there
  floor: boolean; // tumbling along the spring floor instead
  floorSeen: boolean;
  atWall: boolean; // the trampoline with a wall at the end
  wallSeen: boolean;
  wallLessons: number;
  floorLessons: number;
  pass: string[]; // the moves of the best pass
  passBest: number; // and its points
  spot: boolean; // tricking on flat ground instead
  spotSeen: boolean;
  spotLessons: number;
  spotRun: string[]; // the tricks of the best combo there
  spotBest: number; // and its points
  dives: Record<string, number>; // best score for each
  autoCheck: boolean;
  lastCheck: number;
  lastVersion: string;
  tuning: Partial<Tuning>; // only what differs from the defaults
}

export const fresh = (): Save => ({
  version: VERSION, best: 0, streak: 0, perfects: 0, combo: [], tricks: {}, lessons: 0, twoHands: false, toldPractice: false,
  asks: {}, lines: 0, showLine: true, lineAway: false, gifts: [], toward: { bed: 0, wall: 0, floor: 0, spot: 0, cliff: 0 }, want: { bed: '', wall: '', floor: '', spot: '', cliff: '' }, unseen: [], fit: freshFit(), closet: [], bed: 'coral', track: 'match', wall: 'match', trail: 'ribbon', scene: 'lake', looks: [],
  sound: true, music: true, vibration: true, glow: true, guides: true, used: {}, replays: true, replaySpeed: 0.5, replayLoop: true, smooth: false, cliff: false, cliffSeen: false, floor: false, floorSeen: false, floorLessons: 0, atWall: false, wallSeen: false, wallLessons: 0, pass: [], passBest: 0, spot: false, spotSeen: false, spotLessons: 0, spotRun: [], spotBest: 0, dives: {},
  weather: true,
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
  if (old.version < 15) { // every place has its own now
    const { toward, want } = old as unknown as { toward?: number; want?: string }, f = fresh();
    old.toward = typeof toward === 'object' ? toward : { ...f.toward, bed: toward ?? 0 };
    old.want = typeof want === 'object' ? want : f.want;
    const g = typeof want === 'string' && GIFTS.find((q) => q.key === want);
    if (g) goFor(old, g, 'bed');
  }
  old.toward = { ...fresh().toward, ...old.toward }; // there are more places now than there were
  old.want = { ...fresh().want, ...old.want };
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
  if (old.version < 12) { // one line a day became combos that never run out
    const { lines = 0, looks = [] } = old;
    old.gifts = [...(lines >= 3 || looks.includes('ears') ? ['hat:ears'] : []), ...(lines >= 7 || looks.includes('cream') ? ['bed:cream'] : [])];
    old.fit = { ...freshFit(), ...old.fit };
    old.closet = (old.closet ?? []).map((f) => ({ ...freshFit(), ...f }));
    old.unseen = [...old.gifts.filter((g) => !looks.includes(g.split(':')[1])), ...earn(old, lines, 'bed', 99).map((g) => g.key)]; // what they landed counts
    delete (old as unknown as { day?: unknown }).day;
  }
  if (old.version < 13) { // that one went
    const hair = (f: Fit): Fit => ((f.hair as string) === 'crop' ? { ...f, hair: 'curltop' } : f);
    old.fit = hair(old.fit);
    old.closet = old.closet.map(hair);
  }
  if (old.version === 12 || old.version === 13) { // tricks could pay over and over, and that count makes the combos harder
    old.lines = Math.min(old.lines, Object.values(old.asks).reduce((a, q) => a + q.n, 0));
  }
  if (old.version < 18) { // by the wall the back is home now, and the swipes mean other things
    old.wallLessons = 0;
    if (old.asks) delete old.asks.wall;
    for (const [t, n] of Object.entries(old.tricks)) if (/^Wall .* to back$/.test(t)) {
      const now = t.replace(/ to back$/, '');
      old.tricks[now] = (old.tricks[now] ?? 0) + n;
      delete old.tricks[t];
    }
  }
  if (old.version < 19 && !old.showLine) [old.showLine, old.lineAway] = [true, true]; // putting the card away twice used to turn it off for good
  for (const p of PLACES) { // some of it only comes from the tricking spot now
    const g = old.want[p] && GIFTS.find((q) => q.key === old.want[p]);
    if (g && g.place && g.place !== p) { old.want[p] = ''; old.want[g.place] ||= g.key; }
  }
  if (old.version < 19 && old.asks) { // these get harder as they are landed now, so the next one is picked again
    for (const p of ['floor', 'wall', 'cliff'] as const) if (old.asks[p]) old.asks[p] = makeAsk(p, old.asks[p]!.n, old);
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
