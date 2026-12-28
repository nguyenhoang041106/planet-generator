// The height of the ground at any point of the planet. Nothing here uses sin, cos,
// pow or exp, whose last digits differ between browsers, so a seed gives the same
// planet everywhere.
//
// A point is a direction from the centre, one long. A height is in planet radii,
// measured from the sea.

import { Noise } from '../core/noise.js';
import { hashText } from '../core/random.js';
import { clamp, mix, smoothstep } from '../core/math.js';
import { RADIUS_KM } from './settings.js';

/** Finest detail in the ground: waves this many times round one radius. */
export const FINEST = 60000;

// Between one layer of noise and the next the point is turned, so that the grid
// under the noise never lines up with itself.
const turn = (x, y, z, out) => {
  out[0] = 0.36 * x + 0.48 * y - 0.8 * z;
  out[1] = -0.8 * x + 0.6 * y;
  out[2] = 0.48 * x + 0.64 * y + 0.6 * z;
};

/** Directions spread evenly over the ball, made without sin or cos. */
export function spread(count) {
  // One step turns by the golden angle: these are its cosine and sine.
  const C = -0.7373688780783197, S = 0.6754902942615238;
  const points = new Float64Array(count * 3);
  let c = 1, s = 0;
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * i + 1) / count, r = Math.sqrt(1 - y * y);
    points[i * 3] = c * r; points[i * 3 + 1] = y; points[i * 3 + 2] = s * r;
    [c, s] = [c * C - s * S, c * S + s * C];
    if ((i & 255) === 255) { const l = 1 / Math.sqrt(c * c + s * s); c *= l; s *= l; }
  }
  return points;
}

const SAMPLES = 6000;

export class Terrain {
  /** `known` holds what another copy of the same terrain has measured already: { sea, lowest, highest }. */
  constructor(settings, known) {
    const seed = hashText(`${settings.seed}/ground`);
    this.noise = new Noise(seed);
    this.shape = new Noise(seed ^ 0x5bd1e995);
    this.pits = new Noise(seed ^ 0x2545f491).perm;
    this.at = new Float64Array(3);

    const part = (id) => settings[id] / 100;
    this.scale = settings.height / RADIUS_KM;
    this.base = mix(3.4, 0.8, part('size'));
    this.warp = part('warp') * 0.55;
    this.ridge = part('ridge');
    this.rough = part('rough');
    this.terrace = part('terrace');
    this.crater = part('crater');
    this.sea = 0;
    /** Whether there is any sea at all. */
    this.hasSea = settings.sea > 0;
    if (known) { Object.assign(this, known); return; }

    // The sea is put where it covers the share of the ball that was asked for.
    const points = spread(SAMPLES), heights = new Float64Array(SAMPLES);
    for (let i = 0; i < SAMPLES; i++) heights[i] = this.relief(points[i * 3], points[i * 3 + 1], points[i * 3 + 2], 900);
    heights.sort();
    const place = settings.sea / 100 * SAMPLES;
    if (settings.sea <= 0) this.sea = heights[Math.floor(SAMPLES * 0.3)]; // Dry: heights count from the lowlands.
    else if (settings.sea >= 100) this.sea = heights[SAMPLES - 1] + 0.12;
    else this.sea = heights[clamp(Math.floor(place), 0, SAMPLES - 1)];
    // Room for peaks and trenches that no sample happened to hit.
    const room = 0.25 + this.crater * 0.2;
    this.lowest = this.finish(heights[0] - room);
    this.highest = this.finish(heights[SAMPLES - 1] + room);
  }

  get known() { return { sea: this.sea, lowest: this.lowest, highest: this.highest }; }

  /** The height at a direction. `finest` leaves out detail smaller than one wave in that many. */
  height(x, y, z, finest = FINEST) {
    return this.finish(this.relief(x, y, z, finest));
  }

  /** From the raw relief to a height above the sea. */
  finish(relief) {
    let h = relief - this.sea;
    if (this.terrace > 0 && h > 0) {
      // Flat steps with steep edges.
      const steps = 9, u = h * steps, whole = Math.floor(u), part = u - whole;
      const cliff = smoothstep(0.55, 0.95, part);
      h = mix(h, (whole + cliff) / steps, this.terrace);
    }
    // The sea floor starts as a shallow shelf and then drops away.
    if (h < 0 && this.hasSea) h *= h > -0.12 ? 0.35 + h * -5.4 : 1;
    return h * this.scale;
  }

  /** The raw relief, about -1 to 1.5: land masses, then mountain ranges, hills and craters. */
  relief(x, y, z, finest) {
    const noise = this.noise, shape = this.shape, p = this.at, f = this.base;

    // Bend the map a little, so that coasts are not round blobs.
    let a = x, b = y, c = z;
    if (this.warp > 0) {
      const g = f * 1.3, w = this.warp / f;
      a += w * (shape.at(x * g + 11.3, y * g, z * g) + 0.4 * shape.at(x * g * 2.7, y * g * 2.7 + 5.1, z * g * 2.7));
      b += w * (shape.at(x * g, y * g + 27.1, z * g) + 0.4 * shape.at(x * g * 2.7 + 8.7, y * g * 2.7, z * g * 2.7));
      c += w * (shape.at(x * g, y * g, z * g + 41.9) + 0.4 * shape.at(x * g * 2.7, y * g * 2.7, z * g * 2.7 + 3.3));
    }

    // Ranges and hills follow the bend only a little, or they would look stirred.
    const ex = x + (a - x) * 0.3, ey = y + (b - y) * 0.3, ez = z + (c - z) * 0.3;

    // Land masses.
    let land = 0, amp = 1, q = f;
    p[0] = a * f; p[1] = b * f; p[2] = c * f;
    for (let i = 0; i < 6 && q < finest; i++) {
      if (i === 2) { p[0] = ey * q; p[1] = ez * q; p[2] = ex * q; }
      land += amp * noise.at(p[0] + i * 17.7, p[1], p[2]);
      turn(p[0] * 2.03, p[1] * 2.03, p[2] * 2.03, p);
      amp *= 0.5; q *= 2.03;
    }
    land *= 0.62;

    // Where there are ranges: some regions have them, and land has more than sea floor.
    const region = shape.at(a * f * 1.9 + 71, b * f * 1.9, c * f * 1.9);
    const mask = smoothstep(-0.25, 0.55, region + land * 0.9);

    // Ranges: noise folded at zero makes sharp crests. Each layer is strong only
    // where the one before was high, so valleys stay smooth.
    let range = 0;
    if (this.ridge > 0 && mask > 0) {
      let weight = 1; amp = 0.55; q = f * 2.6;
      p[0] = ex * q; p[1] = ey * q; p[2] = ez * q;
      for (let i = 0; q < finest; i++) {
        let n = 1 - Math.abs(noise.at(p[0], p[1] + i * 9.1, p[2]));
        n *= n;
        range += n * amp * weight * fade(q, finest);
        weight = clamp(n * 1.5, 0, 1);
        turn(p[0] * 2.07, p[1] * 2.07, p[2] * 2.07, p);
        amp *= 0.5; q *= 2.07;
        if (i > 12) break;
      }
      range = (range - 0.28) * mask;
    }

    // Hills: plain layered noise, but each layer is weaker where the ground is
    // already steep. Flat valleys and rough slopes come out of this.
    let hills = 0;
    if (this.rough > 0) {
      let sx = 0, sy = 0, sz = 0; amp = 0.5; q = f * 4.3;
      p[0] = x * q; p[1] = y * q; p[2] = z * q;
      for (let i = 0; q < finest; i++) {
        const n = noise.at(p[0] + 3.7, p[1], p[2] + i * 5.3);
        sx += noise.dx * amp; sy += noise.dy * amp; sz += noise.dz * amp;
        hills += amp * n / (1 + 0.35 * (sx * sx + sy * sy + sz * sz)) * fade(q, finest);
        turn(p[0] * 1.97, p[1] * 1.97, p[2] * 1.97, p);
        [sx, sy, sz] = [0.36 * sx + 0.48 * sy - 0.8 * sz, -0.8 * sx + 0.6 * sy, 0.48 * sx + 0.64 * sy + 0.6 * sz];
        amp *= 0.5; q *= 1.97;
        if (i > 13) break;
      }
    }

    let h = land + this.ridge * range * 1.35 + this.rough * hills * (0.22 + 0.4 * mask);
    if (this.crater > 0) h += this.craters(x, y, z, finest);
    return h;
  }

  /** Round pits with a raised rim, in nine sizes, large to small. */
  craters(x, y, z, finest) {
    const pits = this.pits;
    let sum = 0, q = 2.3;
    for (let layer = 0; layer < 9 && q * 3 < finest; layer++) {
      const px = x * q + layer * 7.3, py = y * q, pz = z * q;
      const i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz);
      for (let c = 0; c < 27; c++) {
        const ci = i + (c % 3) - 1, cj = j + (Math.floor(c / 3) % 3) - 1, ck = k + Math.floor(c / 9) - 1;
        const h1 = pits[(ci & 255) + pits[(cj & 255) + pits[ck & 255]]];
        if (h1 > 40 + this.crater * 150) continue;
        const h2 = pits[h1 + 1 + layer], h3 = pits[h2 + 37], h4 = pits[h3 + 91], h5 = pits[h4 + 13];
        const dx = px - ci - 0.2 - h2 / 425, dy = py - cj - 0.2 - h3 / 425, dz = pz - ck - 0.2 - h4 / 425;
        const radius = 0.22 + h5 / 255 * 0.33;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / radius;
        if (d >= 1.7) continue;
        // A bowl with a flat floor inside the rim, and a slope that dies out outside it.
        const bowl = Math.max(d * d * 1.25 - 1, -0.72);
        const out = (1.7 - d) / 0.7;
        const profile = d < 1 ? bowl : 0.25 * out * out * out;
        sum += profile * radius * Math.min(0.8, 10 / q) * fade(q * 3, finest);
      }
      q *= 2.2;
    }
    return sum * (0.35 + 0.65 * this.crater);
  }
}

/** Lets the last layer of detail come in softly. */
const fade = (q, finest) => Math.min(1, 2 - 2 * q / finest);
