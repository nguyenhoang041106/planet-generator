import test from 'node:test';
import assert from 'node:assert/strict';
import { hashText, createRandom } from '../src/core/random.js';
import { Noise } from '../src/core/noise.js';

test('a seed text always gives the same number, and near texts give far numbers', () => {
  assert.equal(hashText('kestrel-4821'), hashText('kestrel-4821'));
  const seen = new Set();
  for (let i = 0; i < 20000; i++) seen.add(hashText(`planet-${i}`));
  assert.ok(seen.size > 19990);
});

test('random numbers fill 0 to 1 evenly', () => {
  const random = createRandom(7), bins = new Array(10).fill(0);
  for (let i = 0; i < 100000; i++) bins[Math.floor(random() * 10)]++;
  for (const n of bins) assert.ok(Math.abs(n - 10000) < 400, `bin holds ${n}`);
});

test('noise stays between -1 and 1, uses most of that range, and averages to nothing', () => {
  const noise = new Noise(3), random = createRandom(1);
  let lo = 9, hi = -9, sum = 0;
  const n = 300000;
  for (let i = 0; i < n; i++) {
    const v = noise.at(random() * 200 - 100, random() * 200 - 100, random() * 200 - 100);
    lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v;
  }
  assert.ok(lo >= -1 && hi <= 1, `${lo} to ${hi}`);
  assert.ok(lo < -0.85 && hi > 0.85, `${lo} to ${hi}`);
  assert.ok(Math.abs(sum / n) < 0.01);
});

test('the slope agrees with measuring it by small steps', () => {
  const noise = new Noise(11), random = createRandom(2), e = 1e-5;
  for (let i = 0; i < 3000; i++) {
    const x = random() * 60 - 30, y = random() * 60 - 30, z = random() * 60 - 30;
    noise.at(x, y, z);
    const slope = [noise.dx, noise.dy, noise.dz];
    const measured = [
      (noise.at(x + e, y, z) - noise.at(x - e, y, z)) / (2 * e),
      (noise.at(x, y + e, z) - noise.at(x, y - e, z)) / (2 * e),
      (noise.at(x, y, z + e) - noise.at(x, y, z - e)) / (2 * e),
    ];
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(slope[k] - measured[k]) < 1e-4, `${slope} against ${measured}`);
  }
});

test('noise has no jumps', () => {
  const noise = new Noise(5);
  let last = noise.at(-3, 0.3, 0.7);
  for (let i = 1; i <= 60000; i++) {
    const v = noise.at(-3 + i * 1e-4, 0.3 + i * 0.7e-4, 0.7 - i * 0.4e-4);
    assert.ok(Math.abs(v - last) < 2e-3);
    last = v;
  }
});

test('another seed gives another noise', () => {
  const a = new Noise(1), b = new Noise(2);
  let same = 0;
  for (let i = 0; i < 1000; i++) if (a.at(i * 0.37, 1.1, 2.2) === b.at(i * 0.37, 1.1, 2.2)) same++;
  assert.ok(same < 20);
});
