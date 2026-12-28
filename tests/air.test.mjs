import test from 'node:test';
import assert from 'node:assert/strict';
import { chapman, AIR_HEIGHT, HAZE_HEIGHT } from '../src/render/air.js';

// The same quantity, added up in ten thousand small steps.
function added(x, h, cos) {
  const r = x + h;
  let sum = 0;
  const far = Math.sqrt(r * r * cos * cos - r * r + (x + 40) ** 2) - r * cos, step = far / 10000;
  for (let i = 0; i < 10000; i++) {
    const t = (i + 0.5) * step;
    sum += Math.exp(x - Math.sqrt(r * r + t * t + 2 * r * t * cos)) * step;
  }
  return sum;
}

for (const [name, height] of [['air', AIR_HEIGHT], ['haze', HAZE_HEIGHT]]) {
  test(`the short formula for ${name} on the way to the sun agrees with adding it up`, () => {
    const x = 1 / height;
    for (const h of [0, 0.3, 1, 3]) {
      for (const cos of [1, 0.8, 0.5, 0.25, 0.1, 0.03, 0]) {
        const a = chapman(x, h, cos), b = added(x, h, cos);
        assert.ok(Math.abs(a - b) < 0.14 * b, `height ${h}, cos ${cos}: ${a.toFixed(3)} for ${b.toFixed(3)}`);
      }
      const low = -Math.sqrt(1 - (x / (x + h)) ** 2); // just touching the ground
      if (h > 0) { const a = chapman(x, h, low), b = added(x, h, low); assert.ok(Math.abs(a - b) < 0.1 * b, `grazing: ${a} for ${b}`); }
    }
  });
}

test('behind the planet the air counts as solid', () => {
  assert.ok(chapman(50, 1, -0.4) > 60);
  assert.ok(Number.isFinite(chapman(200, 0, -1)));
});

// The picture against a separate calculation in double precision: the same light,
// added up in many small steps along the ray and, from each step, along the way to the sun.
import { Stage } from '../tools/stage.mjs';
import { settingsFromSeed } from '../src/planet/settings.js';
import { lookOf } from '../src/render/palette.js';
import { SUNLIGHT, AIR_TOP, HAZE_FORWARD, MORE } from '../src/render/air.js';
import { FIELD } from '../src/planet/camera.js';
import { dot, normalize, addScaled, length, smoothstep, cross } from '../src/core/math.js';

const exit = (o, d, r) => { const b = dot(o, d); return -b + Math.sqrt(b * b - dot(o, o) + r * r); };
const enter = (o, d, r) => { const b = dot(o, d), q = b * b - dot(o, o) + r * r; return q < 0 ? null : -b - Math.sqrt(q); };
function met(o, d, far, steps) { // air and haze between two points
  let a = 0, b = 0; const step = far / steps;
  for (let i = 0; i < steps; i++) { const h = length(addScaled(o, d, (i + 0.5) * step)) - 1; if (h < 0) return null; a += Math.exp(-h / AIR_HEIGHT) * step; b += Math.exp(-h / HAZE_HEIGHT) * step; }
  return [a, b];
}
function reference(o, d, sun, air) {
  const from = Math.max(0, enter(o, d, AIR_TOP)), far = exit(o, d, AIR_TOP) - from, steps = 500, step = far / steps;
  const start = addScaled(o, d, from), c = dot(d, sun), g = HAZE_FORWARD;
  const thin = 3 / (16 * Math.PI) * (1 + c * c), thick = 3 / (8 * Math.PI) * (1 - g * g) * (1 + c * c) / ((2 + g * g) * (1 + g * g - 2 * g * c) ** 1.5);
  const sum = [0, 0, 0]; let a = 0, b = 0;
  for (let i = 0; i < steps; i++) {
    const p = addScaled(start, d, (i + 0.5) * step), h = length(p) - 1, x = Math.exp(-h / AIR_HEIGHT) * step, y = Math.exp(-h / HAZE_HEIGHT) * step;
    const lit = met(p, sun, exit(p, sun, 1.3), 300), day = smoothstep(-0.12, 0.45, dot(normalize(p), sun));
    for (let k = 0; k < 3; k++) {
      const left = Math.exp(-(air.loseAir[k] * (a + x / 2) + air.loseHaze[k] * (b + y / 2)));
      const direct = lit ? Math.exp(-(air.loseAir[k] * lit[0] + air.loseHaze[k] * lit[1])) : 0;
      sum[k] += left * (direct * (air.scatterAir[k] * x * thin + air.scatterHaze[k] * y * thick) + (air.scatterAir[k] * x + air.scatterHaze[k] * y) * day * MORE);
    }
    a += x; b += y;
  }
  return sum.map((v) => v * SUNLIGHT);
}
const film = (x) => Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)) ** (1 / 2.2) * 255;

test('the sky in the picture has the colours that a slow, exact sum gives', () => {
  const S = 100, stage = new Stage(S, S), settings = { ...settingsFromSeed('air', 'terra'), sea: 100, cloud: 0, ring: 0, air: 100 };
  stage.setPlanet(settings);
  const sun = normalize([0.6, 0.5, 0.4]), { air } = lookOf(settings);
  const views = [
    { position: [0, 0, 1.001], forward: [0, 0.45, 0.2], up: [0, 0, 1], exposure: 1.25 }, // from the ground, at noon
    { position: [-0.55, -0.6, -0.58].map((v) => v * 1.2), forward: normalize([0.7, -0.4, 0.4]), up: [0, 1, 0], exposure: 0.99 }, // past the edge of the planet, near dusk
    { position: [0, 0, 3], forward: normalize([0.36, 0, -1]), up: [0, 1, 0], exposure: 0.9 },
  ];
  let checked = 0;
  for (const view of views) {
    const pixels = stage.draw(view, sun, { steps: 24, stars: 0 });
    const forward = normalize(view.forward), right = normalize(cross(forward, view.up)), up = cross(right, forward);
    const alt = length(view.position) - 1, exposure = 1.25 + (0.9 - 1.25) * smoothstep(0.05, 1, alt);
    for (let y = 5; y < S; y += 15) for (let x = 5; x < S; x += 15) {
      const d = normalize(addScaled(addScaled(forward, right, ((x + 0.5) / S * 2 - 1) * FIELD), up, (1 - (y + 0.5) / S * 2) * FIELD));
      const low = enter(view.position, d, 1.004);
      if ((low !== null && low > 0) || enter(view.position, d, AIR_TOP) === null || dot(d, sun) > 0.95) continue;
      const want = reference(view.position, d, sun, air).map((v) => film(v * exposure)), k = (y * S + x) * 4;
      for (let e = 0; e < 3; e++) assert.ok(Math.abs(pixels[k + e] - want[e]) < 10, `at ${x}, ${y}: ${[...pixels.subarray(k, k + 3)]} for ${want.map(Math.round)}`);
      checked++;
    }
  }
  assert.ok(checked > 40, `${checked}`);
});
