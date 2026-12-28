// The programs that run on the graphics card.

export const GROUND_VERTEX = `
in vec3 aPlace; in float aHeight; in vec3 aSlope; in vec2 aClimate;
uniform vec3 uOrigin; // The middle of the patch, seen from the camera.
uniform vec3 uRight, uUp, uForward;
uniform vec4 uLens; // wide, tall, near, far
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
uniform vec3 uSun;
out vec4 colour;
void main() {
  float light = max(dot(normalize(vSlope), uSun), 0.0) + 0.03;
  vec3 c = vHeight < 0.0 ? vec3(0.25, 0.4, 0.6) : vec3(0.75, 0.7, 0.6);
  colour = vec4(pow(c * light, vec3(1.0 / 2.2)), 1.0);
}`;
