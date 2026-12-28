import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createClimate, withSliders, celsius, seaWarmth } from '../src/planet/climate.js';
import { biomesOf, biomeAt, placeName, paintTable, colour, TABLE_SIZE } from '../src/planet/biomes.js';
import { settingsFromSeed, KINDS, RADIUS_KM } from '../src/planet/settings.js';
import { spread } from '../src/planet/terrain.js';
import { lookOf } from '../src/render/palette.js';

const climate = createClimate(settingsFromSeed('climate', 'terra'));
const points = spread(4000);
const mean = (test, height = 0) => {
  const sum = [0, 0]; let n = 0;
  for (let i = 0; i < 4000; i++) {
    const p = [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
    if (!test(Math.abs(p[1]))) continue;
    const c = climate(...p, height); sum[0] += c[0]; sum[1] += c[1]; n++;
  }
  return sum.map((v) => v / n);
};

test('it is warm at the equator, cold at the poles, and colder higher up', () => {
  const equator = mean((y) => y < 0.2), pole = mean((y) => y > 0.95);
  assert.ok(celsius(equator[0]) > 25 && celsius(equator[0]) < 36, `${celsius(equator[0])}`);
  assert.ok(celsius(pole[0]) < -15, `${celsius(pole[0])}`);
  const up = mean((y) => y < 0.2, 5 / RADIUS_KM);
  assert.ok(Math.abs(celsius(equator[0]) - celsius(up[0]) - 25) < 2, 'about five degrees for each kilometre');
});

test('the rain falls in belts: wet, dry, wet, dry from the equator to the pole', () => {
  const [a, b, c, d] = [mean((y) => y < 0.12), mean((y) => y > 0.42 && y < 0.58), mean((y) => y > 0.75 && y < 0.85), mean((y) => y > 0.97)].map((m) => m[1]);
  assert.ok(a > b + 0.25 && c > b + 0.15 && c > d + 0.08, `${[a, b, c, d]}`);
});

test('the sliders move warmth and rain', () => {
  const s = { ...settingsFromSeed('x'), temp: 20, wet: -30 };
  assert.deepEqual(withSliders([0.5, 0.5], s).map((v) => +v.toFixed(6)), [0.7, 0.2]);
  assert.deepEqual(withSliders([0.9, 0.1], s), [1, 0]);
});

test('every kind has a landscape for every warmth and rain, and all colours are possible', () => {
  for (const { id } of KINDS) for (const look of [0, 0.3, 0.6, 0.99, 1]) {
    const table = biomesOf(id, look);
    for (let w = 0; w <= 1; w += 0.02) for (let r = 0; r <= 1; r += 0.02) {
      const b = biomeAt(table, w, r);
      assert.match(b.hex, /^#[0-9a-f]{6}$/); assert.ok(b.name && b.green >= 0 && b.green <= 1);
    }
  }
});

test('the picture of the table shows the colour of the landscape that is named', () => {
  const table = biomesOf('terra'), picture = paintTable(table);
  // In the middle of a field, away from its soft borders.
  for (const [warmth, rain, name] of [[0.85, 0.1, 'Desert'], [0.85, 0.9, 'Jungle'], [0.56, 0.6, 'Forest'], [0.06, 0.5, 'Ice sheet'], [0.23, 0.7, 'Tundra']]) {
    const biome = biomeAt(table, warmth, rain), at = (Math.floor(rain * TABLE_SIZE) * TABLE_SIZE + Math.floor(warmth * TABLE_SIZE)) * 4;
    assert.equal(biome.name, name);
    colour(biome.hex).forEach((v, i) => assert.ok(Math.abs((picture[at + i] / 255) ** 2 - v) < 0.03, `${name}: ${(picture[at + i] / 255) ** 2} for ${v}`));
  }
});

test('places on the sea, on the shore and on heights are named as such', () => {
  const look = lookOf(settingsFromSeed('x', 'terra')), km = (h) => h / RADIUS_KM;
  assert.equal(placeName(look, km(-3), 0.6, 0.5), 'Open sea');
  assert.equal(placeName(look, km(-0.1), 0.6, 0.5), 'Shallow sea');
  assert.equal(placeName(look, km(-3), 0.1, 0.5), 'Sea ice');
  assert.equal(placeName(look, km(0.01), 0.6, 0.5), 'Shore');
  assert.equal(placeName(look, km(1), 0.6, 0.6), 'Forest');
  assert.equal(placeName(look, km(7), 0.3, 0.6), 'Bare heights');
  assert.equal(placeName(look, km(7), 0.1, 0.6), 'Ice sheet');
  assert.equal(placeName(lookOf(settingsFromSeed('x', 'lava')), km(-1), 0.9, 0.3), 'Sea of lava');
  assert.equal(placeName(lookOf(settingsFromSeed('x', 'barren')), km(-1), 0.9, 0.2), 'Dark plain');
});

test('the warmth of the sea is written the same way for the graphics card', () => {
  const shader = fs.readFileSync(new URL('../src/render/shaders.js', import.meta.url), 'utf8');
  const [, a, b] = shader.match(/float warmth = ([\d.]+) - ([\d.]+) \* p\.y \* p\.y/);
  for (const y of [0, 0.4, 1]) assert.ok(Math.abs(seaWarmth(y) - (a - b * y * y)) < 1e-12);
});
