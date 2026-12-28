// How numbers are written on the page.

const round = (value, places) => value.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places });

/** 14.5 hours is "14:30". */
export function clock(hour) {
  const minutes = Math.floor(((hour % 24) + 24) % 24 * 60 + 1e-6) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** A distance given in kilometres. */
export function distance(km) {
  const size = Math.abs(km);
  if (size < 0.995) return `${round(Math.round(km * 100) * 10, 0)} m`;
  return `${round(km, size < 9.95 ? 1 : 0)} km`;
}

export const degrees = (celsius) => `${round(celsius, 0).replace(/^-0$/, '0').replace('-', '\u2212')} °C`;

/** The place on the globe: "12° N, 40° W". */
export function position(latitude, longitude) {
  const one = (v, plus, minus) => { const n = Math.round(Math.abs(v)); return `${n}°${n === 0 || (n === 180) ? '' : ` ${v > 0 ? plus : minus}`}`; };
  return `${one(latitude, 'N', 'S')}, ${one(longitude, 'E', 'W')}`;
}

/** The value of a slider with its unit. Sliders round zero show which way they lean. */
export function sliderText({ min, unit }, value) {
  const sign = value < 0 ? '\u2212' : value > 0 && min < 0 ? '+' : '';
  return `${sign}${Math.abs(value)}${unit}`;
}
