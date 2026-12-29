// What makes a planet: a seed, a kind, and a handful of sliders. The seed alone
// settles every slider. A share code is the seed, followed by the sliders that
// were moved by hand.

import { hashText, createRandom } from '../core/random.js';
import { clamp } from '../core/math.js';

/** The radius of every planet. The program itself counts in planet radii. */
export const RADIUS_KM = 600;

// key: the letters in a share code. rebuild: true if the ground must be made again.
export const SLIDERS = [
  { id: 'sea', key: 'sea', group: 'Land', label: 'Sea level', min: 0, max: 100, step: 1, unit: '% covered', rebuild: true },
  { id: 'height', key: 'mtn', group: 'Land', label: 'Mountain height', min: 1, max: 20, step: 0.5, unit: ' km', rebuild: true },
  { id: 'size', key: 'size', group: 'Land', label: 'Noise scale', min: 0, max: 100, step: 1, unit: '', hint: 'Small islands on the left, wide continents on the right', rebuild: true },
  { id: 'rough', key: 'rgh', group: 'Land', label: 'Roughness', min: 0, max: 100, step: 1, unit: '', rebuild: true },
  { id: 'ridge', key: 'rdg', group: 'Land', label: 'Mountain ranges', min: 0, max: 100, step: 1, unit: '', rebuild: true },
  { id: 'warp', key: 'wrp', group: 'Land', label: 'Twisted coasts', min: 0, max: 100, step: 1, unit: '', rebuild: true },
  { id: 'terrace', key: 'ter', group: 'Land', label: 'Stepped cliffs', min: 0, max: 100, step: 1, unit: '', rebuild: true },
  { id: 'crater', key: 'crt', group: 'Land', label: 'Craters', min: 0, max: 100, step: 1, unit: '', rebuild: true },
  { id: 'temp', key: 'tmp', group: 'Climate', label: 'Temperature', min: -50, max: 50, step: 1, unit: '' },
  { id: 'wet', key: 'wet', group: 'Climate', label: 'Rainfall', min: -50, max: 50, step: 1, unit: '' },
  { id: 'lights', key: 'lit', group: 'Climate', label: 'City lights', min: 0, max: 100, step: 1, unit: '' },
  { id: 'air', key: 'air', group: 'Sky', label: 'Atmosphere', min: 0, max: 200, step: 5, unit: '%' },
  { id: 'cloud', key: 'cld', group: 'Sky', label: 'Clouds', min: 0, max: 100, step: 1, unit: '%' },
  { id: 'ring', key: 'rng', group: 'Sky', label: 'Rings', min: 0, max: 100, step: 1, unit: '' },
  { id: 'tilt', key: 'axs', group: 'Sky', label: 'Axis tilt', min: 0, max: 90, step: 1, unit: '°' },
];
export const SLIDER = Object.fromEntries(SLIDERS.map((s) => [s.id, s]));

// Each kind gives the range that a seed picks its sliders from. share is how often
// the kind turns up, and every number missing here comes from BASE.
const BASE = {
  sea: [55, 74], height: [7, 11], size: [45, 80], rough: [40, 65], ridge: [45, 80], warp: [25, 65], terrace: [0, 0],
  crater: [0, 0], temp: [-6, 8], wet: [-8, 12], lights: [0, 0], air: [90, 115], cloud: [26, 46], ring: [0, 0], tilt: [8, 30],
};
export const KINDS = [
  { id: 'terra', name: 'Earth-like', share: 36, ranges: { lights: [0, 60] } },
  { id: 'ocean', name: 'Archipelago', share: 12, ranges: { sea: [86, 95], size: [15, 45], height: [5, 9], temp: [4, 18], wet: [5, 25], cloud: [28, 48] } },
  { id: 'desert', name: 'Desert', share: 14, ranges: { sea: [0, 6], height: [6, 12], terrace: [35, 85], temp: [10, 28], wet: [-40, -22], cloud: [4, 20], air: [60, 100], crater: [0, 25] } },
  { id: 'ice', name: 'Ice', share: 11, ranges: { sea: [30, 60], temp: [-46, -30], height: [6, 11], cloud: [20, 40], air: [60, 100] } },
  { id: 'lava', name: 'Lava', share: 9, ranges: { sea: [25, 45], height: [7, 13], ridge: [60, 95], temp: [28, 45], wet: [-45, -30], cloud: [10, 35], air: [70, 130], crater: [0, 30] } },
  { id: 'alien', name: 'Strange', share: 11, ranges: { sea: [35, 70], terrace: [0, 60], warp: [40, 95], height: [6, 13] } },
  { id: 'barren', name: 'Barren moon', share: 7, ranges: { sea: [0, 0], height: [5, 9], crater: [65, 100], ridge: [5, 30], warp: [5, 25], rough: [35, 60], temp: [-20, 0], wet: [-50, -50], cloud: [0, 0], air: [0, 0] } },
];
export const KIND = Object.assign(Object.create(null), Object.fromEntries(KINDS.map((k) => [k.id, k])));

const snap = (slider, value) => {
  const n = clamp(Math.round((value - slider.min) / slider.step) * slider.step + slider.min, slider.min, slider.max);
  return Math.round(n * 10) / 10;
};

/**
 * A seed as it is used: no line breaks, no "~", at most 40 characters. Two seeds that
 * look the same are the same: accents are joined to their letters, unseen signs go.
 */
export function cleanSeed(text) {
  const tidy = String(text ?? '').normalize('NFC').replace(/[\ud800-\udfff\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/gu, '').replace(/[\u0000-\u001f\u007f~]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(tidy).slice(0, 40).join('').trim();
}

/** Every setting that a seed stands for. With `kind`, the sliders suit that kind. */
export function settingsFromSeed(seed, kind) {
  const random = createRandom(hashText(`${seed}/settings`));
  let pick = random() * KINDS.reduce((sum, k) => sum + k.share, 0);
  const drawn = KINDS.find((k) => (pick -= k.share) < 0) ?? KINDS[0];
  const chosen = KIND[kind] ?? drawn;
  const settings = { seed, kind: chosen.id };
  for (const slider of SLIDERS) {
    const [lo, hi] = chosen.ranges[slider.id] ?? BASE[slider.id];
    settings[slider.id] = snap(slider, lo + (hi - lo) * random());
  }
  // One planet in five has rings.
  const ringed = random() < 0.2, density = random();
  if (ringed) settings.ring = snap(SLIDER.ring, 40 + 60 * density);
  return settings;
}

/** The share code: the seed, then what differs from the seed's own settings. */
export function encode(settings) {
  const own = settingsFromSeed(settings.seed);
  const parts = [settings.seed];
  let base = own;
  if (settings.kind !== own.kind) {
    parts.push(`kind:${settings.kind}`);
    base = settingsFromSeed(settings.seed, settings.kind);
  }
  for (const s of SLIDERS) if (settings[s.id] !== base[s.id]) parts.push(`${s.key}:${settings[s.id]}`);
  return parts.join('~');
}

/** Reads a share code. Gives null if there is no seed in it. Parts it does not know are left out. */
export function decode(code) {
  const [first, ...parts] = String(code ?? '').split('~');
  const seed = cleanSeed(first);
  if (!seed) return null;
  const given = new Map(parts.map((p) => p.split(':')).filter((p) => p.length === 2).map(([k, v]) => [k.trim().toLowerCase(), v.trim()]));
  const settings = settingsFromSeed(seed, given.get('kind')?.toLowerCase());
  for (const slider of SLIDERS) {
    const text = given.get(slider.key);
    if (text && Number.isFinite(Number(text))) settings[slider.id] = snap(slider, Number(text));
  }
  return settings;
}

const FIRST = 'amber ashen azure bitter bright broken calm cobalt copper crimson crystal distant drifting dusty early ember fallen far first frozen gilded golden hidden hollow iron ivory jade last little lonely lost lunar misty molten narrow north old opal pale quiet restless rising rusty scarlet second shallow silent silver sleeping slow solar south stray sunken tall thin twin velvet violet wandering warm white wild winter young'.split(' ');
const SECOND = 'anchor arrow atoll basin beacon bell bridge canyon cinder comet compass crane crown delta dune falcon fern field fjord garden gate harbor harp haven heron hill island kestrel lagoon lantern lark ledger lily lotus marble meadow mesa mirror moth orchard otter pearl petal pilot pine plover quarry raven reef ridge river sail sparrow spire star summit swift thistle tide tower valley willow wren'.split(' ');

/** A new seed that is easy to read out, such as "quiet-heron-512". */
export function randomSeed(random = Math.random) {
  const of = (list) => list[Math.floor(random() * list.length)];
  return `${of(FIRST)}-${of(SECOND)}-${100 + Math.floor(random() * 900)}`;
}
