// Draws a planet into a PNG file, without a browser.
// node tools/picture.mjs <share code> <file.png> [width] [height] [view]
// view is "space" (default), "tour" (a minute into the self-steering tour) or an hour from 0 to 24.

import { Stage, sheet } from './stage.mjs';
import { decode } from '../src/planet/settings.js';
import { Orbit } from '../src/planet/camera.js';
import { Tour } from '../src/planet/flight.js';
import { sunAt, skyTurn, hourFor } from '../src/planet/sun.js';

const [code, file, width = 1600, height = 1000, view = 'space'] = process.argv.slice(2);
const settings = decode(code);
if (!settings || !file) { console.error('node tools/picture.mjs <share code> <file.png> [width] [height] [space | tour | hour]'); process.exit(1); }

const stage = new Stage(Number(width), Number(height)), camera = new Orbit();
stage.setPlanet(settings);
const hour = hourFor(camera.under, Number.isFinite(Number(view)) ? Number(view) : 14.5), sun = sunAt(hour, settings.tilt);
let pose = camera.pose(stage.terrain);
if (view === 'tour') {
  const tour = new Tour(pose, stage.terrain);
  for (let i = 0; i < 1800; i++) tour.step(1 / 30, stage.terrain, sun);
  pose = tour.pose();
}
await sheet(file, [stage.draw(pose, sun, { cell: 6, skyTurn: skyTurn(hour), time: 5, dot: Math.max(1, height / 900) })], Number(width), Number(height));
