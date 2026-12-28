// The programs that run on the graphics card. A picture is made in three steps:
// the ground with its own light, then sea and air over it, then smooth edges.

import { AIR } from './air.js';
import { NOISE } from './noise3d.js';

const LENS = `
uniform vec3 uEye;    // The camera, from the centre of the planet.
uniform vec3 uRight, uUp, uForward;
uniform vec4 uLens;   // wide, tall, near, far
`;

export const GROUND_VERTEX = `
in vec3 aPlace; in float aHeight; in vec3 aSlope; in vec2 aClimate;
uniform vec3 uOrigin; // The middle of the patch, seen from the camera.
uniform vec3 uRight, uUp, uForward;
uniform vec4 uLens;
out vec3 vPlace; out vec3 vSlope; out float vHeight; out vec2 vClimate;
void main() {
  vec3 p = uOrigin + aPlace;
  float z = dot(p, uForward);
  vPlace = p; vSlope = aSlope; vHeight = aHeight; vClimate = aClimate;
  float n = uLens.z, f = uLens.w;
  gl_Position = vec4(dot(p, uRight) / uLens.x, dot(p, uUp) / uLens.y, ((f + n) * z - 2.0 * f * n) / (f - n), z);
}`;

export const GROUND_FRAGMENT = `
in vec3 vPlace; in vec3 vSlope; in float vHeight; in vec2 vClimate;
uniform vec3 uEye;
${AIR}
${NOISE}
out vec4 colour;
void main() {
  vec3 p = uEye + vPlace, up = normalize(p), n = normalize(vSlope);
  // Slopes are drawn steeper than they are, more so from far away, or hills would hardly show.
  n = normalize(up * dot(n, up) + (n - up * dot(n, up)) * mix(1.25, 2.4, smoothstep(0.05, 1.0, length(vPlace))));
  vec3 c = vHeight < 0.0 ? vec3(0.32, 0.28, 0.2) : vec3(0.3, 0.27, 0.22);
  vec3 sun = sunThrough(p) * max(dot(n, uSun), 0.0);
  float day = smoothstep(-0.15, 0.4, dot(up, uSun));
  vec3 sky = (vec3(1.0) - exp(-uLoseAir * AIR_HEIGHT * 1.5)) * day * 0.4 * (0.7 + 0.3 * dot(n, up));
  colour = vec4(c * (sun * SUNLIGHT / PI + sky + 0.004), 1.0);
}`;

export const WHOLE_VERTEX = `
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(vAt, 0.0, 1.0);
}`;

export const SKY_FRAGMENT = `
in vec2 vAt;
${LENS}
uniform float uEyeSea;   // Eye distance squared, less one: exact even close to the water.
uniform sampler2D uScene, uDepth;
uniform vec3 uTake;      // How fast water swallows red, green and blue, per radius.
uniform vec3 uDeep;      // The colour that deep water throws back.
uniform float uSea;      // 1 with a sea, 0 without
uniform vec3 uWave[3];   // The eye in the noise block, for three sizes of waves.
uniform float uTime, uExposure;
uniform int uSteps;
${AIR}
${NOISE}
out vec4 colour;

const vec3 WAVES = vec3(900.0, 5200.0, 21000.0);

vec3 film(vec3 x) { // Bright light turns white softly, as on film.
  x *= uExposure;
  return pow(clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0), vec3(1.0 / 2.2));
}
float dots(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

vec3 skyLight(vec3 o, vec3 d) {
  vec2 air = ball(o, d, AIR_TOP);
  vec3 through;
  return scatter(o, d, max(air.x, 0.0), max(air.y, 0.0), 5, 0.5, 1.0, through);
}

vec3 water(vec3 d, float far, float depth, vec3 floorLight) {
  vec3 p = normalize(uEye + d * far), n = p;
  // Waves of three sizes. Those smaller than a pixel only make the water rougher.
  float pixel = far * uLens.y / 400.0, rough = 0.0;
  for (int i = 0; i < 3; i++) {
    float f = WAVES[i], seen = 1.0 - smoothstep(0.15, 0.6, pixel * f);
    float drift = uTime * (0.35 + 0.3 * float(i));
    vec3 q = uWave[i] + d * far * f;
    float tall = 0.055 - 0.008 * float(i);
    if (seen > 0.0) n -= tall * seen * (noiseAt(q + vec3(drift, 0.0, drift * 0.4)).xyz + noiseAt(q.yzx * 1.37 - vec3(0.0, drift, 0.0)).xyz) * 0.6;
    rough += (1.0 - seen) * tall * tall * 0.7;
  }
  n = normalize(n);
  if (dot(n, d) > -0.02) n = normalize(n - d * (dot(n, d) + 0.02));
  float facing = clamp(-dot(n, d), 0.0, 1.0);
  float mirror = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  vec3 sun = sunThrough(p) * SUNLIGHT;
  float high = dot(p, uSun);

  vec3 clear = exp(-uTake * depth * 1.6);
  vec3 body = floorLight * clear + uDeep * (1.0 - clear) * (sun * max(high, 0.0) + 0.12 * smoothstep(-0.12, 0.3, high));

  // The sun in the water: many small mirrors, spread by the waves.
  float a = 0.0035 + rough * 2.0;
  vec3 h = normalize(uSun - d);
  float nh = max(dot(n, h), 0.0), k = nh * nh * (a - 1.0) + 1.0;
  float spot = min(a / (PI * k * k), 60.0) * (0.02 + 0.98 * pow(1.0 - max(dot(h, uSun), 0.0), 5.0)) * 0.25 / max(facing, 0.15);
  vec3 r = reflect(d, n);
  r = normalize(r + p * max(0.0, 0.02 - dot(r, p)));
  return mix(body, skyLight(p * 1.0002, r), mirror) + sun * spot * smoothstep(-0.02, 0.06, high);
}

void main() {
  vec3 d = normalize(uForward + uRight * vAt.x * uLens.x + uUp * vAt.y * uLens.y);
  vec2 at = vAt * 0.5 + 0.5;
  vec3 light = texture(uScene, at).rgb;
  float z = texture(uDepth, at).r, far = 1e9;
  if (z < 1.0) far = 2.0 * uLens.z * uLens.w / (uLens.w + uLens.z - (z * 2.0 - 1.0) * (uLens.w - uLens.z)) / dot(d, uForward);

  float b = dot(uEye, d), q = b * b - uEyeSea;
  if (uSea > 0.0 && b < 0.0 && q > 0.0) {
    float hit = uEyeSea / (-b + sqrt(q));
    if (hit < far) {
      light = water(d, hit, min(far, -b + sqrt(q)) - hit, light);
      far = hit;
    }
  }
  bool open = far > 1e8;
  vec2 air = ball(uEye, d, AIR_TOP);
  if (air.y > 0.0) {
    float from = max(air.x, 0.0), to = min(air.y, far);
    bool inside = air.x < 0.0;
    vec3 through, glow = scatter(uEye, d, from, to, uSteps, dots(gl_FragCoord.xy) * 0.6 + 0.2, inside ? 1.0 : open ? 0.0 : -1.0, through);
    light = light * through + glow;
  }
  if (open) {
    // The sun itself, and the glare round it.
    float c = dot(d, uSun);
    vec3 through = air.y > 0.0 ? sunThrough(uEye) : vec3(1.0);
    if (air.x > 0.0 && air.y > 0.0) through = sunThrough(uEye + d * air.x);
    light += through * (smoothstep(0.99988, 0.99993, c) * 60.0 + 0.6 * pow(max(c, 0.0), 1800.0) + 0.05 * pow(max(c, 0.0), 90.0));
  }
  vec3 shown = film(light);
  colour = vec4(shown, dot(shown, vec3(0.3, 0.59, 0.11)));
}`;

// Edges: where brightness jumps, the picture is blurred a little along the edge.
export const EDGE_FRAGMENT = `
in vec2 vAt;
uniform sampler2D uPicture;
uniform vec2 uPixel;
out vec4 colour;
float dots(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec2 at = vAt * 0.5 + 0.5;
  vec4 m = texture(uPicture, at);
  float a = textureOffset(uPicture, at, ivec2(-1, 1)).a, b = textureOffset(uPicture, at, ivec2(1, 1)).a;
  float c = textureOffset(uPicture, at, ivec2(-1, -1)).a, e = textureOffset(uPicture, at, ivec2(1, -1)).a;
  float lo = min(m.a, min(min(a, b), min(c, e))), hi = max(m.a, max(max(a, b), max(c, e)));
  vec3 rgb = m.rgb;
  if (hi - lo > max(0.03, hi * 0.09)) {
    vec2 way = vec2((c + e) - (a + b), (a + c) - (b + e));
    float small = max((a + b + c + e) * 0.03125, 0.0078125);
    way = clamp(way / (min(abs(way.x), abs(way.y)) + small), -8.0, 8.0) * uPixel;
    vec3 near = 0.5 * (texture(uPicture, at - way / 6.0).rgb + texture(uPicture, at + way / 6.0).rgb);
    vec3 wide = near * 0.5 + 0.25 * (texture(uPicture, at - way * 0.5).rgb + texture(uPicture, at + way * 0.5).rgb);
    float w = dot(wide, vec3(0.3, 0.59, 0.11));
    rgb = w < lo || w > hi ? near : wide;
  }
  // Half a step of noise hides the bands that 256 shades would show in a dark sky.
  colour = vec4(rgb + (dots(gl_FragCoord.xy + 0.5) - 0.5) / 255.0, 1.0);
}`;
