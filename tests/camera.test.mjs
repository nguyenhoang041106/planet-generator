import test from 'node:test';
import assert from 'node:assert/strict';
import { Orbit, lookFrom, surface, LOWEST } from '../src/planet/camera.js';
import { Terrain } from '../src/planet/terrain.js';
import { settingsFromSeed } from '../src/planet/settings.js';
import { createRandom } from '../src/core/random.js';
import { addScaled, dot, length, scale, sub, normalize } from '../src/core/math.js';

const terrain = new Terrain(settingsFromSeed('camera', 'terra'));
const random = createRandom(5);
const pixel = 0.001;
const clear = (position) => length(position) - 1 - surface(terrain, normalize(position));

test('the orbit camera looks at the planet from far away and at the horizon from close by', () => {
  const o = new Orbit();
  o.altitude = o.goal = 3;
  let p = o.pose(terrain);
  assert.ok(dot(normalize(p.position), p.forward) < -0.999);
  o.altitude = o.goal = 0.004;
  p = o.pose(terrain);
  assert.ok(dot(normalize(p.position), p.forward) > -0.6);
});

test('whatever the hand does, the camera stays above the ground and its axes stay square', () => {
  const o = new Orbit();
  for (let n = 0; n < 4000; n++) {
    o.drag((random() - 0.5) * 300, (random() - 0.5) * 300, pixel);
    o.zoom(0.5 + random() * 1.3); o.spin(random() - 0.5); o.leanBy(random() - 0.5);
    o.drift = [random() * 900 - 450, random() * 900 - 450];
    o.step(0.05, pixel);
    const p = o.pose(terrain);
    assert.ok(clear(p.position) >= LOWEST * 0.999, `${clear(p.position)}`);
    assert.ok(Math.abs(length(p.forward) - 1) < 1e-9 && Math.abs(length(p.up) - 1) < 1e-9 && Math.abs(dot(p.forward, p.up)) < 1e-9);
  }
});

test('the ground under the hand follows the hand', () => {
  for (const altitude of [1.5, 0.3, 0.05]) {
    const o = new Orbit(); o.altitude = o.goal = altitude; o.lean = -9; // straight down
    const look = lookFrom(o.pose(terrain), 1000, 1000, 0, terrain);
    const spot = scale(o.under, 1 + surface(terrain, o.under));
    o.drag(20, -12, 2 * look.tall / 1000);
    const after = lookFrom(o.pose(terrain), 1000, 1000, 0, terrain), v = sub(spot, after.position);
    const x = dot(v, after.right) / dot(v, after.forward) / after.wide * 500, y = -dot(v, after.up) / dot(v, after.forward) / after.tall * 500;
    assert.ok(Math.abs(x - 20) < 2.5 && Math.abs(y + 12) < 2.5, `${altitude}: ${x}, ${y}`);
  }
});

test('north can be put on top again', () => {
  const o = new Orbit(); o.spin(2); o.northUp();
  assert.ok(o.heading[1] > 0.5);
});

test('the planet fits into a tall picture as well as into a wide one', () => {
  const p = new Orbit().pose(terrain);
  for (const [w, h] of [[1920, 1080], [390, 844], [800, 800], [844, 390]]) {
    const look = lookFrom(p, w, h, 0, terrain);
    const edge = 1 / Math.sqrt(look.distance ** 2 - 1); // tangent of the half-angle that the ball fills
    assert.ok(edge < look.wide && edge < look.tall, `${w} by ${h}`);
  }
});

test('near and far limits hold everything that can be seen', () => {
  const o = new Orbit();
  for (const altitude of [10, 1, 0.1, 0.001]) {
    o.altitude = o.goal = altitude;
    const p = o.pose(terrain), up = normalize(p.position), look = lookFrom(p, 800, 600, surface(terrain, up), terrain);
    assert.ok(look.near < clear(p.position) && look.near > 0);
    assert.ok(look.far > Math.sqrt(length(p.position) ** 2 - 1));
  }
});

test('the near limit of drawing does not cut into a steep cliff beside the camera', () => {
  // A wall that rises 3 km within 100 metres, seen from 150 metres before it, at half its height.
  const wall = { height: (x, y) => 0.005 * Math.min(1, Math.max(0, (y - 0.00025) * 6000)), hasSea: false, lowest: 0, highest: 0.005 };
  const pose = { position: [1.0025, 0, 0], forward: [0, 1, 0], up: [1, 0, 0] };
  const look = lookFrom(pose, 1600, 900, 0, wall);
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
    const ray = addScaled(addScaled(look.forward, look.right, x * look.wide), look.up, y * look.tall), p = addScaled(pose.position, ray, look.near), r = length(p);
    assert.ok(r > 1 + wall.height(...scale(p, 1 / r)), `corner ${x} ${y} is inside the wall`);
  }
  assert.ok(look.near >= 1e-6);
});

test('from above the highest mountains too, the near limit does not cut off a peak beside the camera', () => {
  const peak = { height: (x, y) => (y > 0.004 ? 0.033 : 0), hasSea: false, lowest: 0, highest: 0.033 };
  const pose = { position: [1.05, 0, 0], forward: normalize([-0.6, 0.8, 0]), up: normalize([0.8, 0.6, 0]) };
  const look = lookFrom(pose, 1600, 900, 0, peak);
  for (let x = -1; x <= 1; x += 0.25) for (let y = -1; y <= 1; y += 0.25) {
    const ray = addScaled(addScaled(look.forward, look.right, x * look.wide), look.up, y * look.tall), p = addScaled(pose.position, ray, look.near), r = length(p);
    assert.ok(r > 1 + peak.height(...scale(p, 1 / r)), `point ${x} ${y} is inside the rock`);
  }
});
