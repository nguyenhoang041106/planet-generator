// Draws the planet with WebGL2.

import { createProgram, setUniforms, createTexture } from './gl.js';
import { GROUND_VERTEX, GROUND_FRAGMENT, WHOLE_VERTEX, SKY_FRAGMENT, EDGE_FRAGMENT, GRAIN, WAVES, ICE, CRUST } from './shaders.js';
import { createNoiseTexture, noiseOrigin } from './noise3d.js';
import { cloudLimit, cloudOrigins } from './clouds.js';
import { makeStars, STARS, STAR_VERTEX, STAR_FRAGMENT } from './stars.js';
import { paintTable, TABLE_SIZE } from '../planet/biomes.js';
import { patchTriangles, STRIDE } from '../planet/patch.js';
import { sub, mix, smoothstep } from '../core/math.js';

const POINT = ['aPlace', 'aHeight', 'aSlope', 'aClimate'];

/** Eyes and cameras open up in the dark: near the ground at night everything is shown brighter. */
function brightness(look, sun) {
  const high = look.distance - 1, noon = look.position[0] * sun[0] + look.position[1] * sun[1] + look.position[2] * sun[2];
  const night = smoothstep(0.02, -0.25, noon / look.distance) * smoothstep(0.6, 0.05, high);
  return mix(1.35, 1, smoothstep(0.05, 1, high)) * (1 + 5 * night);
}

export class Renderer {
  constructor(gl) {
    this.gl = gl;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float pictures');
    this.ground = createProgram(gl, 'ground', GROUND_VERTEX, GROUND_FRAGMENT, POINT);
    this.sky = createProgram(gl, 'sky', WHOLE_VERTEX, SKY_FRAGMENT);
    this.edge = createProgram(gl, 'edge', WHOLE_VERTEX, EDGE_FRAGMENT);
    this.star = createProgram(gl, 'stars', STAR_VERTEX, STAR_FRAGMENT, ['aWay', 'aBright', 'aTint']);
    this.noise = createNoiseTexture(gl);
    this.empty = gl.createVertexArray();
    const list = patchTriangles();
    this.count = list.length;
    this.triangles = gl.createBuffer();
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.triangles);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.STATIC_DRAW);
    this.width = 0; this.height = 0;
  }

  /** Moves a patch to the graphics card; its numbers are not needed here any more. */
  upload(patch) {
    const { gl } = this;
    patch.points = gl.createBuffer();
    patch.array = gl.createVertexArray();
    gl.bindVertexArray(patch.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, patch.points);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(patch.buffer), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, STRIDE, 12);
    gl.vertexAttribPointer(2, 3, gl.SHORT, true, STRIDE, 16);
    gl.vertexAttribPointer(3, 2, gl.UNSIGNED_BYTE, true, STRIDE, 22);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.triangles);
    gl.bindVertexArray(null);
    patch.buffer = null;
  }

  drop(patch) {
    if (patch.points === undefined) return;
    this.gl.deleteBuffer(patch.points);
    this.gl.deleteVertexArray(patch.array);
  }

  /** The colours of the landscapes, painted again when the planet is of another kind. */
  biomes(table) {
    if (this.table !== table) {
      const { gl } = this;
      if (this.colours) gl.deleteTexture(this.colours.texture);
      this.colours = createTexture(gl, { width: TABLE_SIZE, height: TABLE_SIZE, format: gl.RGBA8, layout: gl.RGBA, type: gl.UNSIGNED_BYTE, data: paintTable(table) });
      this.table = table;
    }
    return this.colours;
  }

  /** The stars of a seed. */
  stars(seed) {
    if (this.starSeed === seed) return;
    const { gl } = this, { list, pole } = makeStars(seed);
    this.starSeed = seed; this.pole = pole;
    if (!this.starArray) {
      this.starArray = gl.createVertexArray();
      this.starPoints = gl.createBuffer();
    }
    gl.bindVertexArray(this.starArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starPoints);
    gl.bufferData(gl.ARRAY_BUFFER, list, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 28, 12);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 28, 16);
    for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
    gl.bindVertexArray(null);
  }

  /** Makes the pictures that the steps in between are drawn to. */
  resize(width, height) {
    const { gl } = this;
    for (const t of [this.scene, this.depth, this.picture]) if (t) gl.deleteTexture(t.texture);
    for (const f of [this.sceneTarget, this.pictureTarget]) if (f) gl.deleteFramebuffer(f);
    this.scene = createTexture(gl, { width, height, format: gl.RGBA16F, layout: gl.RGBA, type: gl.HALF_FLOAT, filter: gl.NEAREST });
    this.depth = createTexture(gl, { width, height, format: gl.DEPTH_COMPONENT24, layout: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.NEAREST });
    this.picture = createTexture(gl, { width, height, format: gl.RGBA8, layout: gl.RGBA, type: gl.UNSIGNED_BYTE });
    const target = (colour, depth) => {
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour.texture, 0);
      if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.texture, 0);
      return f;
    };
    this.sceneTarget = target(this.scene, this.depth);
    this.pictureTarget = target(this.picture);
    this.width = width; this.height = height;
  }

  /**
   * One picture. planet: what the look of this planet needs, see palette.js.
   * width and height are those of the picture inside; outWidth and outHeight those of the canvas.
   */
  draw({ look, patches, sun, planet, time = 0, steps = 16, skyTurn = [1, 0, 0, 0, 1, 0, 0, 0, 1], dot = 1, stars = 1, width, height, outWidth = width, outHeight = height }) {
    const { gl } = this;
    if (this.width !== width || this.height !== height) this.resize(width, height);
    const eye = look.position, { air } = planet;
    const lens = { uEye: eye, uRight: look.right, uUp: look.up, uForward: look.forward, uLens: [look.wide, look.tall, look.near, look.far] };
    const sky = { uSun: sun, uScatterAir: air.scatterAir, uLoseAir: air.loseAir, uScatterHaze: air.scatterHaze, uLoseHaze: air.loseHaze };

    const same = { uSea: planet.hasSea ? 1 : 0, uLava: planet.lava, uShift: planet.shift, uTime: time,
      uCloud: cloudOrigins(eye, time, planet.cloudShift), uCloudLimit: cloudLimit(planet.cloud), uRing: planet.ring, uRingColour: planet.ringColour, uRingSeed: planet.ringSeed,
    };
    this.biomes(planet.biomes);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneTarget);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.ground.program);
    setUniforms(gl, this.ground, {
      ...lens, ...sky, ...same, uGrain: GRAIN.flatMap((f) => noiseOrigin(eye, f)), uRock: planet.rock, uSand: planet.sand, uLights: planet.lights, uAirless: air.amount > 0 ? 0 : 1,
    }, { uNoise: this.noise, uBiomes: this.colours });
    for (const patch of patches) {
      if (patch.points === undefined) this.upload(patch);
      gl.uniform3fv(this.ground.u.uOrigin, sub(patch.origin, eye));
      gl.bindVertexArray(patch.array);
      gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    }
    if (stars) {
      this.stars(planet.seed);
      gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.star.program);
      setUniforms(gl, this.star, { ...lens, mSky: skyTurn, uDot: dot });
      gl.bindVertexArray(this.starArray);
      gl.drawArrays(gl.POINTS, 0, STARS);
      gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.depthMask(true);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.empty);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pictureTarget);
    gl.useProgram(this.sky.program);
    setUniforms(gl, this.sky, {
      ...lens, ...sky, ...same, uEyeSea: (look.distance - 1) * (look.distance + 1),
      uIce: noiseOrigin(eye, ICE), uCrust: CRUST.flatMap((f) => noiseOrigin(eye, f)),
      uTake: planet.water.take, uDeep: planet.water.deep, uWave: WAVES.flatMap((f) => noiseOrigin(eye, f)), mSky: skyTurn, uStars: stars, uPole: this.pole ?? [0, 1, 0], uCloudColour: planet.cloudColour, uExposure: planet.exposure * brightness(look, sun),
    }, { uScene: this.scene, uDepth: this.depth, uNoise: this.noise });
    gl.uniform1i(this.sky.u.uSteps, steps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, outWidth, outHeight);
    gl.useProgram(this.edge.program);
    setUniforms(gl, this.edge, { uPixel: [1 / width, 1 / height] }, { uPicture: this.picture });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}
