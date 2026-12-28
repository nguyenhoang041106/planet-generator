// The running program: one planet, one camera, one picture after another.

import { Orbit, lookFrom, surface } from '../planet/camera.js';
import { World } from '../planet/world.js';
import { Maker } from '../planet/maker.js';
import { Renderer } from '../render/renderer.js';
import { sunAt } from '../planet/sun.js';
import { lookOf } from '../render/palette.js';
import { listenToPointers } from './input.js';
import { normalize } from '../core/math.js';

const TURN = 0.006; // Radians for one pixel of turning.

export class App {
  /** `page`: { canvas, startWorker, cores, ratio() }. */
  constructor(page, settings) {
    this.page = page;
    this.canvas = page.canvas;
    const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL2');
    this.renderer = new Renderer(gl);
    this.maker = new Maker(page.startWorker, Math.max(1, Math.min(4, page.cores - 1)));
    this.world = new World(this.maker, (patch) => this.renderer.drop(patch));
    this.orbit = new Orbit();
    this.world.show(settings);
    listenToPointers(this.canvas, {
      press: () => { this.orbit.drift = [0, 0]; },
      drag: (dx, dy) => this.orbit.drag(dx, dy, this.pixel),
      glide: (speed) => { this.orbit.drift = speed; },
      turn: (dx, dy) => { this.orbit.spin(dx * TURN); this.orbit.leanBy(-dy * TURN); },
      zoom: (factor) => this.orbit.zoom(factor),
      spin: (angle) => this.orbit.spin(angle),
    });
    this.hour = 14;
    this.last = 0;
  }

  /** Draws one picture. `time` is in milliseconds. */
  frame(time) {
    const dt = Math.min(0.1, Math.max(0, (time - this.last) / 1000));
    this.last = time;
    const { canvas, orbit, world } = this;
    const ratio = Math.min(2, this.page.ratio());
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio)), height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    orbit.step(dt, this.pixel ?? 0.001);
    const { terrain } = world.current;
    const pose = orbit.pose(terrain);
    const look = lookFrom(pose, width, height, surface(terrain, normalize(pose.position)), terrain);
    this.pixel = look.pixel * ratio; // The angle of one pixel of the page.
    const patches = world.frame(look, 6, () => performance.now());
    this.renderer.draw({ look, patches, sun: sunAt(this.hour, world.current.settings.tilt), planet: lookOf(world.current.settings), time: time / 1000, width, height });
  }
}
