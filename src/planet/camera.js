// What the camera sees: where it is, which way it looks, and how it is turned
// into the numbers that the shaders need. Directions are unit vectors.

import { add, cross, dot, normalize, addScaled, scale, rotate, tangent, clamp, mix, smoothstep, length } from '../core/math.js';

/** Half the height of the picture, as a tangent: 45 degrees from top to bottom. */
export const FIELD = Math.tan(Math.PI / 8);

/**
 * pose: { position, forward, up }. Returns the pose with its right-hand side made
 * exact, the four sides of the picture, and the near and far limits of drawing.
 * `ground` is the height of the ground right under the camera.
 */
export function lookFrom(pose, width, height, ground, terrain) {
  const forward = normalize(pose.forward);
  const right = normalize(cross(forward, pose.up)), up = cross(right, forward);
  // On a tall, narrow screen the field is measured across, so the planet still fits.
  const aspect = width / height;
  const tall = aspect < 1 ? FIELD / Math.max(aspect, 0.55) : FIELD, wide = tall * aspect;
  const planes = [
    normalize(addScaled(right, forward, wide)), normalize(addScaled(scale(right, -1), forward, wide)),
    normalize(addScaled(up, forward, tall)), normalize(addScaled(scale(up, -1), forward, tall)),
  ];
  const far2 = dot(pose.position, pose.position), distance = Math.sqrt(far2);
  const clear = Math.max(distance - 1 - ground, 1e-6);
  const inner = 1 + Math.min(0, terrain.lowest), outer = 1 + Math.max(terrain.highest, 0);
  let near = Math.max(clear * 0.25, 2e-6);
  // Beside a steep cliff the picture must begin closer still, or one would look into the rock.
  const blocked = () => [-1, 0, 1].some((x) => [-1, 0, 1].some((y) => {
    const p = addScaled(pose.position, addScaled(addScaled(forward, right, x * wide), up, y * tall), near), r = length(p);
    return r < 1 + terrain.highest && r < 1 + terrain.height(p[0] / r, p[1] / r, p[2] / r);
  }));
  if (clear < 0.04) for (let i = 0; i < 6 && near > 2e-6 && blocked(); i++) near = Math.max(near / 2, 2e-6);
  const far = Math.sqrt(Math.max(0, far2 - inner * inner)) + Math.sqrt(outer * outer - inner * inner) + 0.01;
  return { position: pose.position, forward, right, up, wide, tall, planes, near, far, distance, clear, pixel: 2 * tall / height };
}

/** The height of what one would stand on: the ground, or the sea. */
export function surface(terrain, direction) {
  const h = terrain.height(direction[0], direction[1], direction[2]);
  return terrain.hasSea ? Math.max(0, h) : h;
}

export const LOWEST = 0.0002; // The camera stays this far above the ground: 120 metres.
export const HIGHEST = 14;

/** Lifts a place that is too close to the ground. */
export function keepClear(terrain, position, room = LOWEST) {
  const r = length(position), up = scale(position, 1 / r);
  const least = 1 + surface(terrain, up) + room;
  return r < least ? scale(up, least) : position;
}

/** Looking at the planet from outside: turn it by hand, come closer, lean back. */
export class Orbit {
  constructor() {
    this.under = normalize([0.55, 0.3, 0.8]); // The place in the middle of the picture.
    this.heading = tangent([0, 1, 0], this.under); // The direction that is up in the picture.
    this.altitude = 2.1; this.goal = 2.1;
    this.lean = 0;
    this.drift = [0, 0];
  }

  /** How far the camera leans from straight down. It leans by itself on the way to the ground. */
  get tilt() { return clamp((1 - smoothstep(-4.6, -0.3, Math.log(this.altitude))) * 1.15 + this.lean, 0, 1.45); }

  /** Moves the planet with the hand: dx and dy in pixels, `pixel` the angle of one. */
  drag(dx, dy, pixel) {
    const step = pixel * this.altitude / Math.max(0.35, Math.cos(this.tilt)) * 1;
    const across = pixel * this.altitude;
    this.under = normalize(rotate(this.under, this.heading, -clamp(dx * across, -0.5, 0.5)));
    this.heading = tangent(this.heading, this.under);
    const right = cross(this.heading, this.under), angle = -clamp(dy * step, -0.5, 0.5);
    this.under = normalize(rotate(this.under, right, angle));
    this.heading = tangent(rotate(this.heading, right, angle), this.under);
  }

  zoom(factor) { this.goal = clamp(this.goal * factor, 0.0008, HIGHEST); }
  spin(angle) { this.heading = tangent(rotate(this.heading, this.under, angle), this.under); }
  leanBy(angle) { const { tilt } = this; this.lean += clamp(tilt + angle, 0, 1.45) - tilt; }
  northUp() { this.heading = tangent([0, 1, 0], this.under); this.lean = 0; }

  /** Lets go of the planet while it is moving: it glides on for a moment. */
  step(dt, pixel) {
    this.altitude *= (this.goal / this.altitude) ** (1 - Math.exp(-dt * 9));
    const [x, y] = this.drift;
    if (x * x + y * y > 25) {
      this.drag(x * dt, y * dt, pixel);
      const slow = Math.exp(-dt * 3.2);
      this.drift = [x * slow, y * slow];
    } else this.drift = [0, 0];
  }

  pose(terrain) {
    const { under, heading, altitude, tilt } = this;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    const back = addScaled(scale(under, c), heading, -s);
    const ground = surface(terrain, under);
    const position = addScaled(scale(under, 1 + ground), back, altitude);
    return { position: keepClear(terrain, position), forward: scale(back, -1), up: addScaled(scale(heading, c), under, s) };
  }

  /** Takes over from another camera, over the same place. */
  take(pose, terrain) {
    const r = length(pose.position);
    this.under = scale(pose.position, 1 / r);
    this.heading = tangent(addScaled(pose.forward, pose.up, 0.3), this.under);
    this.goal = this.altitude = clamp(r - 1 - surface(terrain, this.under), 0.0008, HIGHEST);
    this.lean = 0; this.drift = [0, 0];
  }
}
