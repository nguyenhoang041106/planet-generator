// One layer of clouds, read from the noise block. Coverage is a share of the sky:
// the limit between cloud and clear is looked up from measured noise.

import { makeNoiseBlock, noiseOrigin, NOISE_SIZE, NOISE_PERIOD } from './noise3d.js';
import { spread } from '../planet/terrain.js';
import { clamp, mix } from '../core/math.js';

/** Height of the layer in planet radii: about seven kilometres. */
export const CLOUD_HEIGHT = 0.0115;
/** Waves of noise per planet radius, from weather systems down to single clouds, and how much each counts. */
export const CLOUD_WAVES = [2.3, 5.9, 14, 39, 118, 460, 1900];
const WEIGHT = [0.3, 0.32, 0.27, 0.19, 0.12, 0.07, 0.05];
/** Clouds build up where it rains: round the equator and at 50 degrees. */
const beltOf = (y) => { const s = y * y; return 0.06 - 0.8 * s + 1.45 * s * s - 0.7 * s * s * s; };

/** Reads the block between its points, as the graphics card does. */
export function readBlock(block, x, y, z, size = NOISE_SIZE) {
  const out = [0, 0, 0, 0], u = [x, y, z].map((v) => { const t = v / NOISE_PERIOD * size - 0.5; return [Math.floor(t), t - Math.floor(t)]; });
  for (let c = 0; c < 8; c++) {
    let weight = 1, at = 0;
    for (let k = 0; k < 3; k++) {
      const up = (c >> k) & 1;
      weight *= up ? u[k][1] : 1 - u[k][1];
      at += (((u[k][0] + up) % size + size) % size) * size ** k;
    }
    for (let e = 0; e < 4; e++) out[e] += weight * block[at * 4 + e];
  }
  return out;
}

const NOWHERE = [0, 0, 0], STAGGER = 1.37;

/** The raw cloud number in a direction, at the height of the layer, as in the shader below. */
export function cloudNumber(block, p, shift = NOWHERE) {
  const read = (i, by) => readBlock(block, ...p.map((v, k) => v * (1 + CLOUD_HEIGHT) * CLOUD_WAVES[i] + (by ? by[k] * (1 + 0.5 * i) : 0) + shift[k] + STAGGER * i));
  const bend = read(0).slice(0, 3).map((v) => v * 0.55);
  let sum = beltOf(p[1]);
  for (let i = 0; i < CLOUD_WAVES.length; i++) sum += WEIGHT[i] * read(i, i > 0 && bend)[3];
  return sum;
}

let levels = null;
/** The cloud number that is exceeded on the given share of the ball. */
export function cloudLimit(share) {
  if (!levels) {
    const block = makeNoiseBlock(), points = spread(2500);
    levels = Float64Array.from({ length: 2500 }, (_, i) => cloudNumber(block, points.subarray(i * 3, i * 3 + 3))).sort();
  }
  if (share <= 0) return 9;
  const at = clamp(1 - share, 0, 1) * (levels.length - 1), i = Math.floor(at);
  return mix(levels[i], levels[Math.min(i + 1, levels.length - 1)], at - i) - (share >= 1 ? 0.3 : 0);
}

/** The eye in the noise block for each size of wave. `shift` differs from planet to planet. The clouds drift and slowly change shape. */
export const cloudOrigins = (eye, time, shift = NOWHERE) => CLOUD_WAVES.flatMap((f, i) => {
  const drift = time * (0.0016 + 0.0011 * i);
  return noiseOrigin(eye, f).map((v, k) => (v + drift * [1, 0.35, 0.6][k] + shift[k] + STAGGER * i) % NOISE_PERIOD);
});

export const CLOUDS = `
const float CLOUD_HEIGHT = ${CLOUD_HEIGHT};
const float CLOUD_WAVES[7] = float[7](${CLOUD_WAVES.map((f) => f.toFixed(1)).join(', ')});
const float CLOUD_WEIGHT[7] = float[7](${WEIGHT.map((f) => f.toFixed(2)).join(', ')});
uniform vec3 uCloud[7];
uniform float uCloudLimit;
// Thickness of the clouds from 0 to 1. away is the place seen from the eye, and up its direction from the centre.
float cloudAt(vec3 away, vec3 up, int waves, float lod, out vec3 slope) {
  slope = vec3(0.0);
  if (uCloudLimit > 5.0) return 0.0;
  vec4 first = noiseAt(uCloud[0] + away * CLOUD_WAVES[0]);
  vec3 bend = first.xyz * 0.55;
  float s = up.y * up.y;
  float sum = 0.06 - 0.8 * s + 1.45 * s * s - 0.7 * s * s * s + CLOUD_WEIGHT[0] * first.w;
  for (int i = 1; i < waves; i++) {
    vec3 q = uCloud[i] + away * CLOUD_WAVES[i] + bend * (1.0 + 0.5 * float(i));
    vec4 n = lod < 0.0 ? noiseAt(q) : noiseAt(q, lod);
    sum += CLOUD_WEIGHT[i] * n.w;
    slope += (0.1 + CLOUD_WEIGHT[i]) * n.xyz;
  }
  float t = clamp((sum - uCloudLimit + 0.05) / 0.8, 0.0, 1.0);
  return t * (2.0 - t);
}
float cloudAt(vec3 away, vec3 up, int waves, float lod) { vec3 slope; return cloudAt(away, up, waves, lod, slope); }
// How much sunlight the clouds let through to a place below them.
float underClouds(vec3 away, vec3 p) {
  float r = length(p), c = dot(p, uSun) / r;
  if (uCloudLimit > 5.0 || r > 1.0 + CLOUD_HEIGHT || c < -0.05) return 1.0;
  float b = r * c, far = -b + sqrt(max(b * b - r * r + (1.0 + CLOUD_HEIGHT) * (1.0 + CLOUD_HEIGHT), 0.0));
  vec3 on = uSun * min(far, 0.12);
  return 1.0 - 0.8 * smoothstep(0.0, 0.7, cloudAt(away + on, normalize(p + on), 5, -1.0));
}
`;
