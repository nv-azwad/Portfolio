/*
 * The two passes of the Work carousel's WebGL view (see FlexCarouselGL.tsx for the licence and
 * credit; the lens maths follows the React Bits original). Pass 1 draws each card into an
 * offscreen target; pass 2 draws that target to the screen through a tilted superellipse lens:
 * inside it the cards sit flat, past its edge the strip is lifted on one side and lowered on the
 * other (the "twist" curl), with a colour split along the bend. Premultiplied alpha throughout, so
 * the canvas stays transparent around the cards.
 */

/** One quad, corners at -1..1; the card's rect (centre and size, in CSS px) places it. */
export const CARD_VERTEX = `#version 300 es
in vec2 aPos;
uniform vec4 uRect;
uniform vec2 uRes;
out vec2 vLocal;
void main() {
  vLocal = vec2(aPos.x, -aPos.y) * uRect.zw * 0.5;
  vec2 px = uRect.xy + vLocal;
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
}`;

/** A square-cornered card: the picture, cover-fitted and zoomed a touch so it can drift
    sideways with the card's position (a small parallax), or its placeholder colour. */
export const CARD_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform vec2 uImage;
uniform float uRatio;
uniform float uReady;
uniform float uAlpha;
uniform float uShift;
uniform vec3 uBase;
in vec2 vLocal;
out vec4 fragColor;
void main() {
  vec2 q = abs(vLocal) - uSize * 0.5;
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float mask = clamp(0.5 - sd * uRatio, 0.0, 1.0);
  vec2 local = vLocal / uSize + 0.5;
  float cardAspect = uSize.x / uSize.y;
  float imageAspect = uImage.x / max(uImage.y, 1.0);
  vec2 scale = imageAspect > cardAspect ? vec2(cardAspect / imageAspect, 1.0) : vec2(1.0, imageAspect / cardAspect);
  scale /= 1.08;
  vec2 uv = (local - 0.5) * scale + 0.5;
  uv.x += uShift * (1.0 - scale.x) * 0.5;
  vec3 color = mix(uBase, texture(uTex, uv).rgb, uReady);
  float alpha = mask * uAlpha;
  fragColor = vec4(color * alpha, alpha);
}`;

/** A triangle over the whole canvas. */
export const LENS_VERTEX = `#version 300 es
in vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

/** The lens. TAPS is set per device (fewer on phones). */
export const lensFragment = (taps: number): string => `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uRatio;
uniform vec2 uCenter;
uniform vec2 uHalf;
uniform float uAngle;
uniform float uInner;
uniform float uOuter;
uniform float uFlow;
uniform float uDispersion;
uniform float uStrength;
uniform float uSceneAlpha;
out vec4 fragColor;

void main() {
  vec2 frag = gl_FragCoord.xy / uRatio;
  vec2 uv = frag / uRes;
  vec2 rel = frag - vec2(uCenter.x, uRes.y - uCenter.y);
  float ca = cos(uAngle);
  float sa = sin(uAngle);
  vec2 local = vec2(ca * rel.x + sa * rel.y, -sa * rel.x + ca * rel.y);
  vec2 k = max(abs(local) / uHalf, vec2(1e-5));
  float nd = length(k);
  vec2 grad = k * sign(local) / uHalf / nd;
  float glen = max(length(grad), 1e-6);
  float edge = (nd - 1.0) / glen;
  vec2 outward = grad / glen;
  vec2 normal = vec2(ca * outward.x - sa * outward.y, sa * outward.x + ca * outward.y);
  vec2 along = vec2(-normal.y, normal.x);

  float t = clamp((edge + uInner) / (uInner + uOuter), 0.0, 1.0);
  float ramp = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  float slope = 16.0 * t * t * (1.0 - t) * (1.0 - t);
  float reachX = rel.x / (uRes.x * 0.5);
  float side = smoothstep(0.02, 0.3, abs(reachX)) * sign(reachX);
  float lift = ramp * side * uFlow * uStrength;
  vec2 swirl = along * along.y * side * slope * uFlow * uStrength * 0.35;
  vec2 shifted = uv + (vec2(0.0, -lift) - swirl) / uRes;

  vec4 color = texture(uScene, shifted);
  vec2 texels = uRes * uRatio;
  vec2 spread = vec2(0.0, side * slope * uFlow * uStrength) / uRes * uDispersion;
  float spreadPx = length(spread * texels);
  if (color.a > 0.002 && spreadPx > 0.25) {
    vec3 base = color.rgb / color.a;
    vec3 sumColor = vec3(0.0);
    vec3 sumWeight = vec3(0.0);
    for (int i = 0; i < ${taps}; i++) {
      float s = (float(i) + 0.5) / float(${taps});
      vec4 c = texture(uScene, shifted + spread * (s - 0.5));
      vec3 w = max(1.0 - abs(vec3(s) - vec3(0.15, 0.5, 0.85)) * 2.6, 0.0) * c.a;
      sumColor += c.rgb * (w / max(c.a, 0.002));
      sumWeight += w;
    }
    vec3 split = mix(base, sumColor / max(sumWeight, vec3(1e-4)), clamp(sumWeight * 2.0, 0.0, 1.0));
    color.rgb = mix(color.rgb, clamp(split, 0.0, 1.0) * color.a, smoothstep(0.25, 1.5, spreadPx));
  }
  fragColor = color * uSceneAlpha;
}`;
