// Chooses which patches to draw. Near the camera the ground is split finely, far
// away coarsely, so that every triangle covers a few pixels at most. Patches that
// are still being made are covered by their larger parent.

import { patchKey, patchPlace, cellSize, DEEPEST } from './patch.js';
import { dot, length, scale, clamp } from '../core/math.js';

export class Ground {
  /** `terrain` gives the lowest and highest ground; `limit` is how many patches to keep. */
  constructor(terrain, limit = 1400) {
    this.terrain = terrain;
    this.limit = limit;
    this.patches = new Map();
    this.waiting = new Set();
    this.places = new Map();
    this.frame = 0;
    this.onDrop = () => {};
  }

  /** Takes in a finished patch. */
  put(face, level, i, j, patch) {
    const key = patchKey(face, level, i, j);
    this.waiting.delete(key);
    this.patches.set(key, { ...patch, key, level, used: this.frame });
  }

  place(key, face, level, i, j) {
    let place = this.places.get(key);
    if (!place) {
      if (this.places.size > 20000) this.places.clear();
      this.places.set(key, place = patchPlace(face, level, i, j));
    }
    return place;
  }

  /**
   * view: { position, forward, planes, pixel, cell }. planes are the inward normals
   * of the four sides of the picture, or null to look everywhere. pixel is the angle
   * of one pixel, and cell the wanted size of a square of the ground in pixels.
   * Returns { draw, want }: patches to draw now, and missing ones, most urgent first.
   */
  select(view) {
    this.frame++;
    const draw = [], want = [];
    const { terrain } = this;
    const far = length(view.position), up = scale(view.position, 1 / far);
    // The ball that hides what is behind it: the sea, or else the lowest ground.
    const hides = terrain.hasSea ? 1 : 1 + terrain.lowest;
    const camera = { ...view, far, up, hides, horizon: Math.acos(clamp(hides / far, -1, 1)) };
    for (let face = 0; face < 6; face++) this.visit(camera, face, 0, 0, 0, terrain.lowest, terrain.highest, draw, want);
    want.sort((a, b) => a.level - b.level || b.size - a.size);
    return { draw, want };
  }

  /** Draws a patch or its parts. Gives false if there is nothing to draw it with yet. */
  visit(camera, face, level, i, j, low, high, draw, want) {
    const key = patchKey(face, level, i, j);
    const patch = this.patches.get(key);
    const place = this.place(key, face, level, i, j);
    if (patch) { low = patch.low; high = patch.high; patch.used = this.frame; }

    const middle = 1 + (low + high) / 2;
    const reach = place.reach * (1 + high) + (high - low) / 2 + cellSize(level) * 2;
    const x = place.centre[0] * middle - camera.position[0], y = place.centre[1] * middle - camera.position[1], z = place.centre[2] * middle - camera.position[2];
    const away = Math.sqrt(x * x + y * y + z * z);
    const seen = this.visible(camera, place, x, y, z, reach, away, high);
    // The first two levels are always kept, so that a fast turn never shows a hole.
    if (!seen && level > 1) return true;

    const near = Math.max(away - reach, 1e-7);
    const size = cellSize(level) / near / camera.pixel;
    if (!patch) { want.push({ key, face, level, i, j, size }); return !seen; }
    if (level < DEEPEST && size > camera.cell) {
      const parts = [], missing = [];
      let whole = true;
      for (let c = 0; c < 4; c++) if (!this.visit(camera, face, level + 1, i * 2 + (c & 1), j * 2 + (c >> 1), low, high, parts, missing)) whole = false;
      for (const m of missing) want.push(m);
      if (whole) { for (const q of parts) draw.push(q); return true; }
    } else if (level === 0) {
      for (let c = 0; c < 4; c++) if (!this.patches.has(patchKey(face, 1, c & 1, c >> 1))) want.push({ key: patchKey(face, 1, c & 1, c >> 1), face, level: 1, i: c & 1, j: c >> 1, size: 0 });
    }
    if (seen) draw.push(patch);
    return true;
  }

  visible(camera, place, x, y, z, reach, away, high) {
    if (away <= reach) return true;
    // Behind the edge of the ball? Even the highest point of the patch would have to rise over it.
    const angle = Math.acos(clamp(dot(camera.up, place.centre), -1, 1)) - 2 * Math.asin(Math.min(1, place.reach / 2));
    const over = camera.horizon + Math.acos(clamp(camera.hides / (1 + Math.max(high, camera.hides - 1)), -1, 1));
    if (angle > over + 1e-6) return false;
    if (camera.planes) for (const n of camera.planes) if (n[0] * x + n[1] * y + n[2] * z < -reach) return false;
    return true;
  }

  /** Forgets the patches that were not looked at for longest, if there are too many. */
  tidy() {
    if (this.patches.size <= this.limit) return;
    const old = [...this.patches.values()].filter((p) => p.used < this.frame && p.level > 1).sort((a, b) => a.used - b.used || b.level - a.level);
    for (const p of old.slice(0, this.patches.size - this.limit)) { this.patches.delete(p.key); this.onDrop(p); }
  }
}
