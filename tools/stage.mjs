// Draws planets without a browser, for the tests and for pictures. The "gl"
// package runs WebGL2 through ANGLE, the library that Chrome uses for it too.

import createGL from 'gl';
import sharp from 'sharp';
import { Terrain } from '../src/planet/terrain.js';
import { buildPatch } from '../src/planet/patch.js';
import { createClimate } from '../src/planet/climate.js';
import { Ground } from '../src/planet/ground.js';
import { normalize } from '../src/core/math.js';
import { lookFrom } from '../src/planet/camera.js';
import { lookOf } from '../src/render/palette.js';
import { Renderer } from '../src/render/renderer.js';

export const openGL = (width, height) => createGL(width, height, { preserveDrawingBuffer: true, antialias: false }, { contextType: 'webgl2' });

export class Stage {
  constructor(width, height) {
    this.width = width; this.height = height;
    this.gl = openGL(width, height);
    this.renderer = new Renderer(this.gl);
  }

  setPlanet(settings) {
    this.settings = settings;
    this.terrain = new Terrain(settings);
    this.ground = new Ground(this.terrain, 1e9);
  }

  /** Draws the view of a pose with every patch it needs, and returns the pixels, top row first. */
  draw(pose, sun, { cell = 6, ...more } = {}) {
    const { width, height, terrain, ground } = this;
    const d = Math.hypot(...pose.position);
    const under = Math.max(terrain.hasSea ? 0 : -1, terrain.height(...pose.position.map((v) => v / d)));
    const look = lookFrom(pose, width, height, under, terrain);
    const climate = createClimate(this.settings);
    let picked;
    for (;;) {
      picked = ground.select({ ...look, cell });
      if (!picked.want.length) break;
      for (const w of picked.want) ground.put(w.face, w.level, w.i, w.j, buildPatch(terrain, climate, w.face, w.level, w.i, w.j));
    }
    this.patches = picked.draw.length;
    this.renderer.draw({ look, patches: picked.draw, sun: normalize(sun), planet: lookOf(this.settings), width, height, ...more });
    const { gl } = this;
    const error = gl.getError();
    if (error) throw new Error(`WebGL error ${error}`);
    const upside = new Uint8Array(width * height * 4), pixels = Buffer.alloc(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, upside);
    for (let y = 0; y < height; y++) pixels.set(upside.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
    return pixels;
  }
}

/** Puts several equal pictures into one file, `across` of them in a row. */
export async function sheet(file, pictures, width, height, across = pictures.length) {
  const down = Math.ceil(pictures.length / across);
  const parts = await Promise.all(pictures.map(async (p, i) => ({
    input: await sharp(p, { raw: { width, height, channels: 4 } }).removeAlpha().png().toBuffer(), left: (i % across) * width, top: Math.floor(i / across) * height,
  })));
  await sharp({ create: { width: across * width, height: down * height, channels: 3, background: '#000' } }).composite(parts).png().toFile(file);
}
