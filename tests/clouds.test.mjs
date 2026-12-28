import test from 'node:test';
import assert from 'node:assert/strict';
import { Stage } from '../tools/stage.mjs';
import { settingsFromSeed } from '../src/planet/settings.js';
import { spread } from '../src/planet/terrain.js';
import { cloudLimit, cloudNumber, CLOUD_HEIGHT } from '../src/render/clouds.js';
import { lookOf } from '../src/render/palette.js';
import { makeNoiseBlock } from '../src/render/noise3d.js';
import { makeStars } from '../src/render/stars.js';
import { RING_FROM, RING_TO } from '../src/render/rings.js';
import { lookFrom, FIELD } from '../src/planet/camera.js';
import { skyTurn } from '../src/planet/sun.js';
import { dot, cross, normalize, addScaled, tangent, scale } from '../src/core/math.js';

const S = 200, stage = new Stage(S, S);
const base = { ...settingsFromSeed('clouds', 'terra'), sea: 100, ring: 0, lights: 0 };
const shift = lookOf(base).cloudShift;
const flat = { hasSea: true, lowest: 0, highest: 0 };
const outside = (from, at = [0, 0, 0]) => { const forward = normalize(at.map((v, i) => v - from[i])); return { position: from, forward, up: tangent([0, 1, 0], forward) }; };
/** The pixel that shows a point, or null. */
function pixelOf(pose, point, far = false) {
  const look = lookFrom(pose, S, S, 0, flat), d = far ? point : point.map((v, i) => v - pose.position[i]), z = dot(d, look.forward);
  if (z <= 0) return null;
  const x = dot(d, look.right) / z / look.wide, y = dot(d, look.up) / z / look.tall;
  return Math.abs(x) < 0.98 && Math.abs(y) < 0.98 ? [Math.floor((x + 1) / 2 * S), Math.floor((1 - y) / 2 * S)] : null;
}
const value = (pixels, [x, y]) => pixels[(y * S + x) * 4] + pixels[(y * S + x) * 4 + 1] + pixels[(y * S + x) * 4 + 2];

test('the cloud slider covers about that share of the planet', () => {
  const block = makeNoiseBlock(), points = spread(1501);
  for (const share of [0.1, 0.45, 0.8]) {
    const limit = cloudLimit(share);
    let n = 0;
    for (let i = 0; i < 1501; i++) if (cloudNumber(block, points.subarray(i * 3, i * 3 + 3), shift) > limit) n++;
    assert.ok(Math.abs(n / 1501 - share) < 0.1, `${share}: ${n / 1501}`);
  }
  assert.ok(cloudLimit(0) > 5);
  assert.ok(cloudLimit(1) < cloudLimit(0.99));
});

test('the picture shows clouds where the separate calculation puts them, and none elsewhere', () => {
  const block = makeNoiseBlock(), points = spread(9000), limit = cloudLimit(0.5);
  for (const from of [[0, 1.2, 2.6], [2.6, -0.8, 0.5]]) {
    const pose = outside(from), sun = normalize(from);
    stage.setPlanet({ ...base, cloud: 50 });
    const cloudy = stage.draw(pose, sun, { stars: 0 });
    stage.setPlanet({ ...base, cloud: 0 });
    const clear = stage.draw(pose, sun, { stars: 0 });
    let white = 0, open = 0;
    for (let i = 0; i < 9000; i++) {
      const p = [...points.subarray(i * 3, i * 3 + 3)];
      if (dot(p, sun) < 0.75) continue;
      const at = pixelOf(pose, scale(p, 1 + CLOUD_HEIGHT));
      // On ice, clouds are white on white.
      if (value(clear, at) > 450) continue;
      // A pixel shows the mean of a small area, so all of that area has to be cloud, or clear.
      const side = tangent([0.3, 1, 0.2], p), other = cross(p, side);
      const numbers = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => cloudNumber(block, normalize(addScaled(addScaled(p, side, a * 0.012), other, b * 0.012)), shift) - limit);
      const more = value(cloudy, at) - value(clear, at), least = Math.min(...numbers), most = Math.max(...numbers);
      if (least > 0.1) { white++; assert.ok(more > 150, `cloud missing: ${more}`); }
      // The shadow of a cloud nearby may make it a little darker.
      if (most < -0.15) { open++; assert.ok(more < 60, `cloud too many: ${more}`); }
    }
    assert.ok(white > 15 && open > 20, `${white} ${open}`);
  }
});

test('stars stand where the turned sky puts them, and hide behind the planet', () => {
  stage.setPlanet({ ...base, cloud: 0 });
  const { list } = makeStars(base.seed), hour = 7.3, turn = skyTurn(hour);
  let bright = 0, hidden = 0;
  for (const [from, to] of [[[0, 0, 3], [0, 0, 0]], [[3, 0.4, 0], [0, 0, 0]], [[0, 0, 3], [4, 0, 4]], [[3, 0.4, 0], [5, 9, 0]], [[-1, 2.5, -1], [-5, 0, 2]], [[0, -3, 0.5], [0, -9, 4]]]) {
    const pose = outside(from, to), look = lookFrom(pose, S, S, 0, flat), pixels = stage.draw(pose, normalize([-from[2], 0.2, from[0] - 0.3]), { skyTurn: turn });
    for (let i = 0; i < list.length; i += 7) {
      if (list[i + 3] < 0.9) continue;
      const s = list.subarray(i, i + 3);
      // Back from the sky to the planet: the turn the other way round.
      const d = [0, 1, 2].map((k) => turn[k * 3] * s[0] + turn[k * 3 + 1] * s[1] + turn[k * 3 + 2] * s[2]);
      const at = pixelOf(pose, d, true);
      if (!at) continue;
      const b = dot(from, d), miss = Math.sqrt(dot(from, from) - b * b);
      let most = 0;
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) most = Math.max(most, value(pixels, [at[0] + x, at[1] + y]));
      if (miss > 1.15) { bright++; assert.ok(most > 150, `star missing: ${most}`); }
      else if (miss < 0.98 && b < 0 && dot(normalize(addScaled(from, d, -b - Math.sqrt(1 - miss * miss))), normalize([-from[2], 0.2, from[0] - 0.3])) < -0.3) { hidden++; assert.ok(most < 60, `star in front: ${most}`); }
    }
    assert.ok(look.wide > 0 && FIELD > 0);
  }
  assert.ok(bright > 40 && hidden > 0, `${bright} ${hidden}`);
});

test('every planet has clouds of its own, as many as asked for', () => {
  const block = makeNoiseBlock(), points = spread(900), limit = cloudLimit(0.4), maps = [];
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const { cloudShift } = lookOf({ ...base, seed });
    maps.push(Array.from({ length: 900 }, (_, i) => cloudNumber(block, points.subarray(i * 3, i * 3 + 3), cloudShift) > limit));
  }
  for (const map of maps) { const n = map.filter(Boolean).length / 900; assert.ok(n > 0.28 && n < 0.52, `${n}`); }
  for (let i = 1; i < maps.length; i++) { const same = maps[i].filter((v, k) => v === maps[0][k]).length / 900; assert.ok(same < 0.7, `alike ${same}`); }
});

test('the same seed always has the same stars', () => {
  assert.deepEqual(makeStars('a').list, makeStars('a').list);
  assert.notDeepEqual(makeStars('a').list, makeStars('b').list);
});

test('rings are seen at their place, end at the shadow of the planet, and shade the ground', () => {
  const sun = normalize([1, 0.35, 0]), pose = outside([0, 6.6, 1.8]);
  stage.setPlanet({ ...base, cloud: 0, ring: 100 });
  const ringed = stage.draw(pose, sun, { stars: 0 });
  stage.setPlanet({ ...base, cloud: 0, ring: 0 });
  const plain = stage.draw(pose, sun, { stars: 0 });
  let lit = 0, dark = 0, sum = 0, seen = 0;
  for (let a = 0; a < 360; a += 3) for (const r of [1.6, 1.8, 2, 2.2]) {
    const p = [r * Math.cos(a * Math.PI / 180), 0, r * Math.sin(a * Math.PI / 180)];
    const b = dot(p, sun), miss = Math.sqrt(r * r - b * b), at = pixelOf(pose, p);
    if (!at) continue;
    const more = value(ringed, at) - value(plain, at);
    if (b < 0 && miss < 0.97) { dark++; assert.ok(more < 45, `no shadow at ${a}, ${r}: ${more}`); }
    if (b > 0 || miss > 1.03) { lit++; sum += more; if (more > 40) seen++; }
  }
  assert.ok(seen / lit > 0.7, `${seen} of ${lit}: a ring has gaps, but not that many`);
  assert.ok(sum / lit > 100, `ring too dark: ${sum / lit}`);
  assert.ok(lit > 200 && dark > 20, `${lit} ${dark}`);
  for (const r of [RING_FROM - 0.06, RING_TO + 0.06]) assert.ok(Math.abs(value(ringed, pixelOf(pose, [r, 0, 0])) - value(plain, pixelOf(pose, [r, 0, 0]))) < 12);
  // On the ground: the way to the sun from latitude s crosses the plane of the ring at a known distance.
  const south = outside([3, -1.8, 0]);
  const plainSouth = stage.draw(south, sun, { stars: 0 });
  stage.setPlanet({ ...base, cloud: 0, ring: 100 });
  const ringSouth = stage.draw(south, sun, { stars: 0 });
  let shaded = 0, free = 0, under = 0;
  for (let s = 5; s < 60; s += 1) {
    const p = [Math.cos(s * Math.PI / 180), -Math.sin(s * Math.PI / 180), 0], t = -p[1] / sun[1], r = Math.hypot(p[0] + sun[0] * t, p[2] + sun[2] * t);
    if (dot(p, sun) < 0.25) continue;
    const at = pixelOf(south, p); if (!at) continue;
    const less = value(plainSouth, at) - value(ringSouth, at);
    if (r > RING_FROM + 0.12 && r < RING_TO - 0.1) { shaded++; if (less > 20) under++; }
    if (r < RING_FROM - 0.03) { free++; assert.ok(Math.abs(less) < 12, `shade at ${s}: ${less}`); }
  }
  assert.ok(under / shaded > 0.5, `${under} of ${shaded} in the shade`);
  assert.ok(shaded > 5 && free > 3, `${shaded} ${free}`);
});
