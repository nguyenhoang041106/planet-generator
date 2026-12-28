import test from 'node:test';
import assert from 'node:assert/strict';
import { fromHash, fromText, hashOf, linkTo, pictureName } from '../src/app/share.js';
import { clock, degrees, distance, position, sliderText } from '../src/app/words.js';
import { encode, settingsFromSeed, SLIDER } from '../src/planet/settings.js';

const changed = { ...settingsFromSeed('quiet-heron-512', 'desert'), sea: 41, temp: -7 };

test('a planet comes back from its address, its link and its code', () => {
  for (const settings of [changed, settingsFromSeed('Đảo xa 100%'), settingsFromSeed('a#b/c?d&e:f'), settingsFromSeed('100%25')]) {
    assert.deepEqual(fromHash(hashOf(settings)), settings);
    assert.deepEqual(fromText(encode(settings)), settings);
    assert.deepEqual(fromText(` ${linkTo(settings, 'https://example.org/p.html?x=1#old')} `), settings);
    assert.match(hashOf(settings), /^#[\x21-\x7e]+$/);
  }
});

test('nonsense in the address or the seed box is taken calmly', () => {
  assert.equal(fromHash(''), null); assert.equal(fromHash('#'), null); assert.equal(fromHash('#%20~~'), null);
  assert.equal(fromHash('#%E0%A4%A').seed, '%E0%A4%A');
  assert.equal(fromText('   '), null); assert.equal(fromText('https://example.org/p.html'), null);
  assert.equal(fromText('hello').seed, 'hello');
});

test('a page opened from disk offers no link: it would only show folder names', () => {
  assert.equal(linkTo(changed, 'file:///C:/Users/someone/planet-generator.html'), null);
});

test('file names are plain', () => {
  assert.equal(pictureName({ seed: 'quiet-heron-512' }), 'planet-quiet-heron-512.png');
  assert.equal(pictureName({ seed: '../a\\b:c*?' }), 'planet-a-b-c.png');
  assert.equal(pictureName({ seed: '星' }), 'planet-picture.png');
});

test('numbers read well', () => {
  assert.deepEqual([0, 14.5, 23.999, 24, -1].map(clock), ['00:00', '14:30', '23:59', '00:00', '23:00']);
  assert.deepEqual([0, 0.123, 0.994, 0.996, 5.04, 1234.5].map(distance), ['0 m', '120 m', '990 m', '1.0 km', '5.0 km', '1,235 km']);
  assert.equal(degrees(-0.3), '0 °C'); assert.equal(degrees(-12.4), '\u221212 °C');
  assert.equal(position(12.2, -40.1), '12° N, 40° W'); assert.equal(position(-0.2, 179.9), '0°, 180°');
  assert.equal(sliderText(SLIDER.temp, 5), '+5'); assert.equal(sliderText(SLIDER.temp, -5), '\u22125'); assert.equal(sliderText(SLIDER.sea, 60), '60% covered');
});
