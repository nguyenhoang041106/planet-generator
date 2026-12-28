// The stars: points at fixed places in the sky, the same for every visit to a planet.

import { createRandom, hashText } from '../core/random.js';
import { normalize, addScaled, scale, cross, tangent } from '../core/math.js';

export const STARS = 9000;

const COLOURS = [[1, 0.72, 0.5], [1, 0.86, 0.7], [1, 1, 0.96], [0.82, 0.9, 1], [0.66, 0.78, 1]];

/** Seven numbers for each star: direction, brightness, colour. Also the pole of the Milky Way. */
export function makeStars(seed) {
  const random = createRandom(hashText(`${seed}/stars`));
  const even = () => { const z = random() * 2 - 1, a = random() * 2 * Math.PI, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; };
  const pole = even(), side = tangent([0.3, 0.9, 0.1], pole), other = cross(pole, side);
  const list = new Float32Array(STARS * 7);
  for (let i = 0; i < STARS; i++) {
    let d = even();
    if (random() < 0.45) { // Nearly half of them lie along the band.
      const a = random() * 2 * Math.PI, off = (random() + random() + random() - 1.5) * 0.35;
      d = normalize(addScaled(addScaled(scale(side, Math.cos(a)), other, Math.sin(a)), pole, off));
    }
    // Ten times fainter means about six times as many.
    const bright = Math.min(9, 0.07 * (random() + 0.0003) ** -0.75);
    const tint = COLOURS[Math.floor(random() * COLOURS.length)];
    list.set([...d, bright, ...tint], i * 7);
  }
  return { list, pole };
}

export const STAR_VERTEX = `
in vec3 aWay; in float aBright; in vec3 aTint;
uniform mat3 mSky; // From the planet to the sky.
uniform vec3 uRight, uUp, uForward;
uniform vec4 uLens;
uniform float uDot;
out vec3 vLight;
void main() {
  vec3 d = aWay * mSky; // The other way round: from the sky to the planet.
  float z = dot(d, uForward), size = uDot * (1.6 + 1.1 * min(sqrt(aBright), 2.0));
  gl_Position = vec4(dot(d, uRight) / uLens.x, dot(d, uUp) / uLens.y, z, z);
  gl_PointSize = size;
  vLight = aTint * aBright * 5.0 / size;
}`;

export const STAR_FRAGMENT = `
in vec3 vLight;
out vec4 colour;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  colour = vec4(vLight * exp(-3.5 * dot(p, p)), 0.0);
}`;
