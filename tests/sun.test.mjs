import test from 'node:test';
import assert from 'node:assert/strict';
import { sunAt, localHour, hourFor, longitude, latitude, skyTurn } from '../src/planet/sun.js';
import { dot, length } from '../src/core/math.js';

const place = (lat, lon) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; };
const near = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} for ${b}`);

test('latitude and longitude of known places', () => {
  near(longitude(place(20, 105)), 105); near(latitude(place(20, 105)), 20);
  near(longitude(place(-60, -170)), -170); near(latitude([0, -2, 0]), -90);
});

test('at noon the sun stands highest, at midnight lowest, in the morning in the east', () => {
  for (const tilt of [0, 23, 60]) for (const [lat, lon] of [[10, 0], [40, 105], [-30, -77]]) {
    const p = place(lat, lon), heights = [];
    for (let h = 0; h < 24; h += 0.25) heights.push([dot(p, sunAt(hourFor(p, h), tilt)), h]);
    heights.sort((a, b) => b[0] - a[0]);
    assert.equal(heights[0][1], 12); assert.equal(heights.at(-1)[1], 0);
    const east = [Math.cos(lon * Math.PI / 180), 0, -Math.sin(lon * Math.PI / 180)];
    assert.ok(dot(east, sunAt(hourFor(p, 9), tilt)) > 0 && dot(east, sunAt(hourFor(p, 15), tilt)) < 0);
  }
});

test('the noon height of the sun is that of the textbook: 90 degrees less the difference to its latitude', () => {
  for (const [lat, tilt] of [[21, 23], [50, 23], [-35, 10]]) {
    const p = place(lat, 30), s = sunAt(hourFor(p, 12), tilt);
    near(Math.asin(dot(p, s)) * 180 / Math.PI, 90 - Math.abs(lat - tilt), 1e-6);
    near(length(s), 1);
  }
});

test('local time goes up by one hour for every 15 degrees to the east', () => {
  near(localHour(place(0, 105), 5), 12); near(localHour(place(0, -75), 5), 0); near(localHour(place(0, -90), 5), 23);
  for (let h = 0; h < 24; h += 1.7) near(localHour(place(3, 77), hourFor(place(3, 77), h)), h);
});

test('the sky turns with the sun: the sun stays at the same star through the day', () => {
  const turned = (h) => { const m = skyTurn(h), s = sunAt(h, 20); return [0, 1, 2].map((i) => m[i] * s[0] + m[i + 3] * s[1] + m[i + 6] * s[2]); };
  const first = turned(3);
  for (const h of [0, 6, 11, 19]) turned(h).forEach((v, i) => near(v, first[i]));
});
