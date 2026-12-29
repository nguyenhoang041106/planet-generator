// What one sees from particular places.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Stage } from '../tools/stage.mjs';
import { settingsFromSeed } from '../src/planet/settings.js';
import { CLOUD_HEIGHT } from '../src/render/clouds.js';
import { addScaled, cross, normalize, scale, tangent } from '../src/core/math.js';

// An odd size: one pixel looks exactly along the middle.
const W = 241, H = 161, MX = 120, MY = 80, stage = new Stage(W, H);
const base = { ...settingsFromSeed('views', 'terra'), sea: 100, cloud: 0, ring: 0, lights: 0 };
const value = (pixels, x, y) => { const i = (y * W + x) * 4; return pixels[i] + pixels[i + 1] + pixels[i + 2]; };
/** Standing on the sea, looking `pitch` above the horizon. */
const stand = (height, pitch, under = normalize([1, 0.4, 0.2])) => {
  const ahead = tangent([0, 1, 0], under), forward = normalize(addScaled(scale(ahead, Math.cos(pitch)), under, Math.sin(pitch)));
  return { position: scale(under, 1 + height), forward, up: tangent(under, forward) };
};

test('by day the disc of the sun stands in the sky, and nothing shows it behind a ring or clouds', () => {
  const pose = stand(0.002, 0.7);
  stage.setPlanet(base);
  const day = stage.draw(pose, pose.forward, { stars: 0 });
  const middle = value(day, MX, MY), beside = value(day, MX + 30, MY);
  assert.ok(middle > 730, `sun ${middle}`);
  assert.ok(beside < middle - 100, `sky beside it ${beside}`);
  stage.setPlanet({ ...base, cloud: 100 });
  const dull = stage.draw(pose, pose.forward, { stars: 0 });
  assert.ok(value(dull, MX, MY) - value(dull, MX + 30, MY) < 60, 'thick clouds hide the disc');
});

test('with the sun exactly behind the planet no bright dot stands on its night side', () => {
  stage.setPlanet(base);
  for (let i = 0; i < 40; i++) {
    const forward = normalize([Math.sin(i * 1.7), Math.sin(i * 0.9) * 0.6, Math.cos(i * 1.7)]);
    const pixels = stage.draw({ position: scale(forward, -3), forward, up: tangent([0, 1, 0.1], forward) }, forward, { stars: 0 });
    assert.ok(value(pixels, MX, MY) < 120, `view ${i}: ${value(pixels, MX, MY)}`);
  }
});

test('rising through the layer of clouds, the picture changes bit by bit', () => {
  stage.setPlanet({ ...base, cloud: 55 });
  const sun = normalize([1, 0.8, 0.6]), step = 20 / 600000;
  let last = null, worst = 0;
  for (let k = -20; k <= 20; k++) {
    const now = stage.draw(stand(CLOUD_HEIGHT + (k + 0.5) * step, -0.05), sun, { stars: 0 });
    if (last) {
      let changed = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs(value(now, x, y) - value(last, x, y)) > 60) changed++;
      worst = Math.max(worst, changed / W / H);
    }
    last = now;
  }
  assert.ok(worst < 0.02, `${(worst * 100).toFixed(1)}% of the picture jumps`);
});

/** Looking at the middle of the planet from outside. */
const outside = (from) => { const forward = normalize(scale(from, -1)); return { position: from, forward, up: tangent([0, 1, 0], forward) }; };
const look = (settings, pose, sun) => { stage.setPlanet(settings); return stage.draw(pose, sun, { stars: 0 }); };
/** Mean red, green and blue of the middle of the picture. */
const middle = (pixels, half = 30) => {
  const sum = [0, 0, 0];
  for (let y = MY - half; y <= MY + half; y++) for (let x = MX - half; x <= MX + half; x++) for (let c = 0; c < 3; c++) sum[c] += pixels[(y * W + x) * 4 + c];
  return sum.map((v) => v / (2 * half + 1) ** 2);
};

test('the near half of the ring passes in front of the planet and its clouds, the far half behind', () => {
  // The sun stands in the plane of the ring, so that the ring throws no shadow but a thin line.
  const pose = outside(scale(normalize([0, 0.26, 1]), 4)), sun = [0.5, 0, 1];
  const cloudy = { ...base, cloud: 100 }, without = look(cloudy, pose, sun), ringed = look({ ...cloudy, ring: 100 }, pose, sun);
  // Rows inside the disc of the planet, straight below and above its middle.
  const changed = (from, to) => { let n = 0; for (let y = from; y < to; y++) if (Math.abs(value(ringed, MX, y) - value(without, MX, y)) > 25) n++; return n; };
  const radius = Math.floor(80 / Math.tan(Math.PI / 8) / Math.sqrt(15)) - 3;
  assert.ok(changed(MY + 6, MY + radius) > 8, `front ${changed(MY + 6, MY + radius)}`);
  assert.equal(changed(MY - radius, MY - 6), 0, 'behind the planet');
});

test('towns shine on the night side, and not by day', () => {
  const land = { ...base, sea: 20 }, pose = outside([0.6, 0.5, 2]), sum = (s, sun) => middle(look(s, pose, sun)).reduce((a, b) => a + b);
  const night = [-0.6, -0.5, -2], day = [0.6, 0.5, 2];
  assert.ok(sum({ ...land, lights: 100 }, night) > sum(land, night) + 3, `${sum({ ...land, lights: 100 }, night)} ${sum(land, night)}`);
  assert.ok(Math.abs(sum({ ...land, lights: 100 }, day) - sum(land, day)) < 1);
});

test('a sea of lava glows red in the dark, a sea of water does not', () => {
  const pose = outside([0, 0.4, 2.2]), night = [0, -0.4, -2.2];
  const lava = middle(look({ ...settingsFromSeed('views', 'lava'), sea: 100, cloud: 0, ring: 0 }, pose, night)), water = middle(look(base, pose, night));
  assert.ok(lava[0] > 40 && lava[0] > 2 * lava[2], `lava ${lava}`);
  assert.ok(water[0] < 15, `water ${water}`);
});

test('a cold sea freezes at the pole and stays open at the equator', () => {
  const cold = { ...base, temp: -15 }, warm = { ...base, temp: 40 };
  const pole = outside([0.1, 2.2, 0.1]), side = outside([2.2, 0, 0]), sun = [1, 1.2, 0];
  assert.ok(middle(look(cold, pole, sun))[0] > middle(look(warm, pole, sun))[0] + 60);
  assert.ok(Math.abs(middle(look(cold, side, sun), 10)[0] - middle(look(warm, side, sun), 10)[0]) < 3);
});

test('temperature and rainfall change the colour of the land: cold is white, wet is green', () => {
  const land = { ...base, sea: 0, height: 8, air: 0 }, pose = outside([0, 0.2, 2.2]), sun = [0.3, 0.3, 1];
  const of = (more, from = pose) => middle(look({ ...land, ...more }, from, sun));
  const north = outside([0, 1.7, 1.4]), cold = of({ temp: -50 }, north), mild = of({ temp: 15 }, north);
  const dry = of({ temp: 15, wet: -50 }), wet = of({ temp: 15, wet: 50 });
  assert.ok(Math.min(...cold) > Math.min(...mild) + 60, `cold ${cold}, mild ${mild}`);
  assert.ok(dry[0] > dry[1] && wet[1] > wet[0], `dry ${dry}, wet ${wet}`);
});

test('patches that are not needed any more are cleared from the graphics card', () => {
  stage.setPlanet(base);
  stage.draw(outside([0, 0, 3]), [0, 0, 1]);
  const { gl, renderer } = stage, patch = [...stage.ground.patches.values()].find((p) => p.points);
  assert.ok(gl.isBuffer(patch.points) && gl.isVertexArray(patch.array));
  renderer.drop(patch);
  assert.ok(!gl.isBuffer(patch.points) && !gl.isVertexArray(patch.array));
});
