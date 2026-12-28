// The look of a planet, worked out once for each change of its settings.

import { airOf } from './air.js';
import { createRandom, hashText } from '../core/random.js';

const WATER = { take: [5200, 1500, 900], deep: [0.0035, 0.018, 0.05] };

export function lookOf(settings) {
  const random = createRandom(hashText(`${settings.seed}/look`));
  const strange = random();
  return { air: airOf(settings, strange), water: WATER, hasSea: settings.sea > 0, exposure: 1 };
}
