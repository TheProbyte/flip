import { DEFAULTS, type Tuning } from './sim/tuning';

/** Everything kept between plays. Bump VERSION and add a step in `load` when the shape changes. */
const KEY = 'flip-save';
const VERSION = 1;

export interface Save {
  version: number;
  best: number;
  streak: number;
  tricks: Record<string, { name: string; count: number }>;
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
  version: VERSION, best: 0, streak: 0, tricks: {}, lessons: 0,
  sound: true, vibration: true, glow: true,
  calm: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  autoCheck: true, lastCheck: 0, lastVersion: '', tuning: {},
});

export function load(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') return { ...fresh(), ...raw, version: VERSION };
  } catch { /* unreadable save: start fresh */ }
  return fresh();
}

export function store(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch { /* storage full or blocked: keep playing */ }
}

export const tuningOf = (save: Save): Tuning => ({ ...DEFAULTS, ...save.tuning });
