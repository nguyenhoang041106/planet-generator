// The ground is six square faces, folded round the ball. Each face can be split
// into four, again and again. A patch is one such square: a grid of points.

/** Squares along one side of a patch. */
export const CELLS = 32;
export const SIDE = CELLS + 1;
/** Deepest split. At this level two neighbouring points are about four metres apart. */
export const DEEPEST = 13;
/** Bytes for one point: place (3 floats), height (float), slope (3 short integers), climate (2 bytes). */
export const STRIDE = 24;

// Each face: the direction to its middle, and the two directions along its sides.
export const FACES = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];

/** The direction of a point on a face; u and v run from -1 to 1. Cells come out nearly equal in size. */
export function faceToBall(face, u, v, out = [0, 0, 0]) {
  const [n, a, b] = FACES[face];
  const x = n[0] + a[0] * u + b[0] * v, y = n[1] + a[1] * u + b[1] * v, z = n[2] + a[2] * u + b[2] * v;
  const x2 = x * x, y2 = y * y, z2 = z * z;
  out[0] = x * Math.sqrt(1 - y2 / 2 - z2 / 2 + y2 * z2 / 3);
  out[1] = y * Math.sqrt(1 - z2 / 2 - x2 / 2 + z2 * x2 / 3);
  out[2] = z * Math.sqrt(1 - x2 / 2 - y2 / 2 + x2 * y2 / 3);
  return out;
}

export const patchKey = (face, level, i, j) => `${face}/${level}/${i}/${j}`;

/** The size of one cell at a level, in planet radii, roughly. */
export const cellSize = (level) => Math.PI / 2 / CELLS / 2 ** level;

/** Where a patch lies: its middle on the ball, and how far its corners are from there. */
export function patchPlace(face, level, i, j) {
  const size = 2 / 2 ** level, u = -1 + i * size, v = -1 + j * size;
  const centre = faceToBall(face, u + size / 2, v + size / 2);
  let reach = 0;
  for (let c = 0; c < 4; c++) {
    const p = faceToBall(face, u + (c & 1) * size, v + (c >> 1) * size);
    reach = Math.max(reach, Math.hypot(p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]));
  }
  return { centre, reach };
}

const W = SIDE + 2;
const places = new Float64Array(W * W * 3), heights = new Float64Array(W * W);

/** The points in a patch: the grid, then a skirt hanging from its rim to hide gaps between levels. */
export const POINTS = SIDE * SIDE + 4 * SIDE;

/**
 * Works out one patch. `climate(x, y, z, height)` gives two numbers from 0 to 1,
 * warmth and rain. The result can be handed from a worker without copying.
 */
export function buildPatch(terrain, climate, face, level, i, j) {
  const size = 2 / 2 ** level, step = size / CELLS;
  const u0 = -1 + i * size, v0 = -1 + j * size;
  const finest = 0.5 / cellSize(level);
  const origin = faceToBall(face, u0 + size / 2, v0 + size / 2);
  const p = [0, 0, 0];

  // One extra row on every side, so that slopes at the rim match the neighbour's.
  let low = Infinity, high = -Infinity;
  for (let b = 0; b < W; b++) {
    for (let a = 0; a < W; a++) {
      const at = b * W + a;
      ballPoint(face, u0 + (a - 1) * step, v0 + (b - 1) * step, p);
      const h = terrain.height(p[0], p[1], p[2], finest);
      heights[at] = h;
      places[at * 3] = p[0] * (1 + h) - origin[0];
      places[at * 3 + 1] = p[1] * (1 + h) - origin[1];
      places[at * 3 + 2] = p[2] * (1 + h) - origin[2];
      if (a > 0 && b > 0 && a < W - 1 && b < W - 1) { low = Math.min(low, h); high = Math.max(high, h); }
    }
  }

  const buffer = new ArrayBuffer(POINTS * STRIDE);
  const floats = new Float32Array(buffer), slopes = new Int16Array(buffer), bytes = new Uint8Array(buffer);
  const skirt = cellSize(level) * 2 + (high - low) * 0.1;
  const put = (n, a, b, drop) => {
    const at = (b + 1) * W + a + 1, o = n * (STRIDE / 4), k = n * STRIDE;
    const x = places[at * 3], y = places[at * 3 + 1], z = places[at * 3 + 2], h = heights[at];
    const r = 1 + h, dx = (x + origin[0]) / r, dy = (y + origin[1]) / r, dz = (z + origin[2]) / r;
    floats[o] = x - dx * drop; floats[o + 1] = y - dy * drop; floats[o + 2] = z - dz * drop;
    floats[o + 3] = h;
    // The slope: at right angles to the lines between the points on either side.
    const l = (at - 1) * 3, e = (at + 1) * 3, s = (at - W) * 3, t = (at + W) * 3;
    const ax = places[e] - places[l], ay = places[e + 1] - places[l + 1], az = places[e + 2] - places[l + 2];
    const bx = places[t] - places[s], by = places[t + 1] - places[s + 1], bz = places[t + 2] - places[s + 2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const long = 32767 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    slopes[k / 2 + 8] = Math.round(nx * long); slopes[k / 2 + 9] = Math.round(ny * long); slopes[k / 2 + 10] = Math.round(nz * long);
    const [warmth, rain] = climate(dx, dy, dz, h);
    bytes[k + 22] = Math.round(warmth * 255); bytes[k + 23] = Math.round(rain * 255);
  };
  let n = 0;
  for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) put(n++, a, b, 0);
  for (let a = 0; a < SIDE; a++) put(n++, a, 0, skirt);
  for (let a = 0; a < SIDE; a++) put(n++, a, CELLS, skirt);
  for (let b = 0; b < SIDE; b++) put(n++, 0, b, skirt);
  for (let b = 0; b < SIDE; b++) put(n++, CELLS, b, skirt);
  return { buffer, origin, low, high };
}

// The extra row may lie past the edge of the face. There the folding formula no
// longer holds, so the point is taken round the corner onto the next face.
function ballPoint(face, u, v, out) {
  const over = Math.abs(u) > 1 ? (Math.abs(v) > 1 ? 3 : 1) : Math.abs(v) > 1 ? 2 : 0;
  if (over === 0) return faceToBall(face, u, v, out);
  const [n, a, b] = FACES[face];
  let du = u, dv = v, dn = 1;
  if (over & 1) { dn -= Math.abs(u) - 1; du = Math.sign(u); }
  if (over & 2) { dn -= Math.abs(v) - 1; dv = Math.sign(v); }
  const x = [0, 1, 2].map((k) => n[k] * dn + a[k] * du + b[k] * dv);
  const x2 = x[0] * x[0], y2 = x[1] * x[1], z2 = x[2] * x[2];
  out[0] = x[0] * Math.sqrt(1 - y2 / 2 - z2 / 2 + y2 * z2 / 3);
  out[1] = x[1] * Math.sqrt(1 - z2 / 2 - x2 / 2 + z2 * x2 / 3);
  out[2] = x[2] * Math.sqrt(1 - x2 / 2 - y2 / 2 + x2 * y2 / 3);
  return out;
}

/** The triangles, the same for every patch. */
export function patchTriangles() {
  const list = [];
  const quad = (a, b, c, d) => list.push(a, b, c, b, d, c);
  for (let b = 0; b < CELLS; b++) for (let a = 0; a < CELLS; a++) { const k = b * SIDE + a; quad(k, k + 1, k + SIDE, k + SIDE + 1); }
  const skirt = SIDE * SIDE, top = CELLS * SIDE;
  for (let a = 0; a < CELLS; a++) {
    quad(skirt + a, skirt + a + 1, a, a + 1);
    quad(top + a, top + a + 1, skirt + SIDE + a, skirt + SIDE + a + 1);
    quad(skirt + 2 * SIDE + a, a * SIDE, skirt + 2 * SIDE + a + 1, (a + 1) * SIDE);
    quad(a * SIDE + CELLS, skirt + 3 * SIDE + a, (a + 1) * SIDE + CELLS, skirt + 3 * SIDE + a + 1);
  }
  return new Uint16Array(list);
}
