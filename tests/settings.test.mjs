import test from 'node:test';
import assert from 'node:assert/strict';
import { SLIDERS, KINDS, settingsFromSeed, encode, decode, cleanSeed, randomSeed } from '../src/planet/settings.js';
import { createRandom } from '../src/core/random.js';

test('a seed settles every slider, within its limits and on its steps', () => {
  for (let i = 0; i < 2000; i++) {
    const s = settingsFromSeed(`p${i}`);
    assert.deepEqual(s, settingsFromSeed(`p${i}`));
    for (const d of SLIDERS) {
      assert.ok(s[d.id] >= d.min && s[d.id] <= d.max, `${d.id} ${s[d.id]}`);
      const steps = (s[d.id] - d.min) / d.step;
      assert.ok(Math.abs(steps - Math.round(steps)) < 1e-9);
    }
  }
});

test('every kind turns up, about as often as it should', () => {
  const count = {};
  for (let i = 0; i < 5000; i++) { const k = settingsFromSeed(`k${i}`).kind; count[k] = (count[k] ?? 0) + 1; }
  for (const k of KINDS) assert.ok(Math.abs(count[k.id] / 50 - k.share) < 3, `${k.id}: ${count[k.id]}`);
});

test('an untouched planet has its bare seed as its code', () => {
  assert.equal(encode(settingsFromSeed('quiet-heron-512')), 'quiet-heron-512');
});

test('a code brings back exactly the same settings', () => {
  const random = createRandom(4);
  for (let i = 0; i < 2000; i++) {
    const s = settingsFromSeed(randomSeed(random), random() < 0.5 ? KINDS[Math.floor(random() * KINDS.length)].id : undefined);
    for (const d of SLIDERS) if (random() < 0.4) s[d.id] = Math.round((d.min + Math.floor(random() * ((d.max - d.min) / d.step + 1)) * d.step) * 10) / 10;
    assert.deepEqual(decode(encode(s)), s);
  }
});

test('a code with rubbish in it still gives a planet, or null without a seed', () => {
  assert.equal(decode(''), null);
  assert.equal(decode('   '), null);
  assert.equal(decode('~sea:3'), null);
  assert.equal(decode(undefined), null);
  const plain = settingsFromSeed('abc');
  assert.deepEqual(decode('abc~~sea~nope:4~sea:x~kind:cheese~mtn:~sea:1:2'), plain);
  assert.equal(decode('abc~sea:9999').sea, 100);
  assert.equal(decode('abc~sea:-5').sea, 0);
  assert.equal(decode('abc~mtn:Infinity').height, plain.height);
  assert.equal(decode('abc~MTN: 7.4 ').height, 7.5);
  assert.equal(decode('abc~kind:constructor').kind, plain.kind);
});

test('seeds are tidied: no breaks, no tildes, not endless', () => {
  assert.equal(cleanSeed('  Hà\n Nội~1  '), 'Hà Nội 1');
  assert.equal(cleanSeed('x'.repeat(100)).length, 40);
  assert.doesNotThrow(() => encodeURIComponent(cleanSeed(`${'x'.repeat(39)}🪐🪐`)));
  assert.doesNotThrow(() => encodeURIComponent(cleanSeed('a\ud83eb')));
  assert.equal(cleanSeed(cleanSeed(`${'a'.repeat(39)} b`)), cleanSeed(`${'a'.repeat(39)} b`));
});

test('a seed looks the same, however its accents were typed, and signs that cannot be seen do not count', () => {
  const [short, long] = ['NFC', 'NFD'].map((form) => 'H\u00e0 N\u1ed9i'.normalize(form));
  assert.notEqual(short, long);
  assert.equal(cleanSeed(short), cleanSeed(long));
  assert.equal(cleanSeed('\ufeffmisty\u200b-\u200ereef-\u202e12\u2069'), 'misty-reef-12');
  assert.equal(cleanSeed('\u200b\u200f'), '');
});
