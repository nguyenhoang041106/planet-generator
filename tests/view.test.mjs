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
