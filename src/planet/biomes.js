// Which landscape belongs to which warmth and rain. The names and the colours come
// from the same table, so the page never names a forest where the picture shows sand.

import { clamp } from '../core/math.js';
import { RADIUS_KM } from './settings.js';

const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** "#rrggbb" to red, green and blue as amounts of light. */
export const colour = (hex) => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));

// Rows from cold to hot: up to this warmth, then the landscapes from dry to wet,
// each up to the given rain. The third number is how much grows there.
const EARTH = [
  [0.17, [[1, 'Ice sheet', '#eef3f7', 0]]],
  [0.29, [[0.3, 'Cold desert', '#8f8778', 0.05], [1, 'Tundra', '#7d7a5c', 0.3]]],
  [0.44, [[0.26, 'Cold steppe', '#978a66', 0.25], [1, 'Conifer forest', '#2f4a33', 0.95]]],
  [0.68, [[0.2, 'Dry steppe', '#b09a6c', 0.2], [0.45, 'Grassland', '#74863f', 0.55], [0.75, 'Forest', '#35582b', 0.9], [1, 'Rainforest', '#234a28', 1]]],
  [1.01, [[0.27, 'Desert', '#d3ae76', 0.03], [0.46, 'Savanna', '#a3933f', 0.45], [0.68, 'Dry forest', '#51702c', 0.8], [1, 'Jungle', '#1f4d1d', 1]]],
];
const DESERT = [
  [0.17, [[1, 'Frost field', '#e3dcd4', 0]]],
  [0.45, [[0.3, 'Gravel plain', '#8a5f45', 0], [1, 'Cold scrub', '#7c7049', 0.3]]],
  [0.72, [[0.12, 'Red sand', '#b0633a', 0], [0.42, 'Stone desert', '#a8714a', 0], [0.72, 'Thorn scrub', '#8f7a4a', 0.35], [1, 'Oasis belt', '#5f7a35', 0.8]]],
  [1.01, [[0.14, 'Dune sea', '#d08a4c', 0], [0.44, 'Clay desert', '#b5683c', 0], [0.72, 'Dry bush', '#98803f', 0.4], [1, 'Oasis belt', '#4e7a2e', 0.85]]],
];
const ICE = [
  [0.12, [[0.4, 'Blue ice', '#bcd8ea', 0], [1, 'Ice sheet', '#eef4f8', 0]]],
  [0.42, [[0.35, 'Wind-packed snow', '#d9e2e8', 0], [1, 'Snow field', '#f0f4f7', 0]]],
  [0.62, [[0.4, 'Bare rock', '#6f7073', 0], [1, 'Frozen moss', '#7f8a7c', 0.25]]],
  [1.01, [[0.4, 'Gravel plain', '#85807a', 0], [1, 'Tundra', '#6d7455', 0.4]]],
];
const LAVA = [
  [0.4, [[0.3, 'Ash plain', '#4a4543', 0], [1, 'Pumice field', '#6a625c', 0]]],
  [0.75, [[0.22, 'Black basalt', '#231f1f', 0], [0.6, 'Cinder field', '#3b2a26', 0], [1, 'Sulphur flats', '#9a8a3c', 0]]],
  [1.01, [[0.3, 'Scorched rock', '#2c1a17', 0], [0.7, 'Red cinder', '#5a2a1e', 0], [1, 'Sulphur flats', '#ab923a', 0]]],
];
const BARREN = [
  [0.45, [[0.5, 'Grey dust', '#8b8782', 0], [1, 'Pale dust', '#a5a19b', 0]]],
  [1.01, [[0.3, 'Dark plain', '#635f5c', 0], [0.6, 'Grey dust', '#898580', 0], [1, 'Pale dust', '#a9a49d', 0]]],
];
// The strange planets keep Earth's pattern, with plants of another colour.
const strange = (name, cold, dry, grass, wood, thick, sand) => [
  [0.17, [[1, 'Ice sheet', '#eef0f7', 0]]],
  [0.36, [[0.3, 'Cold desert', cold, 0.05], [1, `${name} lichen`, dry, 0.35]]],
  [0.68, [[0.22, 'Crystal flats', sand, 0], [0.5, `${name} meadow`, grass, 0.6], [1, `${name} forest`, wood, 0.95]]],
  [1.01, [[0.25, 'Strange desert', sand, 0], [0.5, `${name} meadow`, grass, 0.55], [1, `${name} jungle`, thick, 1]]],
];
const STRANGE = [
  strange('Violet', '#8a7f8c', '#8d6f96', '#8b55a0', '#5b2f78', '#43215e', '#c9a9b8'),
  strange('Scarlet', '#8f8478', '#a0704f', '#b3512f', '#7d2420', '#601a1c', '#d9c08a'),
  strange('Turquoise', '#7f8a8a', '#5f8f86', '#3f9a8c', '#1f6a68', '#124f55', '#d6cda8'),
  strange('Golden', '#8a8272', '#a08a4a', '#c79a2e', '#96691a', '#7a4d12', '#cbb9a6'),
];

/** The table of a kind. `look` is the number from 0 to 1 that the seed draws for its looks. */
export function biomesOf(kind, look = 0) {
  if (kind === 'alien') return STRANGE[clamp(Math.floor(look * 4), 0, 3)];
  return { desert: DESERT, ice: ICE, lava: LAVA, barren: BARREN }[kind] ?? EARTH;
}

/** The landscape for a warmth and a rain: { name, hex, green }. */
export function biomeAt(table, warmth, rain) {
  const [, row] = table.find(([to]) => warmth < to) ?? table.at(-1);
  const [, name, hex, green] = row.find(([to]) => rain < to) ?? row.at(-1);
  return { name, hex, green };
}

/**
 * What one sees at a place: the sea, ice on it, the shore, bare heights or the
 * landscape from the table. The limits are those of shaders.js, without its noise.
 */
export function placeName(look, height, warmth, rain) {
  const km = height * RADIUS_KM;
  if (look.hasSea && km <= 0) return look.lava ? 'Sea of lava' : warmth < 0.185 ? 'Sea ice' : km > -0.4 ? 'Shallow sea' : 'Open sea';
  if (look.hasSea && km < 0.03 && warmth > 0.19) return 'Shore';
  if (!look.lava && km > 5.1 && warmth > 0.19) return 'Bare heights';
  return biomeAt(look.biomes, warmth, rain).name;
}

export const TABLE_SIZE = 64;
/**
 * The table as a picture for the graphics card: warmth to the right, rain upwards,
 * with soft borders. Red, green and blue are square roots of the light, so that
 * 256 steps are enough for dark colours; alpha is how much grows.
 */
export function paintTable(table, size = TABLE_SIZE) {
  const raw = new Float32Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const { hex, green } = biomeAt(table, (i + 0.5) / size, (j + 0.5) / size);
    raw.set([...colour(hex), green], (j * size + i) * 4);
  }
  const reach = 3, weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / 3.2));
  const total = weights.reduce((a, b) => a + b);
  const blur = (from, axis) => {
    const out = new Float32Array(from.length);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) for (let w = -reach; w <= reach; w++) {
      const at = axis === 'i' ? j * size + clamp(i + w, 0, size - 1) : clamp(j + w, 0, size - 1) * size + i;
      for (let e = 0; e < 4; e++) out[(j * size + i) * 4 + e] += from[at * 4 + e] * weights[w + reach] / total;
    }
    return out;
  };
  const soft = blur(blur(raw, 'i'), 'j');
  return Uint8Array.from(soft, (v, i) => Math.round(255 * (i % 4 === 3 ? v : Math.sqrt(v))));
}
