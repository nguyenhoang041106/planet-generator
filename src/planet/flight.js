// Flying over the ground: by hand, or as a tour that finds its own way.

import { surface, keepClear, LOWEST, HIGHEST } from './camera.js';
import { addScaled, clamp, cross, dot, length, mix, normalize, rotate, scale, smoothstep, tangent } from '../core/math.js';

/** How far the horizon lies below level, seen from a distance r from the centre. */
export const dip = (r) => Math.acos(clamp(1 / r, 0, 1));

function poseOf(under, r, heading, look, roll = 0) {
  const pitch = clamp(look - dip(r), -1.55, 1.55), c = Math.cos(pitch), s = Math.sin(pitch);
  const forward = addScaled(scale(heading, c), under, s);
  const up = rotate(addScaled(scale(under, c), heading, -s), forward, roll);
  return { position: scale(under, r), forward, up };
}

/** The place, direction and height to start flying from. */
function start(pose, terrain, most) {
  const r = length(pose.position), under = scale(pose.position, 1 / r);
  const ground = surface(terrain, under);
  return { under, heading: tangent(addScaled(pose.forward, pose.up, 0.3), under), r: 1 + ground + clamp(r - 1 - ground, 0.004, most) };
}

/** Flying by hand. `look` is the angle up from the horizon. */
export class Flight {
  constructor(pose, terrain, most = 0.05) {
    Object.assign(this, start(pose, terrain, most));
    this.look = -0.12;
    this.gear = 1;
    this.speed = [0, 0, 0]; // Forward, right and up, in planet radii a second.
  }

  altitude(terrain) { return this.r - 1 - surface(terrain, this.under); }

  /** Looks round: angles to the right and up. */
  turn(right, up) {
    this.heading = tangent(rotate(this.heading, this.under, -right), this.under);
    this.look = clamp(this.look + up, -1.5, 1.5);
  }

  shift(factor) { this.gear = clamp(this.gear * factor, 0.1, 10); }

  /** `hold`: { forward, right, up, turn, tip } from -1 to 1, and `fast`. */
  step(dt, hold, terrain) {
    const altitude = this.altitude(terrain);
    // The higher, the faster, so that the ground always seems to pass at the same pace.
    const full = clamp(0.8 * altitude, 0.0025, 1.5) * this.gear * (hold.fast ? 3.5 : 1);
    const ease = 1 - Math.exp(-dt * 4);
    [hold.forward, hold.right, hold.up].forEach((v, i) => { this.speed[i] += ((v ?? 0) * full - this.speed[i]) * ease; });
    this.turn((hold.turn ?? 0) * dt * 1.1, (hold.tip ?? 0) * dt * 0.8);
    const [ahead, aside, rise] = this.speed;
    const over = ahead * Math.cos(this.look), climb = rise + ahead * Math.sin(this.look);
    this.go(this.heading, over * dt / this.r);
    this.go(cross(this.heading, this.under), aside * dt / this.r);
    this.r = clamp(this.r + climb * dt, 0.5, 1 + HIGHEST);
    // Close to the ground it is pushed up gently, and never let through.
    const room = 0.0006, now = this.altitude(terrain);
    if (now < room) this.r += Math.max(LOWEST - now, (room - now) * (1 - Math.exp(-dt * 6)));
  }

  go(way, angle) {
    if (angle === 0) return;
    const axis = cross(this.under, way);
    this.under = normalize(rotate(this.under, axis, angle));
    this.heading = tangent(rotate(this.heading, axis, angle), this.under);
  }

  pose() { return poseOf(this.under, this.r, this.heading, this.look); }
}

/** A flight that steers itself: along coasts and over mountains, in daylight. */
export class Tour {
  constructor(pose, terrain, pace = 1) {
    Object.assign(this, start(pose, terrain, 0.03));
    this.pace = pace;
    this.time = 0; this.until = 0;
    this.bend = 0; this.wish = 0; this.climb = 0;
  }

  /** How worth seeing the land is that lies this way. */
  worth(terrain, heading, sun) {
    const axis = cross(this.under, heading);
    let sum = 0, last = surface(terrain, this.under);
    for (let i = 1; i <= 8; i++) {
      const p = rotate(this.under, axis, i * 0.035), h = surface(terrain, p);
      sum += Math.min(Math.abs(h - last) * 60, 0.5) + (h > 0 ? 0.12 : 0) + (h > 0 !== last > 0 ? 0.25 : 0);
      last = h;
    }
    const far = rotate(this.under, axis, 0.4);
    // Not into the night, and not for long over the ice of the poles.
    return sum + 5 * smoothstep(-0.1, 0.45, dot(far, sun)) - 2.5 * smoothstep(0.55, 0.95, Math.abs(far[1]));
  }

  step(dt, terrain, sun) {
    this.time += dt;
    if (this.time >= this.until) {
      this.until = this.time + 2.5;
      let best = -Infinity;
      for (const angle of [0, -0.25, 0.25, -0.6, 0.6, -1.1, 1.1]) {
        const value = this.worth(terrain, rotate(this.heading, this.under, -angle), sun) - Math.abs(angle) * 0.35;
        if (value > best) { best = value; this.wish = angle; }
      }
      this.wish = clamp(this.wish * 0.25, -0.16, 0.16);
    }
    this.bend += (this.wish - this.bend) * (1 - Math.exp(-dt * 0.7));
    this.heading = tangent(rotate(this.heading, this.under, -this.bend * dt), this.under);
    const pace = this.pace * 0.012;
    const axis = cross(this.under, this.heading);
    this.under = normalize(rotate(this.under, axis, pace * dt));
    this.heading = tangent(rotate(this.heading, axis, pace * dt), this.under);

    // Over the highest ground of the next stretch, now lower, now higher.
    const cruise = mix(0.0028, 0.0075, 0.5 - 0.5 * Math.cos(this.time * 0.09));
    let most = -Infinity;
    for (let i = 0; i <= 6; i++) most = Math.max(most, surface(terrain, rotate(this.under, axis, i * pace * 0.8)));
    const want = 1 + most + cruise, wanted = clamp((want - this.r) * 0.6, -0.01 * this.pace, 0.02 * this.pace);
    this.climb += (wanted - this.climb) * (1 - Math.exp(-dt * 1.5));
    this.r += this.climb * dt;
    const least = 1 + surface(terrain, this.under) + LOWEST * 4;
    if (this.r < least) { this.r = least; this.climb = Math.max(this.climb, 0); }
  }

  pose() { return poseOf(this.under, this.r, this.heading, -0.16, -this.bend * 1.6); }
}

/** Glides from one camera to the next. */
export class Blend {
  constructor(from, seconds) { this.from = from; this.seconds = seconds; this.time = 0; }
  get done() { return this.time >= this.seconds; }

  /** The camera on its way to `to`. */
  step(dt, to, terrain) {
    this.time = Math.min(this.time + dt, this.seconds);
    const t = smoothstep(0, 1, this.time / this.seconds);
    if (t >= 1) return to;
    const a = length(this.from.position), b = length(to.position);
    const floor = 1 + (terrain.hasSea ? 0 : Math.min(0, terrain.lowest)), height = (r) => Math.max(r - floor, 1e-4);
    const r = floor + height(a) ** (1 - t) * height(b) ** t;
    const way = (p, q) => { const v = p.map((x, i) => mix(x, q[i], t)); return length(v) > 0.05 ? normalize(v) : t < 0.5 ? p : q; };
    const forward = way(this.from.forward, to.forward);
    const up = tangent(way(this.from.up, to.up), forward);
    return { position: keepClear(terrain, scale(way(scale(this.from.position, 1 / a), scale(to.position, 1 / b)), r)), forward, up };
  }
}
