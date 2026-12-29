// The programs that run on the graphics card. A picture is made in three steps:
// the ground with its own light, then sea and air over it, then smooth edges.

import { AIR } from './air.js';
import { NOISE } from './noise3d.js';
import { CLOUDS } from './clouds.js';
import { RINGS } from './rings.js';

// How many waves of noise fit on one planet radius: water, the edge of the ice, lava.
export const WAVES = [900, 5200, 21000];
export const ICE = 14;
export const CRUST = [23, 170, 1300];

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

// The grain of the ground is read at these frequencies, from regions down to stones.
export const GRAIN = [9, 61, 420, 3300, 26000];

export const GROUND_FRAGMENT = `
in vec3 vPlace; in vec3 vSlope; in float vHeight; in vec2 vClimate;
uniform vec3 uEye;
uniform vec3 uGrain[5];       // The eye in the noise block, for each size of grain.
uniform sampler2D uBiomes;
uniform vec3 uRock, uSand;
uniform vec2 uShift;          // The temperature and rainfall sliders.
uniform float uLights, uLava, uSea, uTime, uAirless;
${AIR}
${NOISE}
${CLOUDS}
${RINGS}
out vec4 colour;

const float FREQUENCY[5] = float[5](${GRAIN.map((f) => f.toFixed(1)).join(', ')});
vec4 grain(int i) { return noiseAt(uGrain[i] + vPlace * FREQUENCY[i]); }

void main() {
  vec3 p = uEye + vPlace, up = normalize(p), flat_ = normalize(vSlope);
  float away = length(vPlace), km = vHeight * 600.0;
  vec4 g0 = grain(0), g1 = grain(1), g2 = grain(2), g3 = grain(3), g4 = grain(4);
  float mottle = g0.w * 0.25 + g1.w * 0.3 + g2.w * 0.25 + g3.w * 0.2;

  // Slopes are drawn steeper than they are, more so from far away, or hills would hardly show.
  float steep = length(flat_ - up * dot(flat_, up)) / max(dot(flat_, up), 0.05);
  vec3 lean = (flat_ - up * dot(flat_, up)) * mix(1.25, 2.4, smoothstep(0.05, 1.0, away));
  vec3 rough = g2.xyz * 0.035 * smoothstep(0.6, 0.02, away) + g3.xyz * 0.05 + g4.xyz * 0.06;

  vec2 climate = clamp(vClimate + uShift, 0.0, 1.0);
  vec4 table = texture(uBiomes, clamp(climate + vec2(0.05, 0.13) * mottle, 0.004, 0.996));
  vec3 c = table.rgb * table.rgb;
  float green = table.a;
  c *= 1.0 + mottle * 0.75;

  float land = smoothstep(0.0, 0.02, km);
  // Rock shows where it is steep, and on the heights.
  float bare = smoothstep(0.42, 0.75, steep + mottle * 0.25);
  bare = max(bare, 0.75 * smoothstep(3.7, 6.5, km + mottle * 2.0) * (1.0 - uLava));
  vec3 rock = uRock * (1.0 + 0.9 * mottle + 0.35 * g4.w);
  c = mix(c, rock, bare);
  // Snow lies where it is cold, though not on cliffs.
  float snow = smoothstep(0.215, 0.165, climate.x + mottle * 0.07) * smoothstep(1.1, 0.6, steep) * step(0.03, climate.y + (1.0 - uLava) * 0.5) * (1.0 - uLava);
  if (uAirless > 0.5) snow = 0.0;
  c = mix(c, vec3(0.76, 0.8, 0.85) * (1.0 + 0.15 * mottle), snow);
  // Beaches, and the floor of the sea.
  if (uSea > 0.5) {
    float shore = smoothstep(0.05, 0.012, km + mottle * 0.03) * smoothstep(0.35, 0.15, steep) * (1.0 - snow);
    c = mix(c, uSand * (1.0 + 0.4 * mottle), max(shore * smoothstep(0.12, 0.25, climate.x), 1.0 - land));
    if (km < 0.0) { c *= mix(0.8, 1.0, exp(km * 2.0)); green = 0.0; }
  }

  vec3 n = normalize(up * dot(flat_, up) + lean - rough * (0.4 + 1.2 * bare) * (1.0 - 0.6 * snow));
  float high = dot(up, uSun);
  // A hillside facing the sun is still dark once the sun has set for the place itself.
  vec3 sun = sunThrough(p) * max(dot(n, uSun), 0.0) * smoothstep(-0.06, 0.03, high) * underClouds(vPlace, p) * underRing(p);
  float day = dayAt(p);
  vec3 sky = skyAbove(day) * (0.65 + 0.35 * dot(n, up));
  vec3 night = vec3(0.0022, 0.0028, 0.0042);
  vec3 light = c * (sun * SUNLIGHT / PI + sky + night);

  // Towns, brightest along the coasts of mild, green country, switched on at dusk.
  if (uLights > 0.0 && km > 0.0) {
    float dark = smoothstep(0.05, -0.12, high);
    float live = smoothstep(0.3, 0.45, climate.x) * smoothstep(0.05, 0.4, green) * (1.0 - snow) * (1.0 - bare) * (0.7 + 0.35 * exp(-km * 3.0));
    float region = smoothstep(0.62 - uLights * 0.6, 1.0 - uLights * 0.4, live * 0.55 + g0.w * 0.35 + g1.w * 0.55);
    // From space a town is a glow. Closer by it falls apart into main roads, then streets, then single lamps.
    float roads = 1.0 - smoothstep(0.02, 0.09, abs(g2.w)), streets = 1.0 - smoothstep(0.03, 0.1, abs(g3.w)), lamps = 3.0 * smoothstep(0.12, 0.4, g4.w);
    float net = mix(0.24 + 0.4 * g2.w + 0.3 * g1.w, 0.012 + 0.9 * roads, smoothstep(0.5, 0.1, away));
    net = mix(net, 0.001 + max(0.5 * roads, 0.3 * streets) * mix(1.0, lamps, smoothstep(0.014, 0.005, away)), smoothstep(0.07, 0.02, away));
    light += vec3(1.0, 0.62, 0.28) * dark * region * max(net, 0.0) * 1.3;
  }
  // On lava planets the low ground is cracked open.
  if (uLava > 0.0) {
    float crack = pow(1.0 - min(1.0, abs(g1.w + 0.5 * g2.w + 0.25 * g3.w) * 3.0), 6.0) * smoothstep(1.6, 0.1, km + g0.w);
    light += vec3(2.2, 0.42, 0.04) * crack * (0.7 + 0.3 * sin(uTime * 0.4 + g0.w * 9.0));
  }
  colour = vec4(light, 1.0);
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
uniform vec3 uIce;       // The eye in the noise block for the edge of the sea ice.
uniform vec3 uCrust[3];  // The same for the crust on a sea of lava.
uniform vec2 uShift;
uniform float uLava;
uniform float uTime, uExposure;
uniform int uSteps;
uniform vec3 uCloudColour;
uniform vec3 uPole;     // The pole of the Milky Way, in the sky.
uniform float uStars;    // 0 leaves the Milky Way out.
uniform mat3 mSky;
${AIR}
${NOISE}
${CLOUDS}
${RINGS}
out vec4 colour;

const vec3 WAVES = vec3(${WAVES.map((f) => f.toFixed(1)).join(', ')});

vec3 film(vec3 x) { // Bright light turns white softly, as on film.
  x *= uExposure;
  return pow(clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0), vec3(1.0 / 2.2));
}
float dots(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

const vec3 NIGHT = vec3(0.0016, 0.0024, 0.0036); // What the air glows with by itself.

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
  vec3 sun = sunThrough(p) * SUNLIGHT * underClouds(d * far, p) * underRing(p);
  float high = dot(p, uSun);

  vec3 clear = exp(-uTake * depth * 1.6);
  vec3 body = floorLight * clear + uDeep * (1.0 - clear) * (sun * max(high, 0.0) + 0.12 * smoothstep(-0.12, 0.3, high) + NIGHT * 1.5);

  // The sun in the water: many small mirrors, spread by the waves.
  float a = 0.0035 + rough * 2.0;
  vec3 h = normalize(uSun - d + n * 1e-4); // Never nothing.
  float nh = max(dot(n, h), 0.0), k = nh * nh * (a - 1.0) + 1.0;
  float spot = min(a / (PI * k * k), 60.0) * (0.02 + 0.98 * pow(1.0 - max(dot(h, uSun), 0.0), 5.0)) * 0.25 / max(facing, 0.15);
  vec3 r = reflect(d, n);
  r = normalize(r + p * max(0.0, 0.02 - dot(r, p)));
  return mix(body, skyLight(p * 1.0002, r) + NIGHT, mirror) + sun * spot * smoothstep(-0.02, 0.06, high);
}

const float ICE = ${ICE.toFixed(1)};
const vec3 CRUST = vec3(${CRUST.map((f) => f.toFixed(1)).join(', ')});

// Which copy of the noise block suits a pixel of this size on the ground.
float lodOf(float pixel, float frequency) { return log2(max(pixel * frequency * NOISE_TEXELS, 1e-6)); }

// Red-hot rock with dark plates of crust adrift on it.
vec3 molten(vec3 d, float far) {
  vec3 p = normalize(uEye + d * far);
  // How coarse to read the noise. Left to itself the graphics card would guess wrong along the shores.
  float pixel = 2.0 * far * uLens.y / float(textureSize(uScene, 0).y) / sqrt(max(-dot(d, p), 0.05));
  float w = 0.0, a = 0.55;
  vec3 bend = noiseAt(uCrust[0] + d * far * CRUST.x + uTime * 0.01, lodOf(pixel, CRUST.x)).xyz * 0.25;
  for (int i = 0; i < 3; i++) {
    w += a * abs(noiseAt(uCrust[i] + d * far * CRUST[i] + bend + uTime * 0.02 * float(i + 1), lodOf(pixel, CRUST[i])).w);
    a *= 0.6;
  }
  float hot = pow(clamp(1.0 - w * 2.4, 0.0, 1.0), 3.0);
  vec3 crust = vec3(0.022, 0.014, 0.012) * (sunThrough(p) * SUNLIGHT * max(dot(p, uSun), 0.0) + 0.05);
  return crust + vec3(3.0, 0.55, 0.05) * hot * hot + vec3(0.9, 0.09, 0.01) * hot * 0.8 + vec3(0.09, 0.008, 0.001);
}

// Pack ice. Gives how much of the sea it covers in w.
vec4 seaIce(vec3 d, float far) {
  vec3 p = normalize(uEye + d * far);
  float warmth = 0.98 - 1.02 * p.y * p.y + uShift.x; // As in climate.js.
  vec3 q = uIce + d * far * ICE;
  float edge = noiseAt(q).w * 0.06 + noiseAt(uCrust[1] + d * far * CRUST.y).w * 0.04;
  float cover = smoothstep(0.2, 0.17, warmth + edge);
  if (cover <= 0.0) return vec4(0.0);
  float leads = smoothstep(0.02, 0.09, abs(noiseAt(uCrust[1] + d * far * CRUST.y).w + 0.3 * noiseAt(uCrust[2] + d * far * CRUST.z).w));
  float high = dot(p, uSun);
  vec3 white = vec3(0.72, 0.8, 0.86) * (sunThrough(p) * underClouds(d * far, p) * underRing(p) * SUNLIGHT / PI * max(high, 0.0) + skyAbove(dayAt(p)) + 0.003);
  return vec4(white, cover * mix(0.55, 1.0, leads));
}

// A faint band of countless stars, with dark lanes of dust.
vec3 milkyWay(vec3 d) {
  vec3 s = mSky * d;
  float off = dot(s, uPole) + 0.05 * noiseAt(s * 1.1, 0.0).w;
  if (abs(off) > 0.5) return vec3(0.0);
  float near = exp(-off * off * 90.0), band = 0.45 * exp(-off * off * 22.0) + 0.55 * near;
  float a = noiseAt(s * 2.3, 0.0).w * 0.4 + noiseAt(s * 7.7 + 3.0, 0.0).w * 0.3 + noiseAt(s * 19.0, 0.0).w * 0.22 + noiseAt(s * 47.0).w * 0.16 + noiseAt(s * 110.0).w * 0.1;
  float dust = noiseAt(s * 3.1 + 5.0, 0.0).w * 0.5 + noiseAt(s * 9.0 + 1.0, 0.0).w * 0.35 + noiseAt(s * 27.0 + 2.0, 0.0).w * 0.25 + noiseAt(s * 71.0).w * 0.14;
  dust = smoothstep(0.0, 0.3, dust + 0.28 * exp(-off * off * 700.0) - 0.16);
  float light = band * max(0.62 + 0.9 * a, 0.0) * (1.0 - 0.8 * dust * near);
  return mix(vec3(0.6, 0.74, 1.0), vec3(1.0, 0.86, 0.72), clamp(near * 0.8 + dust * 0.3, 0.0, 1.0)) * light * 0.03;
}
vec3 gSun = vec3(0.0); // The sun itself and the glare round it, as far as nothing stands before it.
// A bright sky drowns the stars, but not the sun.
vec3 starsBehind(vec3 light, vec3 glow, bool open) {
  return open ? light * exp(-70.0 * dot(glow, vec3(0.3, 0.5, 0.2))) + gSun : light;
}

// The clouds on the ray, and how much they hide in w.
vec4 clouds(vec3 d, float far, bool above) {
  vec3 away = d * far, p = uEye + away, up = normalize(p);
  vec3 slope;
  float thick = cloudAt(away, up, 7, -1.0, slope);
  if (thick <= 0.0) return vec4(0.0);
  float high = dot(up, uSun);
  // Clouds towards the sun throw shade on those behind them.
  vec3 aside = uSun - up * high;
  float shade = cloudAt(away + aside * 0.012, normalize(p + aside * 0.012), 5, -1.0) * 0.6 + cloudAt(away + aside * 0.035, normalize(p + aside * 0.035), 4, -1.0) * 0.4;
  float relief = clamp(1.0 - 0.9 * dot(slope, aside), 0.3, 1.6);
  float lit = exp(-1.1 * shade) * mix(0.8, 1.0, thick) * relief;
  float ahead = max(dot(d, uSun), 0.0);
  vec3 sun = sunThrough(p) * SUNLIGHT / PI * underRing(p) * smoothstep(-0.12, 0.12, high);
  vec3 c = above ? uCloudColour * (sun * (0.35 + 0.65 * max(high, 0.0)) * (0.3 + 1.0 * lit) + skyAbove(dayAt(p)) * 0.9 + 0.002)
    : uCloudColour * (sun * (0.1 + 0.55 * exp(-2.4 * thick)) + skyAbove(dayAt(p)) * mix(0.9, 0.5, thick) + 0.002);
  c += uCloudColour * sun * pow(ahead, 12.0) * exp(-3.0 * thick) * 1.4;
  // A slanting ray goes through more of it. Close to the eye the layer fades, so that one can fly through.
  float slant = 1.0 / max(abs(dot(d, up)), 0.5);
  return vec4(c, (1.0 - exp(-3.6 * thick * slant)) * smoothstep(0.0, 0.006, far));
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
      if (uLava > 0.0) light = molten(d, hit);
      else {
        vec4 ice = seaIce(d, hit);
        if (ice.w < 1.0) light = water(d, hit, min(far, -b + sqrt(q)) - hit, light);
        light = mix(light, ice.rgb, ice.w);
      }
      far = hit;
    }
  }
  bool open = far > 1e8;
  vec2 air = ball(uEye, d, AIR_TOP);
  bool inside = air.x < 0.0 && air.y > 0.0, crosses = air.y > 0.0;
  vec3 points = open ? light : vec3(0.0);
  if (open && uStars > 0.0) light += milkyWay(d);

  // The ring lies outside the air, so it is either behind all of it or in front.
  vec4 ring = vec4(0.0);
  bool ringFirst = false;
  if (uRing > 0.0 && abs(d.y) > 1e-5) {
    float t = -uEye.y / d.y;
    if (t > 0.0 && t < far) {
      vec3 p = uEye + d * t;
      ring.w = ringAt(length(p));
      if (ring.w > 0.0) {
        vec2 dark = ball(p, uSun, 1.0);
        float lit = dark.y > 0.0 ? 0.0 : 1.0;
        // Seen from the side that is not lit, only what shines through.
        float same = step(0.0, uEye.y * uSun.y), glance = pow(max(dot(d, uSun), 0.0), 8.0);
        ring.rgb = uRingColour * (0.7 + 0.5 * ring.w) * SUNLIGHT / PI * lit * (0.25 + 0.75 * abs(uSun.y)) * (mix(0.35 * (1.0 - 0.6 * ring.w), 1.0, same) + 0.8 * glance) + 0.002;
        ringFirst = !crosses || t < air.x;
      }
    }
  }
  if (open) {
    float c = dot(d, uSun);
    gSun = vec3(smoothstep(0.99988, 0.99993, c) * 60.0 + 0.6 * pow(max(c, 0.0), 1800.0) + 0.05 * pow(max(c, 0.0), 90.0));
    if (!ringFirst) gSun *= 1.0 - ring.w;
  }
  if (!ringFirst) light = mix(light, ring.rgb, ring.w);

  if (crosses) {
    float from = max(air.x, 0.0), to = min(air.y, far);
    float shift = dots(gl_FragCoord.xy) * 0.6 + 0.2;
    // Where the ray passes the layer of clouds: from above on its way in, from below on its way out.
    vec4 cloud = vec4(0.0);
    float reach = -1.0;
    if (uCloudLimit < 5.0) {
      vec2 layer = ball(uEye, d, 1.0 + CLOUD_HEIGHT);
      reach = layer.y < 0.0 ? -1.0 : layer.x > 0.0 ? layer.x : layer.y;
      if (reach > 0.0 && reach < to) {
        cloud = clouds(d, reach, layer.x > 0.0);
        cloud.w *= smoothstep(0.0, 0.0006, abs(length(uEye) - 1.0 - CLOUD_HEIGHT)); // It melts away while the eye passes through it.
        if (layer.x > 0.0) cloud.w *= smoothstep(0.0, 0.16, layer.y - layer.x); // Thin where the ray only grazes the layer.
        if (!open) cloud.w *= smoothstep(0.0, 0.0015, far - reach); // No hard edge where a mountain stands in the layer.
      }
    }
    vec3 through, glow;
    if (cloud.w > 0.001) {
      int part = max(uSteps / 2, 5);
      glow = scatter(uEye, d, reach, to, part, shift, inside ? 0.0 : open ? 0.0 : -1.0, through);
      light = mix(starsBehind(light, glow, open) * through + glow, cloud.rgb, cloud.w);
      glow = scatter(uEye, d, from, reach, part, shift, inside ? 1.0 : -1.0, through);
      light = light * through + glow;
    } else {
      glow = scatter(uEye, d, from, to, uSteps, shift, inside ? 1.0 : open ? 0.0 : -1.0, through);
      light = starsBehind(light, glow, open) * through + glow;
    }
    // At night the air itself still glows a little.
    if (open) light += NIGHT * (1.0 - through) * (inside ? 1.0 : 0.05);
  } else light += gSun;
  if (ringFirst) light = mix(light, ring.rgb, ring.w);
  vec3 shown = film(light);
  // The last value finds edges, and stars are none: smoothing would tear them into crosses.
  colour = vec4(shown, dot(open ? film(max(light - points, 0.0)) : shown, vec3(0.3, 0.59, 0.11)));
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
