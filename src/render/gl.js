// Thin helpers over WebGL2.

function compile(gl, type, source, name) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    throw new Error(`${name}: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\n';

/** A program with its uniforms by name: `program.u.name` is a place, or undefined if the shader does not use it. */
export function createProgram(gl, name, vertex, fragment, attributes = []) {
  const program = gl.createProgram();
  const v = compile(gl, gl.VERTEX_SHADER, HEAD + vertex, `${name} vertex`);
  const f = compile(gl, gl.FRAGMENT_SHADER, HEAD + fragment, `${name} fragment`);
  gl.attachShader(program, v);
  gl.attachShader(program, f);
  attributes.forEach((a, i) => gl.bindAttribLocation(program, i, a));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getProgramInfoLog(program)}`);
  gl.deleteShader(v);
  gl.deleteShader(f);
  const u = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) ?? 0;
  for (let i = 0; i < count; i++) {
    const { name: id } = gl.getActiveUniform(program, i);
    u[id.replace(/\[0\]$/, '')] = gl.getUniformLocation(program, id);
  }
  return { program, u };
}

/** Sets uniforms: numbers, or arrays of 2, 3 or 4. Longer ones are a matrix if the name starts with m, or else a list of vectors. Textures are bound to units in order. */
export function setUniforms(gl, { u }, values, textures = {}) {
  for (const [name, value] of Object.entries(values)) {
    const place = u[name];
    if (!place) continue;
    if (typeof value === 'number') gl.uniform1f(place, value);
    else if (value.length === 2) gl.uniform2fv(place, value);
    else if (value.length === 3) gl.uniform3fv(place, value);
    else if (value.length === 4) gl.uniform4fv(place, value);
    else if (name.startsWith('m')) gl.uniformMatrix3fv(place, false, value);
    else gl.uniform3fv(place, value);
  }
  let unit = 0;
  for (const [name, { target, texture }] of Object.entries(textures)) {
    if (!u[name]) continue;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, texture);
    gl.uniform1i(u[name], unit++);
  }
}

export function createTexture(gl, { width, height, format, layout, type, data = null, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE }) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, format, width, height, 0, layout, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return { target: gl.TEXTURE_2D, texture };
}
