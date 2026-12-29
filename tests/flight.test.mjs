import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight, Tour, Blend, dip } from '../src/planet/flight.js';
import { Orbit, surface, LOWEST } from '../src/planet/camera.js';
import { Terrain } from '../src/planet/terrain.js';
import { settingsFromSeed } from '../src/planet/settings.js';
import { sunAt } from '../src/planet/sun.js';
import { createRandom } from '../src/core/random.js';
import { dot, length, normalize, cross } from '../src/core/math.js';

const flat = { height: () => 0, hasSea: true, lowest: 0, highest: 0 };
const terrain = new Terrain(settingsFromSeed('fly', 'terra'));
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a} is not within ${by} of ${b}`);
const begin = (ground, under = [1, 0.2, 0.1]) => { const o = new Orbit(); o.under = normalize(under); o.northUp(); return o.pose(ground); };
const upright = ({ forward, up }) => { near(length(forward), 1, 1e-9); near(length(up), 1, 1e-9); near(dot(forward, up), 0, 1e-9); };

test('the horizon is where a tangent from the eye touches the ball', () => {
  near(dip(2), Math.PI / 3, 1e-12);
  const flight = new Flight(begin(flat), flat);
  flight.turn(0, -flight.look);
  const { position, forward } = flight.pose();
  // A ray along the horizon passes the centre at exactly one radius.
  near(length(cross(position, forward)), 1, 1e-9);
});

test('flying straight on goes round the planet and comes back, at the same height', () => {
  const f = new Flight(begin(flat), flat, 0.2);
  f.look = 0;
  const from = f.under, r = f.r;
  let turned = 0;
  for (let i = 0; i < 1e5 && turned < 2 * Math.PI; i++) {
    const before = f.under;
    f.step(0.05, { forward: 1 }, flat);
    turned += Math.acos(Math.min(1, dot(before, f.under)));
  }
  near(f.r, r, 1e-9);
  assert.ok(dot(from, f.under) > 0.9995);
});

test('speed grows with height, the gear and the fast key', () => {
  const pace = (most, change = () => {}, hold = {}) => {
    const f = new Flight(begin(flat), flat, most);
    f.look = 0; change(f);
    for (let i = 0; i < 100; i++) f.step(0.05, { forward: 1, ...hold }, flat);
    return f.speed[0];
  };
  near(pace(0.1) / pace(0.05), 2, 1e-6);
  near(pace(0.05, (f) => f.shift(2)) / pace(0.05), 2, 1e-6);
  near(pace(0.05, () => {}, { fast: true }) / pace(0.05), 3.5, 1e-6);
});

test('looking down and flying on goes down, the right key goes right', () => {
  const f = new Flight(begin(flat), flat, 0.1);
  f.look = -0.5;
  const r = f.r; f.step(0.1, { forward: 1 }, flat);
  assert.ok(f.r < r);
  const g = new Flight(begin(flat), flat, 0.1), { forward, up } = g.pose(), right = cross(forward, up), at = g.pose().position;
  g.step(0.1, { right: 1 }, flat);
  assert.ok(dot(g.pose().position, right) - dot(at, right) > 0);
  const before = g.pose().forward; g.turn(0.1, 0);
  assert.ok(dot(g.pose().forward, right) > dot(before, right));
  const low = g.pose().forward; g.turn(0, 0.1);
  assert.ok(dot(g.pose().forward, g.under) > dot(low, g.under));
});

test('no way of flying ends inside the ground', () => {
  const random = createRandom(5);
  for (let run = 0; run < 12; run++) {
    const f = new Flight(begin(terrain, [random() - 0.5, random() - 0.5, random() - 0.5]), terrain);
    const hold = {};
    for (let i = 0; i < 400; i++) {
      if (i % 40 === 0) Object.assign(hold, { forward: 1, right: random() * 2 - 1, up: random() * 1.2 - 1, turn: random() * 2 - 1, tip: random() - 0.7, fast: random() < 0.3 });
      f.step(random() * 0.1, hold, terrain);
      assert.ok(f.altitude(terrain) >= LOWEST * 0.999, `altitude ${f.altitude(terrain)}`);
      upright(f.pose());
    }
  }
});

test('the tour stays above the ground, moves smoothly and keeps to daylight', () => {
  for (const kind of ['terra', 'desert', 'ocean']) {
    const ground = new Terrain(settingsFromSeed('tour', kind));
    const sun = sunAt(12, 10), tour = new Tour(begin(ground, sun.map((v, i) => v + [0.2, 0.3, 0.1][i])), ground);
    let last = tour.pose(), lit = 0, land = 0;
    for (let i = 0; i < 3000; i++) {
      tour.step(0.05, ground, sun);
      const pose = tour.pose(), up = normalize(pose.position);
      assert.ok(length(pose.position) - 1 - surface(ground, up) >= LOWEST * 3.99);
      upright(pose);
      const step = Math.hypot(...pose.position.map((v, k) => v - last.position[k]));
      assert.ok(step > 0.0002 && step < 0.004, `${kind} step ${step}`);
      assert.ok(dot(pose.forward, last.forward) > 0.9995, 'no jerk');
      last = pose;
      if (dot(up, sun) > 0) lit++;
      if (ground.height(...up) > 0) land++;
    }
    assert.ok(lit > 2700, `${kind}: in daylight ${lit} of 3000`);
    assert.ok(land > 600, `${kind}: over land ${land} of 3000`);
  }
});

test('a blend starts at one camera and ends at the other, without a jump', () => {
  const from = begin(terrain), flight = new Flight(from, terrain), to = flight.pose(), blend = new Blend(from, 2);
  let last = from, pose;
  const first = blend.step(0, to, terrain);
  for (let k = 0; k < 3; k++) { near(first.position[k], from.position[k], 1e-9); near(first.forward[k], from.forward[k], 1e-9); }
  for (let i = 0; i < 40; i++) {
    pose = blend.step(0.05, to, terrain);
    if (!blend.done) upright(pose);
    assert.ok(Math.hypot(...pose.position.map((v, k) => v - last.position[k])) < 0.25);
    assert.ok(length(pose.position) - 1 - surface(terrain, normalize(pose.position)) >= LOWEST * 0.999);
    last = pose;
  }
  assert.ok(blend.done); assert.equal(pose, to);
});

test('coming back to the view from outside keeps the place', () => {
  const f = new Flight(begin(terrain), terrain), orbit = new Orbit();
  orbit.take(f.pose(), terrain);
  near(dot(orbit.under, f.under), 1, 1e-12);
  assert.ok(dot(orbit.heading, f.heading) > 0.999);
});

test('the way to the ground is smooth on dry planets too, whose plains lie deep', () => {
  const deep = { height: () => -0.006, hasSea: false, lowest: -0.01, highest: 0.01 };
  const o = new Orbit(); o.under = normalize([1, 0.2, 0.1]); o.northUp(); o.altitude = o.goal = 0.02;
  const from = o.pose(deep), to = new Flight(from, deep, 0.005).pose();
  const blend = new Blend(from, 2), high = [length(from.position)];
  while (!blend.done) high.push(length(blend.step(1 / 60, to, deep).position));
  const steps = high.slice(1).map((h, i) => Math.abs(h - high[i]));
  assert.ok(Math.max(...steps) < 4 * Math.abs(high[0] - high.at(-1)) / steps.length, `a jump of ${Math.max(...steps) * 600} km`);
});
