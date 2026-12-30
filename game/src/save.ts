import { DEFAULTS, type Tuning } from './sim/tuning';

/** Everything kept between plays. Bump VERSION and add a step in `load` when the shape changes. */
const KEY = 'flip-save';
const VERSION = 2;

export interface Save {
  version: number;
  best: number;
  streak: number;
  perfects: number;
  tricks: Record<string, number>; // times landed, by name
  lessons: number;
  sound: boolean;
  vibration: boolean;
  glow: boolean;
  calm: boolean;
  autoCheck: boolean;
  lastCheck: number;
  lastVersion: string;
  tuning: Partial<Tuning>; // only what differs from the defaults
}

const fresh = (): Save => ({
  version: VERSION, best: 0, streak: 0, perfects: 0, tricks: {}, lessons: 0,
  sound: true, vibration: true, glow: true,
  calm: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  autoCheck: true, lastCheck: 0, lastVersion: '', tuning: {},
});

/** 0.1 called a few tricks something else. */
const RENAMED: Record<string, string> = {
  'Back flip': 'Back tuck', 'Front flip': 'Front tuck',
  'Back flip, half twist': 'Back half', 'Front flip, full twist': 'Front full',
};

export function upgrade(old: Save): Save {
  if (old.version < 2) {
    const tricks: Record<string, number> = {};
    for (const t of Object.values(old.tricks as unknown as Record<string, { name: string; count: number }>)) {
      const name = RENAMED[t.name] ?? t.name;
      tricks[name] = (tricks[name] ?? 0) + t.count;
    }
    old.tricks = tricks;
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
