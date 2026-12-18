/*
 * Adapted from Light Rays in React Bits (https://reactbits.dev, Docs section, free library), by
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
 * Changes for this site: rewritten in TypeScript with no 'use client'; the shader trimmed to the
 * settings used here (no cursor shadow, click pulse, noise, distortion, pulsing or light mode) and
 * coloured from the palette (warm champagne, amber, a touch of orchid) instead of one colour and the
 * blue atmosphere. The reference props are kept where they apply: rays from the top centre,
 * speed 1, spread 0.5, length 3, density 1, sharpness 0.35, glow 0.6, haze 0.25, fade 1, intro on;
 * intensity lowered and the mouse follow made subtle so the name keeps its contrast and its own
 * cursor effect. Added: the hero's shared frame loop at 30 frames a second, pausing off screen
 * and in hidden tabs, a lower pixel ratio on phones, a lean into the particle name's colour sweep
 * so the two read as one light, a slow-device watchdog and a report on any failure, so the hero
 * keeps its CSS glow instead.
 */
import { useEffect, useRef } from "react";
import { hexToRgb } from "../../effects/colour";
import { cancelFrame, HERO_SWEEP_EVENT, requestFrame, type HeroSweep } from "../../effects/frameLoop";
import { isLiteDevice } from "../../effects/useEffectGate";
import { RAYS_FRAGMENT, RAYS_VERTEX } from "./raysShader";

export interface LightRaysProps {
  /** True once the rays have drawn; false if they cannot start or give up (the CSS glow stays). */
  onLiveChange: (live: boolean) => void;
}

const SETTINGS = {
  anchor: [0.5, -0.2] as const, // top-center, as in the reference
  speed: 1,
  spread: 0.5,
  length: 3,
  density: 1,
  sharpness: 0.35,
  glow: 0.6,
  haze: 0.25,
  fade: 1,
  intensity: 0.7,
  follow: 0.05, // mouseInfluence: subtle (the reference uses 0.1)
  sweepLean: 0.1, // how far the beam leans toward the colour sweep as it crosses the name
  sweepSwell: 0.18, // and how much brighter it gets (a slow swell, never a flash)
};
/** Frames a second: soft light needs few; phones and tablets get fewer still. */
const FPS = { desk: 30, lite: 24 };
const PIXEL_BUDGET = 1.6e6;
/** These rays are soft: like the reference, they render at about half resolution (CSS px per
    canvas px), less on phones and tablets, where the blur hides it. */
const SAMPLING = { desk: 0.6, lite: 0.4 };
const INTRO_S = 1.8;
/** Watchdog, as in the Work carousel: skip a warm-up, ignore hitches, give up only if most frames
    of a window are slow. */
const WARMUP = 20;
const HITCH_MS = 250;
const WINDOW = 45;
/** A frame is slow when it takes more than twice its slot (1000 / fps). */
const SLOW_FACTOR = 2;
const SLOW_SHARE = 0.7;
const FALLBACK = { core: "#ffe3a2", mid: "#f4a62a", edge: "#a678b9" };

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smoother = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

function link(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, RAYS_VERTEX],
    [gl.FRAGMENT_SHADER, RAYS_FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Starts the rays on `canvas` inside `box`. Returns a stop function, or null if WebGL 2 fails. */
function startRays(box: HTMLElement, canvas: HTMLCanvasElement, onReady: () => void, onLost: () => void): (() => void) | null {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  const program = gl && link(gl);
  if (!gl || !program) return null;
  const names = ["uResolution", "uScale", "uTime", "uSource", "uAim", "uReach", "uCore", "uMid", "uEdge", "uSpread", "uLength", "uFade", "uDensity", "uSharpness", "uGlow", "uHaze", "uIntensity", "uIntro"];
  const u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)]));
  const vao = gl.createVertexArray();
  const style = getComputedStyle(box);
  const colour = (token: string, fallback: string) => hexToRgb(style.getPropertyValue(token), fallback);
  // The core is the particle name's own white-hot colour, so the light and the name's colour
  // sweep share their colours: warm champagne, amber, a little orchid.
  const core = colour("--particle-white-hot", FALLBACK.core);
  const mid = colour("--amber", FALLBACK.mid);
  const edge = colour("--orchid", FALLBACK.edge);
  const lite = isLiteDevice();
  const slotMs = 1000 / (lite ? FPS.lite : FPS.desk);
  const slowMs = slotMs * SLOW_FACTOR;
  const fine = window.matchMedia("(pointer: fine)").matches;

  const size = { w: 1, h: 1, ratio: 1 };
  const pointer = { x: 0.5, y: 0.5, seen: false };
  const aim = { x: 0.5, y: 0.5 };
  let sweep: HeroSweep | null = null;
  let time = 0;
  let opening = 0;
  let frame = 0;
  let lastDraw = 0;
  let inView = true;
  let alive = true;
  let drawn = false;
  let warm = 0;
  let probe = { frames: 0, slow: 0 };

  const resize = () => {
    const rect = box.getBoundingClientRect();
    size.w = Math.max(1, rect.width);
    size.h = Math.max(1, rect.height);
    const ratio = Math.min(window.devicePixelRatio || 1, lite ? SAMPLING.lite : SAMPLING.desk, Math.sqrt(PIXEL_BUDGET / (size.w * size.h)));
    const w = Math.max(1, Math.round(size.w * ratio));
    const h = Math.max(1, Math.round(size.h * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    size.ratio = w / size.w;
  };

  const giveUp = () => {
    if (!alive) return;
    alive = false;
    cancelFrame(frame);
    onLost();
  };

  const watch = (ms: number): boolean => {
    if (warm < WARMUP) {
      warm += 1;
      return true;
    }
    if (ms > HITCH_MS) return true;
    probe = { frames: probe.frames + 1, slow: probe.slow + (ms > slowMs ? 1 : 0) };
    if (probe.frames < WINDOW) return true;
    const ok = probe.slow / WINDOW < SLOW_SHARE;
    probe = { frames: 0, slow: 0 };
    return ok;
  };

  const draw = (dt: number, now: number) => {
    time += dt * SETTINGS.speed;
    opening = Math.min(1, opening + dt / INTRO_S);
    // Where the beam points: straight down, nudged toward the pointer and toward the sweep.
    let targetX = 0.5;
    let targetY = 0.5;
    let swell = 1;
    if (fine && pointer.seen) {
      targetX += (pointer.x - 0.5) * SETTINGS.follow * 10;
      targetY += (pointer.y - 0.5) * SETTINGS.follow * 10;
    }
    if (sweep) {
      const t = (now - sweep.start) / sweep.duration;
      if (t > 1) sweep = null;
      else if (t > 0) {
        const bell = Math.sin(Math.PI * t);
        targetX += (-0.05 + t * 1.1 - 0.5) * SETTINGS.sweepLean * 10 * bell;
        swell += SETTINGS.sweepSwell * bell;
      }
    }
    const steer = 1 - Math.exp(-dt / 0.35);
    aim.x += (targetX - aim.x) * steer;
    aim.y += (targetY - aim.y) * steer;

    const { w, h } = size;
    const sx = SETTINGS.anchor[0] * w;
    const sy = SETTINGS.anchor[1] * h;
    const mx = aim.x * w - sx;
    const my = aim.y * h - sy;
    const ml = Math.hypot(mx, my) || 1;
    const influence = 0.12;
    let dx = (mx / ml) * influence;
    let dy = 1 + ((my / ml) - 1) * influence;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl;
    dy /= dl;
    const eased = 1 - Math.pow(1 - opening, 3);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform1f(u.uScale, size.ratio);
    gl.uniform1f(u.uTime, time);
    gl.uniform2f(u.uSource, sx, sy);
    gl.uniform2f(u.uAim, dx, dy);
    gl.uniform1f(u.uReach, Math.max(w, h));
    gl.uniform3fv(u.uCore, core);
    gl.uniform3fv(u.uMid, mid);
    gl.uniform3fv(u.uEdge, edge);
    gl.uniform1f(u.uSpread, SETTINGS.spread);
    gl.uniform1f(u.uLength, SETTINGS.length);
    gl.uniform1f(u.uFade, SETTINGS.fade);
    gl.uniform1f(u.uDensity, SETTINGS.density);
    gl.uniform1f(u.uSharpness, SETTINGS.sharpness);
    gl.uniform1f(u.uGlow, SETTINGS.glow);
    gl.uniform1f(u.uHaze, SETTINGS.haze);
    gl.uniform1f(u.uIntensity, SETTINGS.intensity * swell);
    gl.uniform2f(u.uIntro, eased * 2.6, smoother(opening / 0.5));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!drawn) {
      drawn = true;
      onReady();
    }
  };

  const tick = (now: number) => {
    frame = 0;
    if (!alive) return;
    frame = requestFrame(tick);
    if (lastDraw && now - lastDraw < slotMs - 2) return;
    const ms = lastDraw ? now - lastDraw : slotMs;
    if (lastDraw && !watch(ms)) return giveUp();
    lastDraw = now;
    draw(Math.min(ms, 50) / 1000, now);
  };

  const update = () => {
    cancelFrame(frame);
    frame = 0;
    lastDraw = 0; // no time jump and no watchdog sample across a pause
    warm = 0;
    if (alive && inView && !document.hidden) frame = requestFrame(tick);
  };

  const onPointer = (event: PointerEvent) => {
    const rect = box.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) / Math.max(1, rect.width);
    pointer.y = (event.clientY - rect.top) / Math.max(1, rect.height);
    pointer.seen = true;
  };
  const onSweep = (event: Event) => {
    sweep = (event as CustomEvent<HeroSweep>).detail;
  };
  const onContextLost = (event: Event) => {
    event.preventDefault();
    giveUp();
  };
  if (fine) window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener(HERO_SWEEP_EVENT, onSweep);
  canvas.addEventListener("webglcontextlost", onContextLost);
  document.addEventListener("visibilitychange", update);
  const ro = new ResizeObserver(resize);
  ro.observe(box);
  const io = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    update();
  });
  io.observe(box);
  resize();
  update();

  return () => {
    alive = false;
    cancelFrame(frame);
    ro.disconnect();
    io.disconnect();
    window.removeEventListener("pointermove", onPointer);
    window.removeEventListener(HERO_SWEEP_EVENT, onSweep);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    document.removeEventListener("visibilitychange", update);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}

export default function LightRays({ onLiveChange }: LightRaysProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef(onLiveChange);
  liveRef.current = onLiveChange;

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const stop = startRays(
      box,
      canvas,
      () => liveRef.current(true),
      () => liveRef.current(false),
    );
    if (!stop) liveRef.current(false);
    return stop ?? undefined;
  }, []);

  return (
    <div ref={boxRef} className="hero__rays" aria-hidden="true">
      <canvas ref={canvasRef} className="hero__rays-canvas" />
    </div>
  );
}
