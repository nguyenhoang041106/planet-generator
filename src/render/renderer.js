// Draws the planet with WebGL2.

import { createProgram, setUniforms } from './gl.js';
import { GROUND_VERTEX, GROUND_FRAGMENT } from './shaders.js';
import { patchTriangles, STRIDE } from '../planet/patch.js';
import { sub } from '../core/math.js';

const POINT = ['aPlace', 'aHeight', 'aSlope', 'aClimate'];

export class Renderer {
  constructor(gl) {
    this.gl = gl;
    this.ground = createProgram(gl, 'ground', GROUND_VERTEX, GROUND_FRAGMENT, POINT);
    const list = patchTriangles();
    this.count = list.length;
    this.triangles = gl.createBuffer();
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.triangles);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.STATIC_DRAW);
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
    this.gl.deleteBuffer(patch.points);
    this.gl.deleteVertexArray(patch.array);
  }

  draw({ look, patches, sun, width, height }) {
    const { gl } = this;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.ground.program);
    setUniforms(gl, this.ground, { uRight: look.right, uUp: look.up, uForward: look.forward, uLens: [look.wide, look.tall, look.near, look.far], uSun: sun });
    for (const patch of patches) {
      if (patch.points === undefined) this.upload(patch);
      gl.uniform3fv(this.ground.u.uOrigin, sub(patch.origin, look.position));
      gl.bindVertexArray(patch.array);
      gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }
}
