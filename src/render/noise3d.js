// A block of noise that repeats on all sides, for the graphics card. Waves,
// clouds and the fine grain of the ground are all read from it.

import { createRandom } from '../core/random.js';

export const NOISE_SIZE = 64;
/** The block holds this many waves along a side, so it repeats after this distance. */
export const NOISE_PERIOD = 8;

/** Four numbers for each point: the slope in x, y and z, then the value, about -1 to 1. */
export function makeNoiseBlock(size = NOISE_SIZE, period = NOISE_PERIOD) {
  const random = createRandom(20260104);
  // A random direction for every corner of the lattice.
  const corner = new Float32Array(period ** 3 * 3);
  for (let i = 0; i < corner.length; i += 3) {
    let x, y, z, l;
    do { x = random() * 2 - 1; y = random() * 2 - 1; z = random() * 2 - 1; l = Math.hypot(x, y, z); } while (l > 1 || l < 0.1);
    corner[i] = x / l; corner[i + 1] = y / l; corner[i + 2] = z / l;
  }
  const values = new Float32Array(size ** 3);
  // Along one axis everything repeats, so the weights are worked out once.
  const cell = [], part = [], ease = [];
  for (let i = 0; i < size; i++) {
    const u = i / size * period, f = u - Math.floor(u);
    cell.push(Math.floor(u)); part.push(f); ease.push(f * f * f * (f * (f * 6 - 15) + 10));
  }
  const at = (i, j, k) => ((i % period) + (j % period) * period + (k % period) * period * period) * 3;
  const reach = (c, x, y, z) => corner[c] * x + corner[c + 1] * y + corner[c + 2] * z;
  for (let k = 0, n = 0; k < size; k++) {
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++, n++) {
        const a = cell[i], b = cell[j], c = cell[k], x = part[i], y = part[j], z = part[k];
        const u = ease[i], v = ease[j], w = ease[k];
        const x00 = (1 - u) * reach(at(a, b, c), x, y, z) + u * reach(at(a + 1, b, c), x - 1, y, z);
        const x10 = (1 - u) * reach(at(a, b + 1, c), x, y - 1, z) + u * reach(at(a + 1, b + 1, c), x - 1, y - 1, z);
        const x01 = (1 - u) * reach(at(a, b, c + 1), x, y, z - 1) + u * reach(at(a + 1, b, c + 1), x - 1, y, z - 1);
        const x11 = (1 - u) * reach(at(a, b + 1, c + 1), x, y - 1, z - 1) + u * reach(at(a + 1, b + 1, c + 1), x - 1, y - 1, z - 1);
        values[n] = 1.6 * ((1 - w) * ((1 - v) * x00 + v * x10) + w * ((1 - v) * x01 + v * x11));
      }
    }
  }
  const block = new Float32Array(size ** 3 * 4), half = size / period / 2;
  const wrap = (i, j, k) => values[((i + size) % size) + ((j + size) % size) * size + ((k + size) % size) * size * size];
  for (let k = 0, n = 0; k < size; k++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++, n += 4) {
    block[n] = (wrap(i + 1, j, k) - wrap(i - 1, j, k)) * half;
    block[n + 1] = (wrap(i, j + 1, k) - wrap(i, j - 1, k)) * half;
    block[n + 2] = (wrap(i, j, k + 1) - wrap(i, j, k - 1)) * half;
    block[n + 3] = values[n / 4];
  }
  return block;
}

/** The next smaller copy: every point is the average of eight. */
export function halve(block, size) {
  const half = size / 2, out = new Float32Array(half ** 3 * 4);
  for (let k = 0, n = 0; k < half; k++) for (let j = 0; j < half; j++) for (let i = 0; i < half; i++, n += 4) {
    for (let c = 0; c < 8; c++) {
      const from = (i * 2 + (c & 1) + (j * 2 + ((c >> 1) & 1)) * size + (k * 2 + (c >> 2)) * size * size) * 4;
      for (let e = 0; e < 4; e++) out[n + e] += block[from + e] / 8;
    }
  }
  return out;
}

/** Hands the block and its smaller copies to the graphics card. */
export function createNoiseTexture(gl) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_3D, texture);
  let block = makeNoiseBlock(), level = 0;
  for (let size = NOISE_SIZE; size >= 1; size /= 2, level++) {
    gl.texImage3D(gl.TEXTURE_3D, level, gl.RGBA16F, size, size, size, 0, gl.RGBA, gl.FLOAT, block);
    if (size > 1) block = halve(block, size);
  }
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, axis, gl.REPEAT);
  return { target: gl.TEXTURE_3D, texture };
}

/** Reads the block at a frequency. `middle` is the eye times the frequency, kept small by the program, so that nothing jitters close to the ground. */
export const NOISE = `
uniform highp sampler3D uNoise;
const float NOISE_TEXELS = ${(NOISE_SIZE / NOISE_PERIOD).toFixed(1)}; // Points of the block to one wave.
vec4 noiseAt(vec3 p) { return texture(uNoise, p / ${NOISE_PERIOD.toFixed(1)}); }
vec4 noiseAt(vec3 p, float lod) { return textureLod(uNoise, p / ${NOISE_PERIOD.toFixed(1)}, lod); }
`;

/** The eye times a frequency, less whole blocks. */
export const noiseOrigin = (eye, frequency) => eye.map((v) => { const p = v * frequency % NOISE_PERIOD; return p; });
