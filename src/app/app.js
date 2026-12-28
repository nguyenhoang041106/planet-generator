// The running program: one planet, one camera, one picture after another.
// Knows nothing about buttons; panel.js calls it and asks it what to show.

import { Orbit, lookFrom, surface } from '../planet/camera.js';
import { Flight, Tour, Blend } from '../planet/flight.js';
import { World } from '../planet/world.js';
import { Maker } from '../planet/maker.js';
import { withSliders, celsius } from '../planet/climate.js';
import { placeName } from '../planet/biomes.js';
import { RADIUS_KM } from '../planet/settings.js';
import { sunAt, skyTurn, localHour, hourFor, latitude, longitude } from '../planet/sun.js';
import { Renderer } from '../render/renderer.js';
import { lookOf } from '../render/palette.js';
import { listenToPointers } from './input.js';
import { Sharpness } from './sharpness.js';
import { length, normalize, scale } from '../core/math.js';

const TURN = 0.006; // Radians for one pixel of turning.
/** Real seconds in which a planet's day passes when the clock runs. */
export const DAY = 90;

export class App {
  /** `page`: { canvas, startWorker, cores, ratio() }. */
  constructor(page, settings) {
    this.page = page;
    this.canvas = page.canvas;
    this.start();
    this.maker = new Maker(page.startWorker, Math.max(1, Math.min(4, page.cores - 1)));
    this.world = new World(this.maker, (patch) => this.renderer.drop(patch));
    this.orbit = new Orbit();
    this.camera = this.orbit; // The one in use: this.orbit, a Flight or a Tour.
    this.mode = 'orbit';
    this.blend = null;
    this.hold = {}; // The keys and buttons held down, see Flight.step.
    this.sharpness = new Sharpness();
    this.hour = 14;
    this.running = false; // Whether the time of day moves on.
    this.last = null; this.clock = 0;
    this.onMode = () => {};
    this.onLost = () => {};
    this.waiting = null; // Who asked for a picture as a file.
    this.show(settings);
    this.listen();
  }

  start() {
    const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL2');
    this.renderer = new Renderer(gl);
  }

  listen() {
    const flying = (use) => { if (this.mode === 'tour') this.go('fly'); if (this.mode === 'fly') use(this.camera); };
    const look = (dx, dy) => flying((flight) => flight.turn(-dx * this.pixel * 1.4, dy * this.pixel * 1.4));
    listenToPointers(this.canvas, {
      press: () => { this.orbit.drift = [0, 0]; },
      drag: (dx, dy) => (this.mode === 'orbit' ? this.orbit.drag(dx, dy, this.pixel) : look(dx, dy)),
      glide: (speed) => { if (this.mode === 'orbit') this.orbit.drift = speed; },
      turn: (dx, dy) => { if (this.mode === 'orbit') { this.orbit.spin(dx * TURN); this.orbit.leanBy(-dy * TURN); } else look(dx, dy); },
      zoom: (factor) => (this.mode === 'orbit' ? this.orbit.zoom(factor) : flying((flight) => flight.shift(1 / factor))),
      spin: (angle) => { if (this.mode === 'orbit') this.orbit.spin(angle); },
    });
    this.canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); this.lost = true; this.onLost(true); });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.start();
      this.world.forget();
      this.lost = false;
      this.onLost(false);
    });
  }

  get settings() { return this.world.settings; }

  show(settings) { this.world.show(settings); }

  /** Changes to 'orbit', 'fly' or 'tour', gliding from the camera in use to the new one. */
  go(mode) {
    if (mode === this.mode) return;
    const { terrain } = this.world.current, from = this.pose ?? this.camera.pose(terrain);
    const hand = this.mode === 'tour' && mode === 'fly';
    if (mode === 'orbit') { this.orbit.take(this.camera.pose(terrain), terrain); this.orbit.goal = Math.max(this.orbit.goal, 0.35); this.camera = this.orbit; }
    else this.camera = mode === 'fly' ? new Flight(from, terrain) : new Tour(from, terrain);
    this.blend = new Blend(from, hand ? 0.8 : length(from.position) > 1.3 ? 3 : 1.6);
    this.mode = mode;
    this.onMode(mode);
  }

  /** Gives the next picture as a PNG file, drawn as sharp as it gets. `done` gets the file, or null. */
  snap(done) { this.waiting = done; }

  /** Lets go of every key, as when the window loses the keyboard. */
  letGo() { this.hold = {}; }

  /** Moves the camera with the keys in hand. */
  move(dt) {
    const { hold, camera, orbit } = this, { terrain } = this.world.current;
    if (this.mode === 'tour') {
      if (['forward', 'right', 'up', 'turn', 'tip'].some((k) => hold[k])) this.go('fly');
      else camera.step(dt, terrain, this.sun);
    }
    if (this.mode === 'fly') this.camera.step(dt, hold, terrain);
    if (this.mode === 'orbit') {
      const across = (hold.right ?? 0) + (hold.turn ?? 0), along = (hold.forward ?? 0) + (hold.tip ?? 0);
      const pace = (hold.fast ? 1400 : 550) * dt;
      if (across || along) orbit.drag(-across * pace, along * pace, this.pixel ?? 0.001);
      if (hold.up) orbit.zoom(Math.exp(hold.up * dt * 1.6));
      if (hold.roll) orbit.spin(hold.roll * dt * 1.2);
      orbit.step(dt, this.pixel ?? 0.001);
    }
  }

  /** Draws one picture. `time` is in milliseconds. */
  frame(time) {
    const passed = this.last === null ? 0 : Math.max(0, (time - this.last) / 1000);
    this.last = time;
    if (this.lost) return;
    const dt = Math.min(0.1, passed);
    this.clock += dt;
    if (this.running) this.hour = (this.hour + dt * 24 / DAY) % 24;
    const { canvas, world, sharpness } = this;
    this.sun = sunAt(this.hour, world.current.settings.tilt);
    sharpness.saw(passed * 1000, world.missing > 0);
    const ratio = Math.min(2, this.page.ratio());
    const outWidth = Math.max(1, Math.round(canvas.clientWidth * ratio)), outHeight = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== outWidth || canvas.height !== outHeight) { canvas.width = outWidth; canvas.height = outHeight; }
    const { part, steps, cell } = sharpness.at(outWidth, outHeight, this.waiting !== null);
    const width = Math.max(1, Math.round(outWidth * part)), height = Math.max(1, Math.round(outHeight * part));

    this.move(dt);
    const { terrain } = world.current;
    let pose = this.camera.pose(terrain);
    if (this.blend) {
      pose = this.blend.step(dt, pose, terrain);
      if (this.blend.done) this.blend = null;
    }
    this.pose = pose;
    const look = lookFrom(pose, width, height, surface(terrain, normalize(pose.position)), terrain);
    this.pixel = look.pixel * height / Math.max(1, canvas.clientHeight); // The angle of one pixel of the page.
    const patches = world.frame(look, cell, () => performance.now());
    const { settings } = world.current; // Asked again: the planet may just have changed.
    if (this.painted !== settings) { this.painted = settings; this.look = lookOf(settings); }
    this.renderer.draw({
      look, patches, sun: this.sun, skyTurn: skyTurn(this.hour), planet: this.look, time: this.clock, steps,
      width, height, outWidth, outHeight, dot: Math.max(0.7, height / 900),
    });
    if (this.waiting) {
      // Asked right after drawing: later the browser may already have cleared the picture.
      const done = this.waiting;
      this.waiting = null;
      canvas.toBlob(done, 'image/png');
    }
  }

  /** The place below the middle of the picture when looking from outside, or below the camera when flying. */
  get under() { return this.mode === 'orbit' ? this.orbit.under : normalize(this.pose?.position ?? [0, 0, 1]); }

  /** What to tell about the place that is being looked at. */
  here() {
    const { under } = this, { terrain, climate, settings } = this.world.current;
    const ground = terrain.height(...under), [warmth, rain] = withSliders(climate(...under, ground), settings);
    const over = terrain.hasSea ? Math.max(0, ground) : ground;
    return {
      name: placeName(this.look ?? lookOf(settings), ground, warmth, rain),
      ground: ground * RADIUS_KM, // Kilometres above the sea.
      altitude: Math.max(0, length(this.pose?.position ?? scale(under, 2)) - 1 - over) * RADIUS_KM,
      celsius: celsius(warmth), hour: localHour(under, this.hour), latitude: latitude(under), longitude: longitude(under),
    };
  }

  /** Makes it this hour at the place being looked at. */
  setLocalHour(hour) { this.hour = hourFor(this.under, hour); }
}
