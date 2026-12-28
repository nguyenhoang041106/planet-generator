// The look of a planet, worked out once for each change of its settings.

import { airOf } from './air.js';
import { biomesOf, colour } from '../planet/biomes.js';
import { createRandom, hashText } from '../core/random.js';

// take: how fast the sea swallows red, green and blue, per radius of depth.
// deep: the colour that comes back out of deep water.
const WATER = { take: [5200, 1500, 900], deep: [0.0035, 0.018, 0.05] };
const SEAS = {
  terra: WATER,
  ocean: { take: [4200, 900, 650], deep: [0.002, 0.03, 0.062] },
  desert: { take: [3000, 1500, 2100], deep: [0.012, 0.036, 0.034] },
  ice: { take: [4500, 1500, 1000], deep: [0.008, 0.026, 0.045] },
  lava: { take: [9000, 9000, 9000], deep: [0.02, 0.008, 0.005] },
  barren: WATER,
};
const STRANGE_SEAS = [
  { take: [2400, 4200, 1500], deep: [0.028, 0.008, 0.045] },
  { take: [5000, 1100, 2400], deep: [0.004, 0.04, 0.026] },
  { take: [1500, 2400, 4200], deep: [0.05, 0.022, 0.008] },
  { take: [4400, 1200, 900], deep: [0.004, 0.034, 0.056] },
];
// Bare rock, sand at the shore and on the sea floor, by kind.
const STONE = {
  terra: ['#6b625a', '#cbb58a'], ocean: ['#6d6459', '#ddcda4'], desert: ['#8a4f35', '#c98f5c'], ice: ['#5f666e', '#a7a9a4'],
  lava: ['#2a2322', '#1c1716'], alien: ['#6a5f68', '#cdb9a2'], barren: ['#6f6b67', '#8a8682'],
};

export function lookOf(settings) {
  const random = createRandom(hashText(`${settings.seed}/look`));
  const strange = random();
  const [rock, sand] = STONE[settings.kind];
  return {
    air: airOf(settings, strange),
    water: settings.kind === 'alien' ? STRANGE_SEAS[Math.floor(strange * 4)] : SEAS[settings.kind],
    lava: settings.kind === 'lava' ? 1 : 0,
    hasSea: settings.sea > 0,
    biomes: biomesOf(settings.kind, strange),
    rock: colour(rock), sand: colour(sand),
    shift: [settings.temp / 100, settings.wet / 100],
    lights: settings.lights / 100,
    exposure: 1,
  };
}
