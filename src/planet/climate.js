// Warmth and rain. Warmth falls towards the poles and with height; rain comes in
// belts, as on Earth: wet round the equator, dry near 30 degrees, wet again
// further out, dry at the poles. Noise breaks the belts up.
//
// The temperature and rainfall sliders are not in here: they are added when the
// ground is coloured, so moving them needs no new ground.

import { Noise } from '../core/noise.js';
import { hashText } from '../core/random.js';
import { clamp, mix, smoothstep } from '../core/math.js';
import { RADIUS_KM } from './settings.js';

/** Warmth from 0 to 1 at sea level, by the sine of the latitude. Also written in shaders.js for the sea. */
export const seaWarmth = (y) => 0.98 - 1.02 * y * y;
/** Warmth lost with each kilometre of height. */
export const COOLING = 0.075;

const BELTS = [[0, 0.3], [0.2, 0.18], [0.5, -0.2], [0.8, 0.1], [1, -0.08]];
function belt(y) {
  const s = Math.abs(y);
  for (let i = 1; i < BELTS.length; i++) {
    const [a, from] = BELTS[i - 1], [b, to] = BELTS[i];
    if (s <= b) return mix(from, to, smoothstep(a, b, s));
  }
  return BELTS.at(-1)[1];
}

export function createClimate(settings) {
  const noise = new Noise(hashText(`${settings.seed}/climate`));
  return (x, y, z, height) => {
    const km = Math.max(0, height * RADIUS_KM);
    const a = noise.at(x * 1.7, y * 1.7, z * 1.7), b = noise.at(x * 4.1 + 9, y * 4.1, z * 4.1), c = noise.at(x * 9.7, y * 9.7 + 4, z * 9.7);
    const warmth = seaWarmth(y) - km * COOLING + 0.05 * a + 0.03 * c;
    // Coasts get more rain than the inland, and high ground less.
    const rain = 0.5 + belt(y) + 0.24 * a + 0.2 * b + 0.09 * c + 0.1 * (1 - smoothstep(0, 1.2, km)) - 0.02 * km;
    return [clamp(warmth, 0, 1), clamp(rain, 0, 1)];
  };
}

/** The share of warmth and rain that is really there, with the sliders. */
export const withSliders = ([warmth, rain], settings) => [clamp(warmth + settings.temp / 100, 0, 1), clamp(rain + settings.wet / 100, 0, 1)];
/** Warmth as a temperature. */
export const celsius = (warmth) => -32 + 66 * warmth;
