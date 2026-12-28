import test from 'node:test';
import assert from 'node:assert/strict';
import { Terrain, spread, FINEST } from '../src/planet/terrain.js';
import { settingsFromSeed, SLIDERS, KINDS, RADIUS_KM } from '../src/planet/settings.js';
import { createRandom } from '../src/core/random.js';
import { normalize } from '../src/core/math.js';

const random = createRandom(9);
const direction = () => { for (;;) { const v = [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1]; const d = v[0] ** 2 + v[1] ** 2 + v[2] ** 2; if (d > 0.01 && d < 1) return normalize(v); } };
const directions = Array.from({ length: 4000 }, direction);
const terra = (more) => ({ ...settingsFromSeed('test-planet', 'terra'), ...more });
const even = spread(14000);
const share = (terrain) => {
  let wet = 0;
  for (let i = 0; i < even.length; i += 3) if (terrain.height(even[i], even[i + 1], even[i + 2]) < 0) wet++;
  return wet / even.length * 300;
};

test('spread points are one long and even over the ball', () => {
  const p = spread(6000);
  const octants = new Array(8).fill(0);
  for (let i = 0; i < 6000; i++) {
    const [x, y, z] = p.subarray(i * 3, i * 3 + 3);
    assert.ok(Math.abs(x * x + y * y + z * z - 1) < 1e-12);
    octants[(x > 0) + 2 * (y > 0) + 4 * (z > 0)]++;
  }
  for (const n of octants) assert.ok(Math.abs(n - 750) < 15, `${octants}`);
});

test('the same seed gives the same ground to the last digit, another seed another', () => {
  const a = new Terrain(terra()), b = new Terrain(terra()), c = new Terrain(terra({ seed: 'other' }));
  let same = 0;
  for (const d of directions.slice(0, 500)) { assert.equal(a.height(...d), b.height(...d)); if (a.height(...d) === c.height(...d)) same++; }
  assert.equal(same, 0);
});

test('a copy that is told where the sea lies has the same ground', () => {
  const a = new Terrain(terra({ terrace: 40 })), b = new Terrain(terra({ terrace: 40 }), a.known);
  for (const d of directions.slice(0, 300)) assert.equal(a.height(...d), b.height(...d));
  assert.deepEqual(a.known, b.known);
});

test('the ground of this version is fixed: old share codes keep their planet', () => {
  const heights = ['quiet-heron-512', 'desk', 'Hà Nội'].flatMap((seed) => {
    const t = new Terrain(settingsFromSeed(seed));
    return [[1, 0, 0], [0, 0.6, 0.8], [-0.48, 0.6, -0.64]].map((d) => +(t.height(...d) * RADIUS_KM).toFixed(6));
  });
  assert.deepEqual(heights, FIXED);
});
const FIXED = [
  -0.976054, 10.472888, -0.356857,
  0.150952, -3.7477, -6.362743,
  -2.780507, -0.516165, -2.153399,
];

for (const sea of [10, 40, 65, 90]) {
  test(`a sea level of ${sea} covers ${sea}% of the ball`, () => {
    for (const seed of ['a', 'b', 'c']) {
      const s = share(new Terrain(terra({ seed, sea })));
      assert.ok(Math.abs(s - sea) < 1, `${s}`);
    }
  });
}

test('a sea level of 100 leaves no land', () => {
  assert.equal(share(new Terrain(terra({ sea: 100 }))), 100);
});

test('no kind of planet and no setting gives a height that is not a number, or one outside the limits', () => {
  for (let i = 0; i < 60; i++) {
    const s = settingsFromSeed(`x${i}`, KINDS[i % KINDS.length].id);
    if (i % 2) for (const d of SLIDERS) if (random() < 0.5) s[d.id] = [d.min, d.max][Math.floor(random() * 2)];
    const t = new Terrain(s);
    for (let k = 0; k < 300; k++) {
      const h = t.height(...directions[Math.floor(random() * 4000)]);
      assert.ok(Number.isFinite(h));
      assert.ok(h >= t.lowest && h <= t.highest, `${h} outside ${t.lowest} to ${t.highest} for ${JSON.stringify(s)}`);
    }
  }
});

test('the mountain slider sets how high the peaks are', () => {
  const peak = (height) => Math.max(...directions.map((d) => new Terrain0(height).height(...d))) * RADIUS_KM;
  const cache = new Map();
  function Terrain0(height) { if (!cache.has(height)) cache.set(height, new Terrain(terra({ height }))); return cache.get(height); }
  const low = peak(4), high = peak(12);
  assert.ok(Math.abs(high / low - 3) < 1e-6);
  assert.ok(high > 5 && high < 20, `highest of 4000 points: ${high} km`);
});

test('coarse ground is close to fine ground', () => {
  const t = new Terrain(terra());
  let sum = 0;
  for (const d of directions) sum += (t.height(...d, 200) - t.height(...d)) ** 2;
  assert.ok(Math.sqrt(sum / directions.length) * RADIUS_KM < 0.25);
});

test('the ground has no cliffs without end: a step of one metre changes the height by metres', () => {
  for (const kind of KINDS) {
    const t = new Terrain(settingsFromSeed('steps', kind.id));
    for (const d of directions.slice(0, 1500)) {
      const e = 1e-3 / RADIUS_KM;
      const h = t.height(...d), g = t.height(...normalize([d[0] + e, d[1], d[2]]));
      assert.ok(Math.abs(h - g) * RADIUS_KM * 1000 < 12, `${kind.id}: ${(h - g) * RADIUS_KM * 1000} m`);
    }
  }
});

test('craters are pits: a moon has more low spots with them', () => {
  const s = settingsFromSeed('moon', 'barren');
  const plain = new Terrain({ ...s, crater: 0 }), pitted = new Terrain({ ...s, crater: 100 });
  const raw = (t, d) => t.relief(...d, FINEST);
  const drop = directions.filter((d) => raw(pitted, d) < raw(plain, d) - 0.05).length;
  const rims = directions.filter((d) => raw(pitted, d) > raw(plain, d) + 0.03).length;
  assert.ok(drop > 400 && rims > 200, `${drop} pits, ${rims} rims`);
});
