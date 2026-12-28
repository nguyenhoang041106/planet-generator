// Where the sun stands. The planet is kept still and the sky turns round it, which
// looks the same. The axis runs from pole to pole along y.

import { normalize } from '../core/math.js';

/**
 * hour: 0 to 24, the time at the meridian where x = 0 and z > 0.
 * tilt: how far the axis leans towards the sun, in degrees. The season stands
 * still: it is always the longest day in the north.
 */
export function sunAt(hour, tilt) {
  const turn = (hour - 12) / 24 * 2 * Math.PI, high = tilt * Math.PI / 180;
  // The sun moves west, that is, towards smaller longitudes.
  return [-Math.sin(turn) * Math.cos(high), Math.sin(high), Math.cos(turn) * Math.cos(high)];
}

/** Longitude in degrees, east positive, and latitude. */
export const longitude = ([x, , z]) => Math.atan2(x, z) * 180 / Math.PI;
export const latitude = (p) => Math.asin(Math.max(-1, Math.min(1, normalize(p)[1]))) * 180 / Math.PI;

const wrap = (h) => ((h % 24) + 24) % 24;
/** The time of day at a place, by its own sun. */
export const localHour = (place, hour) => wrap(hour + longitude(place) / 15);
/** The setting that makes it `wanted` o'clock at a place. */
export const hourFor = (place, wanted) => wrap(wanted - longitude(place) / 15);

/** How far the stars have turned, as a matrix from planet to sky, column by column. */
export function skyTurn(hour) {
  const a = hour / 24 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
  return [c, 0, -s, 0, 1, 0, s, 0, c];
}
