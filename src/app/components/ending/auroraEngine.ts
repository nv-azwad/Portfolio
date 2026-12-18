/*
 * Adapted from Soft Aurora in React Bits (https://reactbits.dev, Docs section, free library), by
 * David Haz. Used under the licence below; see also ATTRIBUTIONS.md.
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
 * Changes for this site: TypeScript, no React inside the engine (AuroraCanvas.tsx mounts it), the
 * light-mode branch removed (the owner's setting is lightMode false) and the owner's settings fixed
 * (speed 0.6, scale 1.5, brightness 1, colours #f7f7f7 and #e100ff read from tokens.css, band
 * height 0.5, band spread 1, mouse on with influence 0.25, spectrum 1, colour speed 1, noise
 * frequency 2.5, amplitude 1, tilt 0, octave decay 0.1, layer offset 0, click pulse, intro).
 * Performance: drawn at half the CSS resolution, at most 40 frames a second (30 on phones and
 * tablets), paused off screen and in a hidden tab, pointer listeners only while on screen; a
 * measured slow frame rate or a lost context gives up for the CSS gradient behind it. Pulses
 * are at most one every 400 ms (never more than three flashes a second).
 */
import { hexToRgb } from "../effects/colour";

const MAX_PULSES = 4;
/** The shortest gap between two click pulses (ms): at most 2.5 a second. */
const PULSE_GAP_MS = 400;
/** Below this many frames a second, measured over the first frames, the CSS gradient takes over. */
const SLOW_FPS = 20;
const SAMPLE_FRAMES = 45;
const RESOLUTION = 0.5;

const SETTINGS = {
  speed: 0.6,
  scale: 1.5,
  brightness: 1,
  noiseFrequency: 2.5,
  noiseAmplitude: 1,
  bandHeight: 0.5,
  bandSpread: 1,
  octaveDecay: 0.1,
  layerOffset: 0,
  colorSpeed: 1,
  spectrum: 1,
  tilt: 0,
  influence: 0.25,
};

const VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uFlow;
uniform float uHue;
uniform float uScale;
uniform float uBrightness;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform float uNoiseFreq;
uniform float uNoiseAmp;
uniform float uBandHeight;
uniform float uBandSpread;
uniform float uOctaveDecay;
uniform float uLayerOffset;
uniform vec2 uShift;
uniform vec4 uCursor;
uniform vec4 uPulses[${MAX_PULSES}];
uniform float uSpectrum;
uniform float uTilt;
uniform vec3 uIntro;
out vec4 fragColor;

#define TAU 6.28318

vec3 gradientHash(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 234.6)), dot(p, vec3(269.5, 183.3, 198.3)), dot(p, vec3(169.5, 283.3, 156.9)));
  vec3 h = fract(sin(p) * 43758.5453123);
  float phi = acos(2.0 * h.x - 1.0);
  float theta = TAU * h.y;
  return vec3(cos(theta) * sin(phi), sin(theta) * cos(phi), cos(phi));
}

float quinticSmooth(float t) {
  float t2 = t * t;
  float t3 = t * t2;
  return 6.0 * t3 * t2 - 15.0 * t2 * t2 + 10.0 * t3;
}

vec3 cosineGradient(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  return a + b * cos(TAU * (c * t + d));
}

float perlin3D(float amplitude, float frequency, float px, float py, float pz) {
  float x = px * frequency;
  float y = py * frequency;
  float fx = floor(x); float fy = floor(y); float fz = floor(pz);
  float cx = ceil(x); float cy = ceil(y); float cz = ceil(pz);
  vec3 g000 = gradientHash(vec3(fx, fy, fz));
  vec3 g100 = gradientHash(vec3(cx, fy, fz));
  vec3 g010 = gradientHash(vec3(fx, cy, fz));
  vec3 g110 = gradientHash(vec3(cx, cy, fz));
  vec3 g001 = gradientHash(vec3(fx, fy, cz));
  vec3 g101 = gradientHash(vec3(cx, fy, cz));
  vec3 g011 = gradientHash(vec3(fx, cy, cz));
  vec3 g111 = gradientHash(vec3(cx, cy, cz));
  float d000 = dot(g000, vec3(x - fx, y - fy, pz - fz));
  float d100 = dot(g100, vec3(x - cx, y - fy, pz - fz));
  float d010 = dot(g010, vec3(x - fx, y - cy, pz - fz));
  float d110 = dot(g110, vec3(x - cx, y - cy, pz - fz));
  float d001 = dot(g001, vec3(x - fx, y - fy, pz - cz));
  float d101 = dot(g101, vec3(x - cx, y - fy, pz - cz));
  float d011 = dot(g011, vec3(x - fx, y - cy, pz - cz));
  float d111 = dot(g111, vec3(x - cx, y - cy, pz - cz));
  float sx = quinticSmooth(x - fx);
  float sy = quinticSmooth(y - fy);
  float sz = quinticSmooth(pz - fz);
  float ly0 = mix(mix(d000, d100, sx), mix(d010, d110, sx), sy);
  float ly1 = mix(mix(d001, d101, sx), mix(d011, d111, sx), sy);
  return amplitude * mix(ly0, ly1, sz);
}

float auroraGlow(float t, vec2 uv, float bend) {
  float noiseVal = 0.0;
  float freq = uNoiseFreq;
  float amp = uNoiseAmp;
  vec2 samplePos = uv * uScale;
  for (float i = 0.0; i < 3.0; i += 1.0) {
    noiseVal += perlin3D(amp, freq, samplePos.x, samplePos.y, t);
    amp *= uOctaveDecay;
    freq *= 2.0;
  }
  float yBand = uv.y * 10.0 - (uBandHeight + bend) * 10.0;
  return 0.3 * max(exp(uBandSpread * (1.0 - 1.1 * uIntro.y * abs(noiseVal * uIntro.z + yBand))), 0.0);
}

vec2 turn(vec2 p, vec2 center) {
  float c = cos(uTilt);
  float s = sin(uTilt);
  vec2 d = p - center;
  return center + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution.xy;
  vec2 center = vec2(0.5 * uResolution.x / uResolution.y, 0.5);
  vec2 screen = turn(gl_FragCoord.xy / uResolution.y, center);
  vec2 cursor = turn(uCursor.xy, center);
  vec2 field = screen + uShift;
  float t = 0.4 * uFlow;

  float reach = exp(-pow((screen.x - cursor.x) / 0.32, 2.0)) * uCursor.z;
  float gap = cursor.y + uShift.y - uBandHeight;
  float near = exp(-gap * gap / 0.16);
  float bend = reach * gap * near * 0.55;

  float pulse = 0.0;
  for (int i = 0; i < ${MAX_PULSES}; i++) {
    vec4 wave = uPulses[i];
    if (wave.z <= 0.0) continue;
    float x = (abs(screen.x - turn(wave.xy, center).x) - wave.w * 0.55) / (0.1 + wave.w * 0.06);
    pulse += wave.z * exp(-x * x);
  }
  float boost = (1.0 + reach * near * 0.25 + pulse * 0.65) * uIntro.x;

  float glow1 = auroraGlow(t, field, bend) * boost;
  float glow2 = auroraGlow(t + uLayerOffset, field, bend) * boost;
  vec3 gradient1 = mix(vec3(1.0), cosineGradient(uv.x + uHue * 0.2, vec3(0.5), vec3(0.5), vec3(1.0), vec3(0.3, 0.20, 0.20)), uSpectrum);
  vec3 gradient2 = mix(vec3(1.0), cosineGradient(uv.x + uHue * 0.1, vec3(0.5), vec3(0.5), vec3(2.0, 1.0, 0.0), vec3(0.5, 0.20, 0.25)), uSpectrum);

  vec3 col = 0.99 * glow1 * gradient1 * uColor1;
  col += 0.99 * glow2 * gradient2 * uColor2;
  col *= uBrightness;

  float grain = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  float alpha = clamp(length(col), 0.0, 1.0);
  vec3 color = clamp(col, 0.0, 1.0);
  fragColor = vec4(clamp(color * alpha + grain, 0.0, alpha), alpha);
}`;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const smoother = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function link(gl: WebGL2RenderingContext) {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
}

export interface AuroraOptions {
  /** Phones and tablets: 30 frames a second instead of 40. */
  lite: boolean;
  colour1: string;
  colour2: string;
  /** The first frame is on screen. */
  onLive: () => void;
  /** Lost context or too slow: the CSS gradient should stay. */
  onFail: () => void;
}

export interface AuroraEngine {
  destroy: () => void;
}

export function startAurora(canvas: HTMLCanvasElement, container: HTMLElement, options: AuroraOptions): AuroraEngine | null {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  const shader = gl ? link(gl) : null;
  if (!gl || !shader) {
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }
  const s = SETTINGS;
  const c1 = hexToRgb(options.colour1, "#f7f7f7");
  const c2 = hexToRgb(options.colour2, "#e100ff");
  const minGap = 1000 / (options.lite ? 30 : 40) - 2; // a little slack, so 60 Hz screens keep the cap
  const vao = gl.createVertexArray();
  const size = { width: 1, height: 1 };
  const pointer = { x: 0.5, y: 0.5, inside: false };
  const mouse = { x: 0.5, y: 0.5, presence: 0 };
  const pulses: { x: number; y: number; age: number }[] = [];
  const pulseData = new Float32Array(MAX_PULSES * 4);
  const u = shader.uniforms;
  let flow = 0;
  let hue = 0;
  let opening = 0;
  let raf = 0;
  let lastDraw = 0;
  let lastTick = 0;
  let lastPulse = 0;
  let visible = false;
  let pageVisible = document.visibilityState !== "hidden";
  let dead = false;
  let live = false;
  let resizePending = true;
  const gaps: number[] = [];

  const applyResize = () => {
    const rect = container.getBoundingClientRect();
    size.width = Math.max(1, rect.width);
    size.height = Math.max(1, rect.height);
    const width = Math.max(1, Math.round(size.width * RESOLUTION));
    const height = Math.max(1, Math.round(size.height * RESOLUTION));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  };

  const giveUp = () => {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(raf);
    raf = 0;
    options.onFail();
  };

  const draw = (dt: number) => {
    flow += dt * s.speed;
    hue += dt * s.speed * s.colorSpeed;
    if (opening < 1) opening = Math.min(1, opening + dt / 2);
    const tracking = pointer.inside;
    const follow = 1 - Math.exp(-dt / 0.325);
    mouse.x += ((tracking ? pointer.x : 0.5) - mouse.x) * follow;
    mouse.y += ((tracking ? pointer.y : 0.5) - mouse.y) * follow;
    mouse.presence += ((tracking ? 1 : 0) - mouse.presence) * (1 - Math.exp(-dt / (tracking ? 0.45 : 0.8)));
    for (let i = pulses.length - 1; i >= 0; i--) {
      pulses[i].age += dt;
      if (pulses[i].age >= 2.6) pulses.splice(i, 1);
    }
    pulseData.fill(0);
    pulses.forEach((p, i) => {
      pulseData[i * 4] = p.x;
      pulseData[i * 4 + 1] = p.y;
      pulseData[i * 4 + 2] = smoother(p.age / 0.18) * (1 - smoother((p.age - 0.18) / 2.42));
      pulseData[i * 4 + 3] = p.age;
    });
    const eased = 1 - Math.pow(1 - opening, 3);
    const aspect = size.width / size.height;
    const strength = Math.min(1, s.influence * 4) * mouse.presence;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(shader.program);
    gl.bindVertexArray(vao);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform1f(u.uFlow, flow);
    gl.uniform1f(u.uHue, hue);
    gl.uniform1f(u.uScale, s.scale);
    gl.uniform1f(u.uBrightness, s.brightness);
    gl.uniform3f(u.uColor1, c1[0], c1[1], c1[2]);
    gl.uniform3f(u.uColor2, c2[0], c2[1], c2[2]);
    gl.uniform1f(u.uNoiseFreq, s.noiseFrequency);
    gl.uniform1f(u.uNoiseAmp, s.noiseAmplitude);
    gl.uniform1f(u.uBandHeight, s.bandHeight);
    gl.uniform1f(u.uBandSpread, s.bandSpread);
    gl.uniform1f(u.uOctaveDecay, s.octaveDecay);
    gl.uniform1f(u.uLayerOffset, s.layerOffset);
    gl.uniform2f(u.uShift, (mouse.x - 0.5) * s.influence, (mouse.y - 0.5) * s.influence);
    gl.uniform4f(u.uCursor, mouse.x * aspect, mouse.y, strength, 0);
    gl.uniform4fv(u.uPulses, pulseData);
    gl.uniform1f(u.uSpectrum, s.spectrum);
    gl.uniform1f(u.uTilt, s.tilt);
    gl.uniform3f(u.uIntro, smoother(opening / 0.7), 1 + 3 * (1 - eased) * (1 - eased), 0.25 + 0.75 * eased);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const frame = (now: number) => {
    raf = 0;
    if (dead) return;
    if (!visible || !pageVisible) return;
    // The device's own frame pace, sampled over the first frames, decides whether it can cope.
    if (lastTick && gaps.length < SAMPLE_FRAMES) {
      gaps.push(now - lastTick);
      if (gaps.length === SAMPLE_FRAMES) {
        const sorted = [...gaps].sort((a, b) => a - b);
        if (sorted[Math.floor(sorted.length / 2)] > 1000 / SLOW_FPS) return giveUp();
      }
    }
    lastTick = now;
    raf = requestAnimationFrame(frame);
    if (lastDraw && now - lastDraw < minGap) return;
    const dt = lastDraw ? clamp((now - lastDraw) / 1000, 0, 0.05) : 0;
    lastDraw = now;
    if (resizePending) {
      resizePending = false;
      applyResize();
    }
    draw(dt);
    if (!live) {
      live = true;
      options.onLive();
    }
  };

  const wake = () => {
    if (raf || dead || !visible || !pageVisible) return;
    lastDraw = 0;
    lastTick = 0;
    raf = requestAnimationFrame(frame);
  };

  const locate = (event: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / Math.max(1, rect.width),
      y: 1 - (event.clientY - rect.top) / Math.max(1, rect.height),
      inside: event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom,
    };
  };
  const onPointerMove = (event: PointerEvent) => {
    const spot = locate(event);
    pointer.x = spot.x;
    pointer.y = spot.y;
    pointer.inside = spot.inside && event.pointerType === "mouse";
  };
  const onPointerDown = (event: PointerEvent) => {
    const spot = locate(event);
    const now = performance.now();
    if (!spot.inside || now - lastPulse < PULSE_GAP_MS) return;
    lastPulse = now;
    pulses.push({ x: spot.x * (size.width / size.height), y: spot.y, age: 0 });
    if (pulses.length > MAX_PULSES) pulses.shift();
  };
  const onLeave = () => {
    pointer.inside = false;
  };
  let listening = false;
  const listen = (on: boolean) => {
    if (on === listening) return;
    listening = on;
    const method = on ? "addEventListener" : "removeEventListener";
    window[method]("pointermove", onPointerMove as EventListener, { passive: true } as AddEventListenerOptions);
    window[method]("pointerdown", onPointerDown as EventListener, { passive: true } as AddEventListenerOptions);
    document.documentElement[method]("pointerleave", onLeave);
  };

  const onLost = (event: Event) => {
    event.preventDefault();
    giveUp();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  const resizeObserver = new ResizeObserver(() => {
    resizePending = true;
  });
  resizeObserver.observe(container);
  const intersection = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    listen(visible);
    wake();
  });
  intersection.observe(container);
  const onVisibility = () => {
    pageVisible = document.visibilityState !== "hidden";
    wake();
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      listen(false);
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      if (!gl.isContextLost()) {
        gl.deleteVertexArray(vao);
        gl.deleteProgram(shader.program);
        // Give the context back (the page keeps at most two, effects/glBudget.ts).
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    },
  };
}
