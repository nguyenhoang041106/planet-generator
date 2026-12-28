import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPatch, faceToBall, patchTriangles, cellSize, SIDE, CELLS, POINTS, STRIDE, DEEPEST } from '../src/planet/patch.js';
import { Terrain } from '../src/planet/terrain.js';
import { settingsFromSeed } from '../src/planet/settings.js';

const terrain = new Terrain(settingsFromSeed('patches', 'terra'));
const climate = (x, y, z, h) => [0.25, 0.75];
const read = (patch) => {
  const f = new Float32Array(patch.buffer), s = new Int16Array(patch.buffer), b = new Uint8Array(patch.buffer);
  return (n) => ({
    place: [0, 1, 2].map((k) => f[n * 6 + k] + patch.origin[k]), height: f[n * 6 + 3],
    slope: [0, 1, 2].map((k) => s[n * 12 + 8 + k] / 32767), climate: [b[n * STRIDE + 22], b[n * STRIDE + 23]],
  });
};
const build = (...at) => read(buildPatch(terrain, climate, ...at));
const near = (a, b, e) => a.every((v, k) => Math.abs(v - b[k]) < e);

test('the folded cube covers the ball: every point is one long and cells are nearly equal', () => {
  let small = 9, large = 0;
  for (let face = 0; face < 6; face++) for (let a = -20; a < 20; a++) for (let b = -20; b < 20; b++) {
    const p = faceToBall(face, a / 20, b / 20), q = faceToBall(face, (a + 1) / 20, b / 20);
    assert.ok(Math.abs(Math.hypot(...p) - 1) < 1e-12);
    const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    small = Math.min(small, d); large = Math.max(large, d);
  }
  assert.ok(large / small < 2, `${large / small}`);
});

test('points hold their height, and the slope points outwards', () => {
  const at = build(0, 2, 1, 3);
  for (let n = 0; n < SIDE * SIDE; n++) {
    const p = at(n), r = Math.hypot(...p.place);
    assert.ok(Math.abs(r - 1 - p.height) < 1e-6);
    assert.ok(Math.abs(Math.hypot(...p.slope) - 1) < 1e-3);
    assert.ok(p.slope[0] * p.place[0] + p.slope[1] * p.place[1] + p.slope[2] * p.place[2] > 0.3);
    assert.deepEqual(p.climate, [64, 191]);
  }
});

test('neighbours on one face meet exactly, with the same slope', () => {
  const a = build(2, 3, 2, 5), b = build(2, 3, 3, 5);
  for (let k = 0; k < SIDE; k++) {
    const p = a(k * SIDE + CELLS), q = b(k * SIDE);
    assert.ok(near(p.place, q.place, 1e-7));
    assert.ok(near(p.slope, q.slope, 1e-3));
  }
});

test('neighbours on different faces meet as well, all the way round the cube', () => {
  const rims = [];
  for (let face = 0; face < 6; face++) {
    const at = build(face, 0, 0, 0);
    for (let k = 0; k < SIDE; k++) for (const n of [k, CELLS * SIDE + k, k * SIDE, k * SIDE + CELLS]) rims.push({ face, ...at(n) });
  }
  for (const p of rims) {
    const met = rims.filter((q) => q.face !== p.face && near(p.place, q.place, 1e-6));
    assert.ok(met.length > 0);
    for (const q of met) assert.ok(near(p.slope, q.slope, 0.03), `${p.slope} against ${q.slope}`);
  }
});

test('the skirt hangs below the rim', () => {
  const at = build(4, 4, 7, 7);
  for (let a = 0; a < SIDE; a++) {
    const rim = Math.hypot(...at(a).place), hem = Math.hypot(...at(SIDE * SIDE + a).place);
    assert.ok(rim - hem > cellSize(4));
  }
});

test('all triangles of the grid face outwards and every point is used', () => {
  const list = patchTriangles(), used = new Set(list);
  assert.equal(used.size, POINTS);
  assert.ok(Math.max(...list) < POINTS);
  for (let face = 0; face < 6; face++) {
    const at = build(face, 1, 0, 1);
    for (let t = 0; t < CELLS * CELLS * 6; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(list[t + k]).place);
      const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      assert.ok(n[0] * a[0] + n[1] * a[1] + n[2] * a[2] > 0);
    }
  }
});

test('the deepest patches still have distinct, finite points', () => {
  const at = build(1, DEEPEST, 4000, 4001);
  for (let n = 1; n < SIDE; n++) {
    const p = at(n).place, q = at(n - 1).place;
    const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 600000;
    assert.ok(d > 2 && d < 20, `${d} m`);
  }
});
