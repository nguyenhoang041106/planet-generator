import test from 'node:test';
import assert from 'node:assert/strict';
import { Ground } from '../src/planet/ground.js';
import { buildPatch, DEEPEST } from '../src/planet/patch.js';
import { Terrain } from '../src/planet/terrain.js';
import { settingsFromSeed } from '../src/planet/settings.js';
import { createRandom } from '../src/core/random.js';
import { normalize, scale, cross, dot, addScaled, sub, tangent, length } from '../src/core/math.js';

const terrain = new Terrain(settingsFromSeed('ground', 'terra'));
const random = createRandom(21);
const direction = () => normalize([random() - 0.5, random() - 0.5, random() - 0.5]);
// A stand-in for the real patches: only the lowest and highest ground matter here.
const fake = { low: terrain.lowest, high: terrain.highest };
const view = (position, more) => ({ position, planes: null, pixel: 0.0012, cell: 8, ...more });
function settle(ground, v) {
  let picked;
  for (let n = 0; n < 40; n++) {
    picked = ground.select(v);
    if (!picked.want.length) return picked;
    for (const w of picked.want) ground.put(w.face, w.level, w.i, w.j, fake);
  }
  assert.fail('never settled');
}
const parse = (p) => p.key.split('/').map(Number);

test('the drawn patches never overlap', () => {
  for (const far of [1.03, 1.3, 3, 9]) {
    const { draw } = settle(new Ground(terrain, 1e9), view(scale(direction(), far)));
    const keys = new Set(draw.map((p) => p.key));
    assert.equal(keys.size, draw.length);
    for (const p of draw) {
      let [f, l, i, j] = parse(p);
      while (l > 0) { l--; i >>= 1; j >>= 1; assert.ok(!keys.has(`${f}/${l}/${i}/${j}`)); }
    }
  }
});

test('every piece of ground that the camera can see is drawn', () => {
  for (let n = 0; n < 12; n++) {
    const up = direction(), eye = scale(up, 1 + 0.03 * 3 ** (n / 2));
    const { draw } = settle(new Ground(terrain, 1e9), view(eye));
    const drawn = draw.map((p) => { const [f, l, i, j] = parse(p); return { f, l, i, j }; });
    for (let k = 0; k < 400; k++) {
      const d = direction(), h = Math.max(0, terrain.height(...d)), spot = scale(d, 1 + h), line = sub(spot, eye), long = length(line);
      // Seen if the line from the eye does not pass through the ball first.
      const along = -dot(eye, line) / long;
      const miss = Math.sqrt(Math.max(0, dot(eye, eye) - along * along));
      if (along > 0 && along < long && miss < 1) continue;
      const [f, u, v] = toFace(d);
      const hit = drawn.filter((p) => p.f === f && Math.floor((u + 1) / 2 * 2 ** p.l) === p.i && Math.floor((v + 1) / 2 * 2 ** p.l) === p.j);
      assert.equal(hit.length, 1, `eye ${length(eye)}, spot ${d}`);
    }
  }
});

test('what lies outside the picture is left out, what lies inside is not', () => {
  const eye = scale(direction(), 1.4), forward = scale(eye, -1 / 1.4), right = tangent([0.3, 1, 0.2], forward), up = cross(right, forward);
  const t = Math.tan(0.4), planes = [[right, 1], [right, -1], [up, 1], [up, -1]].map(([a, s]) => normalize(addScaled(scale(a, s), forward, t)));
  const all = settle(new Ground(terrain, 1e9), view(eye)).draw.length;
  const some = settle(new Ground(terrain, 1e9), view(eye, { planes })).draw;
  assert.ok(some.length < all * 0.7 && some.length > 5, `${some.length} of ${all}`);
});

test('close to the ground the finest patches are used, but not without limit', () => {
  const up = direction(), eye = scale(up, 1 + Math.max(0, terrain.height(...up)) + 0.0002);
  const ground = new Ground(terrain, 1e9);
  const real = { select: (v) => ground.select(v) };
  for (let n = 0; n < 40; n++) {
    const { want } = real.select(view(eye));
    if (!want.length) break;
    for (const w of want) ground.put(w.face, w.level, w.i, w.j, buildPatch(terrain, () => [0, 0], w.face, w.level, w.i, w.j));
  }
  const { draw, want } = real.select(view(eye));
  assert.equal(want.length, 0);
  assert.ok(Math.max(...draw.map((p) => p.level)) >= DEEPEST - 1);
  assert.ok(draw.length < 1800, `${draw.length}`);
});

test('a parent stands in while its parts are being made', () => {
  const ground = new Ground(terrain);
  const v = view([0, 0, 2.2]);
  let { draw, want } = ground.select(v);
  assert.equal(draw.length, 0);
  for (const w of want) ground.put(w.face, w.level, w.i, w.j, fake);
  ({ draw, want } = ground.select(v));
  assert.ok(draw.length > 0 && want.length > 0);
  for (const w of want.slice(1)) ground.put(w.face, w.level, w.i, w.j, fake);
  ({ draw } = ground.select(v));
  const area = draw.reduce((sum, p) => sum + 4 ** -p.level, 0);
  assert.ok(area >= 1, 'the ground in view is covered');
});

test('old patches are dropped, but not those in use', () => {
  const ground = new Ground(terrain, 200), dropped = [];
  ground.onDrop = (p) => dropped.push(p.key);
  for (let n = 0; n < 6; n++) settle(ground, view(scale(direction(), 1.1)));
  const { draw } = ground.select(view(scale(direction(), 1.1)));
  ground.tidy();
  assert.ok(dropped.length > 0);
  for (const p of draw) assert.ok(ground.patches.has(p.key));
});

// The other way round from faceToBall, by search.
import { faceToBall, FACES } from '../src/planet/patch.js';
function toFace(d) {
  const f = FACES.map(([n]) => dot(n, d)).reduce((best, v, k, all) => (v > all[best] ? k : best), 0);
  const [n, a, b] = FACES[f];
  let u = dot(a, d) / dot(n, d), v = dot(b, d) / dot(n, d);
  for (let k = 0; k < 60; k++) {
    const p = faceToBall(f, u, v);
    u = Math.max(-1, Math.min(1, u + (dot(a, d) / dot(n, d) - dot(a, p) / dot(n, p)) * 0.8));
    v = Math.max(-1, Math.min(1, v + (dot(b, d) / dot(n, d) - dot(b, p) / dot(n, p)) * 0.8));
  }
  return [f, u, v];
}
