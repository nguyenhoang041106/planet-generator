// The atmosphere: how much light it scatters and takes away. Two kinds of matter
// count, thin air (Rayleigh) and haze (Mie). Both thin out with height.

import { clamp } from '../core/math.js';

/** Height, in planet radii, over which air and haze become e times thinner. */
export const AIR_HEIGHT = 0.02, HAZE_HEIGHT = 0.005;
/** Above this distance from the centre there is no air worth counting. */
export const AIR_TOP = 1.14;
/** Haze throws light mostly forwards; 0 would be evenly, 1 straight on. */
export const HAZE_FORWARD = 0.76;
export const SUNLIGHT = 4.2;
/** Light that is scattered several times is not followed. This share of the sunlight stands in for it. */
export const MORE = 0.05;

// For each kind of planet: how thick the air is, looking straight up, for red,
// green and blue light, and the same for haze.
const EARTH = [0.046, 0.107, 0.26];
const KIND_AIR = {
  terra: { air: EARTH, haze: [0.018, 0.018, 0.018] },
  ocean: { air: EARTH, haze: [0.05, 0.05, 0.05] },
  desert: { air: [0.16, 0.13, 0.1], haze: [0.1, 0.08, 0.055] },
  ice: { air: [0.06, 0.13, 0.25], haze: [0.04, 0.045, 0.05] },
  lava: { air: [0.22, 0.09, 0.05], haze: [0.12, 0.07, 0.04] },
  barren: { air: EARTH, haze: [0.03, 0.03, 0.03] },
};
// The strange planets take one of these at random.
const STRANGE = [
  { air: [0.3, 0.1, 0.26], haze: [0.06, 0.04, 0.06] },
  { air: [0.07, 0.3, 0.14], haze: [0.04, 0.06, 0.04] },
  { air: [0.32, 0.22, 0.07], haze: [0.07, 0.06, 0.04] },
  { air: [0.06, 0.26, 0.32], haze: [0.04, 0.05, 0.06] },
];

/** The numbers for one planet, per radius of path at the ground. `look` is a number from 0 to 1 drawn from the seed. */
export function airOf(settings, look = 0) {
  const { air, haze } = settings.kind === 'alien' ? STRANGE[clamp(Math.floor(look * 4), 0, 3)] : KIND_AIR[settings.kind];
  const amount = settings.air / 100;
  return {
    amount,
    scatterAir: air.map((v) => v * amount / AIR_HEIGHT),
    // Ozone takes some orange light away and keeps the sky blue after sunset.
    loseAir: air.map((v, i) => (v + [0.008, 0.024, 0.001][i]) * amount / AIR_HEIGHT),
    scatterHaze: haze.map((v) => v * amount / HAZE_HEIGHT),
    loseHaze: haze.map((v) => v * 1.11 * amount / HAZE_HEIGHT),
  };
}

/**
 * How much matter a ray meets on its way out to space, compared with going
 * straight up from the ground: Chapman's function, in the short form by
 * Christian Schüler. `x` is the planet radius and `h` the height of the start,
 * both in units of the height over which the matter thins out.
 */
export function chapman(x, h, cos) {
  const c = Math.sqrt(1.5707963 * (x + h));
  if (cos >= 0) return c / ((c - 1) * cos + 1) * Math.exp(-h);
  // Looking down: the whole ray through the lowest point, less the part behind the start.
  const low = Math.sqrt(Math.max(1e-6, 1 - cos * cos)) * (x + h);
  return 2 * Math.sqrt(1.5707963 * low) * Math.exp(Math.min(x - low, 60)) - c / ((c - 1) * -cos + 1) * Math.exp(-h);
}

/** The same in the language of the graphics card, with the sum along a ray. */
export const AIR = `
const float AIR_HEIGHT = ${AIR_HEIGHT}, HAZE_HEIGHT = ${HAZE_HEIGHT}, AIR_TOP = ${AIR_TOP}, SUNLIGHT = ${SUNLIGHT.toFixed(2)};
const float MORE = ${MORE};
const float PI = 3.14159265;
uniform vec3 uScatterAir, uLoseAir, uScatterHaze, uLoseHaze, uSun;
float chapman(float x, float h, float c) {
  float s = sqrt(1.5707963 * (x + h));
  float up = s / ((s - 1.0) * abs(c) + 1.0) * exp(-h);
  if (c >= 0.0) return up;
  float low = sqrt(max(1e-6, 1.0 - c * c)) * (x + h); // Never nothing: straight down, too, the planet is in the way.
  return 2.0 * sqrt(1.5707963 * low) * exp(min(x - low, 60.0)) - up;
}
// The share of sunlight that reaches a point. It is zero in the shadow of the planet.
vec3 sunThrough(vec3 p) {
  float r = length(p), c = dot(p, uSun) / r, h = max(r - 1.0, 0.0);
  float a = chapman(1.0 / AIR_HEIGHT, h / AIR_HEIGHT, c) * AIR_HEIGHT, b = chapman(1.0 / HAZE_HEIGHT, h / HAZE_HEIGHT, c) * HAZE_HEIGHT;
  return exp(-(uLoseAir * a + uLoseHaze * b));
}
// From 0 at night to 1 by day, with a soft dusk between.
float dayAt(vec3 p) { return smoothstep(-0.12, 0.45, dot(normalize(p), uSun)); }
// Light from the whole sky on level ground; paler than the sky itself, as haze and clouds add white.
vec3 skyAbove(float day) {
  vec3 c = vec3(1.0) - exp(-uLoseAir * AIR_HEIGHT * 1.6);
  return mix(c, vec3(dot(c, vec3(0.4, 0.4, 0.2))), 0.45) * day * 0.62;
}
// Distances at which a ray enters and leaves a ball round the centre; x > y if it misses.
vec2 ball(vec3 o, vec3 d, float r) {
  float b = dot(o, d), q = b * b - dot(o, o) + r * r;
  if (q < 0.0) return vec2(1.0, -1.0);
  q = sqrt(q);
  return vec2(-b - q, -b + q);
}
// Light scattered towards the eye between two distances. through: what is left of the light from behind.
// dense: 0 spreads the steps evenly, 1 puts more of them near the start, -1 near the end.
vec3 scatter(vec3 o, vec3 d, float from, float to, int steps, float shift, float dense, out vec3 through) {
  vec3 sumAir = vec3(0.0), sumHaze = vec3(0.0), sumMore = vec3(0.0);
  float a = 0.0, b = 0.0, last = from;
  float n = float(steps);
  for (int i = 0; i < steps; i++) {
    float e = float(i + 1) / n, m = (float(i) + shift) / n;
    if (dense > 0.0) { e *= e; m *= m; } else if (dense < 0.0) { e = 1.0 - (1.0 - e) * (1.0 - e); m = 1.0 - (1.0 - m) * (1.0 - m); }
    float end = from + (to - from) * e;
    vec3 p = o + d * (from + (to - from) * m);
    float h = max(length(p) - 1.0, 0.0), part = end - last;
    last = end;
    float x = exp(-h / AIR_HEIGHT) * part, y = exp(-h / HAZE_HEIGHT) * part;
    vec3 left = exp(-(uLoseAir * (a + 0.5 * x) + uLoseHaze * (b + 0.5 * y))) * sunThrough(p);
    sumAir += left * x; sumHaze += left * y;
    // Light that was thrown about more than once: even on all sides, wherever it is day.
    sumMore += exp(-(uLoseAir * (a + 0.5 * x) + uLoseHaze * (b + 0.5 * y))) * (uScatterAir * x + uScatterHaze * y) * dayAt(p);
    a += x; b += y;
  }
  through = exp(-(uLoseAir * a + uLoseHaze * b));
  float c = dot(d, uSun), g = ${HAZE_FORWARD.toFixed(2)};
  float thin = 3.0 / (16.0 * PI) * (1.0 + c * c);
  float thick = 3.0 / (8.0 * PI) * (1.0 - g * g) * (1.0 + c * c) / ((2.0 + g * g) * pow(max(1.0 + g * g - 2.0 * g * c, 1e-4), 1.5));
  return SUNLIGHT * (sumAir * uScatterAir * thin + sumHaze * uScatterHaze * thick + sumMore * MORE);
}
`;
