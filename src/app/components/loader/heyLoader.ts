/*
 * The "Hey!" greeting (started by heyGate.ts). Adapted from ASCII Text in React Bits
 * (https://reactbits.dev, Docs section, free library), by David Haz. Used under the licence below;
 * see also ATTRIBUTIONS.md.
 *
 * MIT + Commons Clause License Condition v1.0
 *
 * Copyright (c) 2026 David Haz
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software
 * and associated documentation files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy, modify, merge, publish, and
 * distribute the Software as part of an application, website, or product, subject to the
 * following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or
 * substantial portions of the Software.
 *
 * Commons Clause Restriction
 *
 * You may use this Software, including for any commercial purpose, so long as you do not sell,
 * sublicense, or redistribute the components themselves-whether alone, in a bundle, or as a
 * ported version.
 *
 * The same restriction covers the React Bits tools (Background Studio, Texture Lab, Shape Magic,
 * Center Stage, Sound Lab and any tools added later) and the sounds in the sound library. You may
 * not sell, sublicense, or redistribute the tools or the sounds themselves, or offer the tools or
 * a substantially similar copy of them as a hosted service-whether alone, in a bundle, or as a
 * ported version.
 *
 * What you make with the tools is yours to use. You can use exported code, images, videos, and
 * audio files in any personal or commercial application, website, or product, including paid
 * ones. You may not sell or redistribute the exports on their own, either individually or as the
 * product itself, such as a sound, texture, background, or template pack.
 *
 * No Warranty
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
 * BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 *
 * Changes for this site: rewritten in TypeScript as plain DOM (no React, no 'use client') for a
 * one-off overlay; the palette's amber, orchid and champagne instead of pink, orange and yellow;
 * the system monospace instead of IBM Plex Mono from an outside source; the scramble ticks 8
 * times a second instead of 18 and the decode intro is shorter, so it flickers less; no light
 * theme. Kept: the blocks, waves, chroma, idle tilt, hue shift, scramble and ripple, with the
 * reference settings (font size 8, blocks 0.9, waves 1, chroma 1, tilt 1, hue shift 1, scramble
 * 0.6). The text is sized to fit the screen. The overlay is aria-hidden, takes no focus and goes
 * away on any click, tap, key, wheel or touch.
 */
import { hexToRgb } from "../effects/colour";
import { takeContexts } from "../effects/glBudget";
import "./hey.css";

const CHARSET = " .'`^\",:;Il!i~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const TEXT = "Hey!";
const GLYPH_W = 40;
const GLYPH_H = 64;
const TEXT_PX = 256;
const RIPPLES = 4;
const SETTINGS = { cell: 8, blocks: 0.9, waves: 1, waveSpeed: 1, chroma: 1, tilt: 1, hueShift: 1, scramble: 0.6 };
/** Timing (ms): fade in, never shorter than MIN_MS, never longer than MAX_MS, then fade out.
 *  About 2 s in all (the owner's choice, December 2026): 1.65 s held plus the 0.35 s fade. */
const FADE_IN_MS = 180;
const MIN_MS = 1650;
const MAX_MS = 1900;
const FADE_OUT_MS = 350;
const INTRO_S = 1.0;
const FALLBACK = { amber: "#f4a62a", orchid: "#a678b9", champagne: "#f0d9b5", text: "#f5e4cb" };

const VERTEX = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
#define RIPPLES 4
uniform sampler2D uText;
uniform sampler2D uGlyphs;
uniform vec2 uSize;
uniform vec2 uCell;
uniform float uGlyphCount;
uniform float uTextAspect;
uniform float uPlaneHeight;
uniform vec2 uTilt;
uniform float uTime;
uniform float uWaves;
uniform float uWaveSpeed;
uniform float uChroma;
uniform float uBlocks;
uniform vec3 uColors[3];
uniform float uHue;
uniform vec2 uPointer;
uniform float uHover;
uniform float uScramble;
uniform vec4 uRipples[RIPPLES];
uniform float uIntro;
uniform float uReady;
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 hueRotate(vec3 color, float angle) {
  const vec3 axis = vec3(0.57735);
  float c = cos(angle);
  return color * c + cross(axis, color) * sin(angle) + axis * dot(axis, color) * (1.0 - c);
}

vec4 scene(vec2 pixel) {
  vec2 ndc = vec2(pixel.x / uSize.x * 2.0 - 1.0, 1.0 - pixel.y / uSize.y * 2.0);
  float tanHalf = 0.41421356;
  vec3 dir = normalize(vec3(ndc.x * tanHalf * uSize.x / uSize.y, ndc.y * tanHalf, -1.0));
  vec3 origin = vec3(0.0, 0.0, 30.0);
  float cx = cos(uTilt.x);
  float sx = sin(uTilt.x);
  float cy = cos(uTilt.y);
  float sy = sin(uTilt.y);
  mat3 rotation = mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx) * mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  vec3 normal = rotation * vec3(0.0, 0.0, 1.0);
  float facing = dot(dir, normal);
  if (abs(facing) < 0.0001) return vec4(0.0);
  vec3 hit = origin + dir * (-dot(origin, normal) / facing);
  vec3 local = transpose(rotation) * hit;
  float planeHeight = 24.8528 * uPlaneHeight;
  float planeWidth = planeHeight * uTextAspect;
  float wave = 5.0 * sin(uTime * uWaveSpeed);
  local.x -= sin(wave + local.y) * 0.5 * uWaves;
  local.y -= cos(wave) * 0.15 * uWaves;
  local.xy /= 1.0 + sin(wave + local.x) * uWaves / 30.0;
  vec2 uv = vec2(local.x / planeWidth + 0.5, 0.5 - local.y / planeHeight);
  float t = sin(uTime);
  float red = texture(uText, uv + cos(t + uv.x) * 0.01 * uChroma).r;
  float green = texture(uText, uv + clamp(tan(uv.x - t * 0.5), -3.0, 3.0) * 0.01 * uChroma).g;
  float blue = texture(uText, uv - cos(t * 3.0 + uv.y) * 0.01 * uChroma).b;
  vec4 base = texture(uText, uv);
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  return vec4(red, green, blue, base.a) * inside;
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec2 cell = floor(pixel / uCell);
  vec2 local = fract(pixel / uCell);
  vec2 center = (cell + 0.5) * uCell;
  float tick = floor(uTime * 8.0); // calmer than the reference (18): less flicker

  float ring = 0.0;
  vec2 push = vec2(0.0);
  for (int i = 0; i < RIPPLES; i++) {
    vec4 ripple = uRipples[i];
    if (ripple.w <= 0.0) continue;
    float radius = ripple.z * max(uSize.x, uSize.y) * 0.75;
    float gap = abs(distance(center, ripple.xy) - radius);
    float band = max(uCell.y * 3.0, 24.0);
    float strength = (1.0 - smoothstep(0.0, 1.2, ripple.z)) * (1.0 - smoothstep(0.0, band, gap));
    ring = max(ring, strength);
    push += normalize(center - ripple.xy + 0.001) * strength * uCell.y * 1.5;
  }

  vec4 base = scene(center - push);
  float content = step(0.02, base.a);
  float gray = clamp(dot(base.rgb, vec3(0.3, 0.6, 0.1)), 0.0, 1.0);
  float index = content > 0.0 ? max(1.0, floor(gray * (uGlyphCount - 1.0) + 0.5)) : 0.0;
  float randomGlyph = 1.0 + floor(hash(cell * 1.7 + tick * 0.37) * (uGlyphCount - 1.0));

  float reach = uSize.y * 0.18 * (0.5 + uScramble);
  float scramble = uHover * uScramble * (1.0 - smoothstep(reach * 0.35, reach, distance(center, uPointer)));
  if (content > 0.0 && hash(cell + tick * 7.13) < scramble * 0.8) index = randomGlyph;
  if (hash(cell + tick * 3.1) < ring) index = randomGlyph;
  float decoding = step(hash(cell * 0.37 + 2.1), uIntro);
  if (content > 0.0 && decoding > 0.0) index = randomGlyph;

  float mask = texture(uGlyphs, vec2((index + local.x) / uGlyphCount, local.y)).a;
  float glyphAlpha = mask * max(content * (1.0 - decoding * 0.35), ring * 0.75);

  float spread = length((pixel - uSize * 0.5) / (uSize * 0.5)) * 0.7071;
  vec3 tint = mix(mix(uColors[0], uColors[1], smoothstep(0.0, 0.5, spread)), uColors[2], smoothstep(0.5, 1.0, spread));
  float blockAlpha = base.a * uBlocks * (1.0 - uIntro);
  vec3 under = base.rgb * blockAlpha;
  vec3 color = mix(under, abs(tint - under), glyphAlpha);
  float alpha = max(blockAlpha, glyphAlpha) * uReady;
  color = clamp(hueRotate(color, uHue), 0.0, 1.0) * uReady;
  fragColor = vec4(color, alpha);
}`;

export interface HeyOptions {
  /** True once the hero has its final look (the particle name formed, or the text name). */
  heroReady: () => boolean;
  /** The window event the hero sends when it becomes ready. */
  readyEvent: string;
}

function program(gl: WebGL2RenderingContext): WebGLProgram | null {
  const prog = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(prog, shader);
    gl.deleteShader(shader);
  }
  gl.bindAttribLocation(prog, 0, "position");
  gl.linkProgram(prog);
  return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
}

function drawText(color: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = `600 ${TEXT_PX}px ${FONT}`;
  ctx.font = font;
  const width = Math.max(TEXT_PX * 0.6, ctx.measureText(TEXT).width);
  canvas.width = Math.ceil(width + TEXT_PX * 0.3);
  canvas.height = Math.ceil(TEXT_PX * 1.3);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(TEXT, canvas.width / 2, canvas.height / 2);
  return canvas;
}

function drawGlyphs(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  canvas.width = CHARSET.length * GLYPH_W;
  canvas.height = GLYPH_H;
  ctx.font = `500 ${GLYPH_H * 0.74}px ${FONT}`;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  Array.from(CHARSET).forEach((char, i) => ctx.fillText(char, i * GLYPH_W + GLYPH_W / 2, GLYPH_H / 2 + GLYPH_H * 0.04));
  return canvas;
}

function upload(gl: WebGL2RenderingContext, source: HTMLCanvasElement, smooth: boolean): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  if (smooth) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

/** Lays the greeting over the page, runs it and removes it. Does nothing if WebGL 2 fails. */
export function runHey({ heroReady, readyEvent }: HeyOptions): void {
  const overlay = document.createElement("div");
  overlay.className = "hey";
  overlay.setAttribute("aria-hidden", "true");
  const canvas = document.createElement("canvas");
  canvas.className = "hey__canvas";
  overlay.append(canvas);
  // One of the page's two WebGL contexts (effects/glBudget.ts); if the hero already holds both,
  // there is no greeting.
  const lease = takeContexts(1);
  if (!lease) return;
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  const prog = gl && program(gl);
  if (!gl || !prog) {
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    lease.release();
    return;
  }

  const style = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => hexToRgb(style.getPropertyValue(name), fallback);
  const colours = new Float32Array([...token("--amber", FALLBACK.amber), ...token("--orchid", FALLBACK.orchid), ...token("--champagne", FALLBACK.champagne)]);
  const textCanvas = drawText(style.getPropertyValue("--champagne-light").trim() || FALLBACK.text);
  const textTex = upload(gl, textCanvas, false);
  const glyphTex = upload(gl, drawGlyphs(), true);
  const textAspect = textCanvas.width / textCanvas.height;
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const names = ["uText", "uGlyphs", "uSize", "uCell", "uGlyphCount", "uTextAspect", "uPlaneHeight", "uTilt", "uTime", "uWaves", "uWaveSpeed", "uChroma", "uBlocks", "uColors", "uHue", "uPointer", "uHover", "uScramble", "uRipples", "uIntro", "uReady"];
  const u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)]));
  const ripples = new Float32Array(RIPPLES * 4);

  const state = { time: 0, tiltX: 0, tiltY: 0, hue: 0, hover: 0, intro: 1, px: 0, py: 0, tx: 0, ty: 0, inside: false };
  let raf = 0;
  let last = performance.now();
  let ending = false;
  const shownAt = performance.now();

  const resize = () => {
    // DPR 1: the letters are 8px character cells, so a sharper canvas adds nothing you can
    // see, and on a phone it would shade four times the pixels.
    const dpr = 1;
    canvas.width = Math.max(1, Math.round(innerWidth * dpr));
    canvas.height = Math.max(1, Math.round(innerHeight * dpr));
  };

  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    state.time += dt;
    const dpr = canvas.width / Math.max(1, innerWidth);
    let targetX = Math.sin(state.time * 0.55) * 0.12 * SETTINGS.tilt;
    let targetY = Math.sin(state.time * 0.4 + 1.3) * 0.2 * SETTINGS.tilt;
    if (state.inside) {
      targetX = state.ty * 0.5 * SETTINGS.tilt;
      targetY = state.tx * 0.5 * SETTINGS.tilt;
    }
    const follow = 1 - Math.exp(-dt / 0.3);
    state.tiltX += (targetX - state.tiltX) * follow;
    state.tiltY += (targetY - state.tiltY) * follow;
    if (state.inside) {
      let delta = Math.atan2(state.ty, state.tx) * SETTINGS.hueShift - state.hue;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      state.hue += delta * (1 - Math.exp(-dt / 0.25));
    }
    state.hover += ((state.inside ? 1 : 0) - state.hover) * (1 - Math.exp(-dt / 0.2));
    state.intro = Math.max(0, state.intro - dt / INTRO_S);
    // Fit "Hey!" to the screen: at most 70% of the width, half the height.
    const fit = Math.min(1, (1.4 * innerWidth) / (innerHeight * textAspect));

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.uniform1i(u.uText, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, glyphTex);
    gl.uniform1i(u.uGlyphs, 1);
    gl.uniform2f(u.uSize, canvas.width, canvas.height);
    gl.uniform2f(u.uCell, SETTINGS.cell * 0.62 * dpr, SETTINGS.cell * dpr);
    gl.uniform1f(u.uGlyphCount, CHARSET.length);
    gl.uniform1f(u.uTextAspect, textAspect);
    gl.uniform1f(u.uPlaneHeight, 0.5 * fit);
    gl.uniform2f(u.uTilt, state.tiltX, state.tiltY);
    gl.uniform1f(u.uTime, state.time);
    gl.uniform1f(u.uWaves, SETTINGS.waves);
    gl.uniform1f(u.uWaveSpeed, SETTINGS.waveSpeed);
    gl.uniform1f(u.uChroma, SETTINGS.chroma);
    gl.uniform1f(u.uBlocks, SETTINGS.blocks);
    gl.uniform3fv(u.uColors, colours);
    gl.uniform1f(u.uHue, state.hue);
    gl.uniform2f(u.uPointer, state.px * dpr, state.py * dpr);
    gl.uniform1f(u.uHover, state.hover);
    gl.uniform1f(u.uScramble, SETTINGS.scramble);
    gl.uniform4fv(u.uRipples, ripples);
    gl.uniform1f(u.uIntro, state.intro);
    gl.uniform1f(u.uReady, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = requestAnimationFrame(frame);
  };

  const onMove = (event: PointerEvent) => {
    state.px = event.clientX;
    state.py = event.clientY;
    state.tx = Math.max(-1, Math.min(1, (event.clientX / innerWidth) * 2 - 1));
    state.ty = Math.max(-1, Math.min(1, (event.clientY / innerHeight) * 2 - 1));
    state.inside = event.pointerType === "mouse";
  };

  const skipEvents = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
  let timer = 0;
  const finish = () => {
    if (ending) return;
    ending = true;
    window.clearTimeout(timer);
    skipEvents.forEach((type) => window.removeEventListener(type, finish, true));
    window.removeEventListener(readyEvent, onReady);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("resize", resize);
    overlay.removeAttribute("data-shown");
    window.setTimeout(() => {
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      lease.release();
      overlay.remove();
    }, FADE_OUT_MS);
  };
  const onReady = () => {
    const left = MIN_MS - (performance.now() - shownAt);
    window.clearTimeout(timer);
    timer = window.setTimeout(finish, Math.max(0, left));
  };

  resize();
  document.body.append(overlay);
  // Any click, tap, key, wheel, touch or scroll ends it; none of them is stopped, so the page still
  // gets the click, the key or the scroll.
  skipEvents.forEach((type) => window.addEventListener(type, finish, { capture: true, passive: true }));
  window.addEventListener(readyEvent, onReady);
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("resize", resize);
  timer = window.setTimeout(finish, MAX_MS);
  if (heroReady()) onReady();
  raf = requestAnimationFrame((now) => {
    last = now;
    overlay.setAttribute("data-shown", "");
    frame(now);
  });
}
