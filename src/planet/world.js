// Holds the planet on show. When a slider changes the ground, the new planet is
// made behind the old one, and takes its place once it covers the view.

import { Terrain } from './terrain.js';
import { Ground } from './ground.js';
import { createClimate } from './climate.js';
import { SLIDERS } from './settings.js';

const SHAPES = ['seed', ...SLIDERS.filter((s) => s.rebuild).map((s) => s.id)];
const sameShape = (a, b) => SHAPES.every((id) => a[id] === b[id]);
/** A new planet is shown after this long, even if some of it is still coarse. */
const PATIENCE = 700;

export class World {
  constructor(maker, drop) {
    this.maker = maker;
    this.drop = drop;
    this.current = null; this.next = null; this.later = null;
    this.count = 0;
    maker.onPatch = (planet, job) => planet.ground.put(job.face, job.level, job.i, job.j, job.patch);
  }

  /** Asks for a planet. Changes that do not touch the ground take effect at once. */
  show(settings) {
    const newest = this.next ?? this.current;
    if (newest && sameShape(newest.settings, settings)) {
      newest.settings = settings;
      if (this.current && sameShape(this.current.settings, settings)) this.current.settings = settings;
      this.later = null;
    } else if (this.next) this.later = settings; // One at a time: a dragged slider skips the values in between.
    else this.start(settings);
  }

  start(settings) {
    const terrain = new Terrain(settings);
    const planet = { id: ++this.count, settings, terrain, climate: createClimate(settings), ground: new Ground(terrain), since: null };
    planet.ground.onDrop = this.drop;
    this.maker.setPlanet(planet);
    if (this.current) this.next = planet; else this.current = planet;
    this.later = null;
  }

  /** The patches to draw for a view. Starts on missing ones, and changes planets when it is time. */
  frame(look, cell, now) {
    const { next } = this;
    let missing;
    if (next) {
      const time = now();
      next.since ??= time;
      const seen = next.ground.select({ ...look, cell });
      const whole = seen.draw.length > 0 && !seen.want.some((w) => w.level < 2);
      if (seen.want.length === 0 || (whole && time - next.since > PATIENCE)) {
        for (const patch of this.current.ground.patches.values()) this.drop(patch);
        this.current = next;
        this.next = null;
        if (this.later) this.start(this.later);
      } else missing = seen.want;
    }
    const { draw, want } = this.current.ground.select({ ...look, cell });
    this.maker.work(missing ?? (this.next ? [] : want), now);
    this.current.ground.tidy();
    /** How many patches are still to come: 0 when the picture is finished. */
    this.missing = (missing ?? want).length + (this.later || this.next ? 1 : 0);
    return draw;
  }

  /** Makes all the ground again, after the graphics card has lost it. */
  forget() {
    const settings = this.settings;
    this.current = this.next = this.later = null;
    this.start(settings);
  }

  get settings() { return (this.later ?? this.next?.settings ?? this.current?.settings); }
}
