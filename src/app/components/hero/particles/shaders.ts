// Shaders for InteractiveParticles. Credits and licences are in that file's header.

// Ashima Arts / Stefan Gustavson 2D simplex noise (webgl-noise, MIT).
const SIMPLEX_2D = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
`;

export const VERT = /* glsl */ `
precision highp float;

attribute float pindex;
attribute vec3 position;
attribute vec3 offset;
attribute vec2 uv;
attribute float angle;
attribute float grey;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;

uniform float uTime;
uniform float uRandom;
uniform float uDepth;
uniform float uSize;
uniform vec2 uTextureSize;
uniform sampler2D uTouch;

varying vec2 vUv;
varying float vGrey;
varying float vTouch;
varying float vX;

${SIMPLEX_2D}

float random(float n) {
  return fract(sin(n) * 43758.5453123);
}

void main() {
  vUv = uv;
  vGrey = grey;

  vec2 puv = offset.xy / uTextureSize;
  vX = puv.x;

  vec3 displaced = offset;
  displaced.xy += vec2(random(pindex) - 0.5, random(offset.x + pindex) - 0.5) * uRandom;
  float rndz = (random(pindex) + snoise(vec2(pindex * 0.1, uTime * 0.1)));
  displaced.z += rndz * (random(pindex) * 2.0 * uDepth);
  displaced.xy -= uTextureSize * 0.5;

  float t = texture2D(uTouch, puv).r;
  vTouch = t;
  displaced.z += t * 20.0 * rndz;
  displaced.x += cos(angle) * t * 20.0 * rndz;
  displaced.y += sin(angle) * t * 20.0 * rndz;

  float psize = (snoise(vec2(uTime, pindex) * 0.5) + 2.0);
  psize *= max(grey, 0.2);
  psize *= uSize;

  vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
  mvPosition.xyz += position * psize;
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColor;
uniform vec3 uMidColor;
uniform vec3 uHotColor;
uniform vec3 uWhiteHot;
uniform float uDrift;

varying vec2 vUv;
varying float vGrey;
varying float vTouch;
varying float vX;

void main() {
  // A soft, feathered dot.
  float dist = 0.5 - distance(vUv, vec2(0.5));
  float edge = smoothstep(0.0, 0.45, dist);

  // At rest: the core colour, drifting a little toward the mid colour from left to right.
  // Where the pointer or the sweep has just passed: through the mid colour to the hot one,
  // and at the very heart of the trail a white-hot centre. Hot particles also lose the grey
  // dimming, so the light reads brighter than the name at rest.
  float heat = clamp(vTouch * 3.0, 0.0, 1.0);
  vec3 tint = mix(uColor, uMidColor, vX * vX * uDrift);
  tint = mix(tint, uMidColor, smoothstep(0.0, 0.4, heat));
  tint = mix(tint, uHotColor, smoothstep(0.4, 0.8, heat));
  tint = mix(tint, uWhiteHot, smoothstep(0.8, 1.0, heat));
  vec3 rgb = tint * mix(0.55 + 0.45 * vGrey, 1.0, heat);
  float alpha = edge * (0.35 + 0.65 * vGrey);

  gl_FragColor = vec4(rgb, alpha);
}
`;
