// Simplex noise in three dimensions, with its slope. The slope comes out of the
// same sum as the value, so it is exact and costs little. The terrain uses it to
// keep fine detail off steep ground, which looks like erosion.

import { createRandom } from './random.js';

const F = 1 / 3, G = 1 / 6;
const GRADIENTS = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1];

// Brings the largest value of the sum (0.0131 at the worst spot) to just under one.
const SCALE = 76;

export class Noise {
  constructor(seed) {
    const random = createRandom(seed);
    const order = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.perm = new Uint8Array(512);
    this.grad = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      this.perm[i] = order[i & 255];
      this.grad[i] = (order[i & 255] % 12) * 3;
    }
    /** The slope at the last point asked for. */
    this.dx = 0; this.dy = 0; this.dz = 0;
  }

  /** The value at a point, between -1 and 1. Leaves the slope in dx, dy and dz. */
  at(x, y, z) {
    const perm = this.perm, grad = this.grad;
    const s = (x + y + z) * F;
    const i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s);
    const t = (i + j + k) * G;
    const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;

    let i1 = 0, j1 = 0, k1 = 0, i2 = 1, j2 = 1, k2 = 1;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; k2 = 0; } else if (x0 >= z0) { i1 = 1; j2 = 0; } else { k1 = 1; j2 = 0; }
    } else if (y0 < z0) { k1 = 1; i2 = 0; } else if (x0 < z0) { j1 = 1; i2 = 0; } else { j1 = 1; k2 = 0; }

    const ii = i & 255, jj = j & 255, kk = k & 255;
    let value = 0, dx = 0, dy = 0, dz = 0;
    for (let corner = 0; corner < 4; corner++) {
      let a, b, c, g;
      if (corner === 0) { a = x0; b = y0; c = z0; g = grad[ii + perm[jj + perm[kk]]]; }
      else if (corner === 1) { a = x0 - i1 + G; b = y0 - j1 + G; c = z0 - k1 + G; g = grad[ii + i1 + perm[jj + j1 + perm[kk + k1]]]; }
      else if (corner === 2) { a = x0 - i2 + 2 * G; b = y0 - j2 + 2 * G; c = z0 - k2 + 2 * G; g = grad[ii + i2 + perm[jj + j2 + perm[kk + k2]]]; }
      else { a = x0 - 0.5; b = y0 - 0.5; c = z0 - 0.5; g = grad[ii + 1 + perm[jj + 1 + perm[kk + 1]]]; }
      const w = 0.5 - a * a - b * b - c * c;
      if (w > 0) {
        const gx = GRADIENTS[g], gy = GRADIENTS[g + 1], gz = GRADIENTS[g + 2];
        const along = gx * a + gy * b + gz * c;
        const w2 = w * w, w3 = w2 * w * along * -8, w4 = w2 * w2;
        value += w4 * along;
        dx += w3 * a + w4 * gx;
        dy += w3 * b + w4 * gy;
        dz += w3 * c + w4 * gz;
      }
    }
    this.dx = dx * SCALE; this.dy = dy * SCALE; this.dz = dz * SCALE;
    return value * SCALE;
  }
}
