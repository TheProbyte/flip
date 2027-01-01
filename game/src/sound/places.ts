import type { SoundName } from './list';

/** What there is to hear in a place. */
export interface Air {
  /** What goes on there all the time, and what takes over from it higher up, as it gets later. */
  low: SoundName;
  high?: SoundName;
  /** Something that calls now and then, and about how many s apart. `late` ones are only out high up. */
  call?: SoundName;
  late?: SoundName;
  every: number;
  /** 0..1 how much of the water below the cliff is heard, and how fast it goes by: thick things are slower. */
  sea: number;
  thick?: number;
  /** What a good landing stirs up. */
  stir: SoundName;
  /** Hz: only what is lower gets through, as under water. */
  lid: number;
  /** 0..1 how much there is to hear of moving through the air. */
  rush: number;
}

const LEAFY = { sea: 1, stir: 'leaves', lid: 20000, rush: 1, every: 8 } as const, BARE = { ...LEAFY, stir: 'dust' } as const;
/** Each scene has its own, so nothing is heard that could not be there. */
export const AIRS: Record<string, Air> = {
  lake: { ...LEAFY, low: 'meadow', high: 'dusk', call: 'bird', late: 'loon' },
  blossom: { ...LEAFY, low: 'blossomAir', call: 'blossomBird' },
  beach: { ...BARE, low: 'sea', call: 'gull', every: 11 },
  snow: { ...BARE, low: 'snowAir', call: 'snowBird', every: 16 },
  city: { ...LEAFY, low: 'cityAir', every: 0 },
  canyon: { ...BARE, low: 'canyonAir', call: 'raven', every: 15 },
  sweets: { ...BARE, low: 'sweetsAir', call: 'plop', every: 5, stir: 'fizz', thick: 0.62 },
  autumn: { ...LEAFY, low: 'autumnAir', call: 'autumnBird', every: 14 },
  moon: { ...BARE, low: 'moonAir', every: 0, sea: 0.35, thick: 0.7, lid: 6500, rush: 0.35 },
  jungle: { ...LEAFY, low: 'jungleAir', every: 0 },
  wave: { ...BARE, low: 'waveAir', every: 0, sea: 0.6 },
  reef: { ...BARE, low: 'reefAir', call: 'whale', every: 17, sea: 0.25, thick: 0.6, stir: 'fizz', lid: 4200, rush: 0.5 },
  lavender: { ...LEAFY, low: 'lavenderAir', call: 'lavenderBird', every: 10 },
  volcano: { ...BARE, low: 'volcanoAir', every: 0, sea: 0.4, thick: 0.5 },
};
