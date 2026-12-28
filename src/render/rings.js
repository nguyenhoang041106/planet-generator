// Rings: a flat, thin disc of ice and dust above the equator.

export const RING_FROM = 1.42, RING_TO = 2.35;

export const RINGS = `
uniform float uRing;       // How dense the ring is; 0 for none.
uniform vec3 uRingColour;
uniform float uRingSeed;
float ringAt(float r) {
  if (uRing <= 0.0 || r < ${RING_FROM} || r > ${RING_TO}) return 0.0;
  float a = noiseAt(vec3(r * 7.0, uRingSeed, 0.3), 0.0).w, b = noiseAt(vec3(r * 31.0, uRingSeed + 2.0, 0.7), 0.0).w, c = noiseAt(vec3(r * 120.0, uRingSeed + 4.0, 0.1)).w;
  float edge = smoothstep(${RING_FROM}, ${RING_FROM + 0.05}, r) * smoothstep(${RING_TO}, ${RING_TO - 0.03}, r);
  return edge * clamp((0.62 + 0.8 * a + 0.5 * b + 0.3 * c) * uRing, 0.0, 0.96);
}
// The shadow that the ring throws on a place.
float underRing(vec3 p) {
  if (uRing <= 0.0 || abs(uSun.y) < 1e-4) return 1.0;
  float s = -p.y / uSun.y;
  if (s <= 0.0) return 1.0;
  return 1.0 - 0.85 * ringAt(length(p + uSun * s));
}
`;
