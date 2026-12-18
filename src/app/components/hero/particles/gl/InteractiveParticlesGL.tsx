/*
 * Interactive Particles, plain WebGL (no three.js, no GSAP)
 *
 * Based on "Interactive Particles" by Bruno Imbrizi, published by Codrops (2019):
 *   https://tympanus.net/codrops/2019/01/17/interactive-particles-with-three-js/
 *   https://github.com/brunoimbrizi/interactive-particles  (c) Codrops 2018
 * The original's licence allows it to be integrated or built upon in personal or commercial
 * projects; it may not be redistributed, republished or sold as-is. This is the site's own
 * rewrite of the adapted React port the owner supplied: the same shaders and behaviour, drawn
 * with the browser's WebGL API directly, with the intro eased in the render loop. It shares the
 * hero's frame loop with the light rays and tells them when its colour sweep starts.
 *
 * GLSL 2D simplex noise: Ian McEwan and Stefan Gustavson, Ashima Arts (webgl-noise), MIT licence,
 * https://github.com/ashima/webgl-noise
 *
 * Credits are also listed in ATTRIBUTIONS.md.
 */
import { useEffect, useRef } from "react";
import { cancelFrame, HERO_SWEEP_EVENT, requestFrame, type HeroSweep } from "../../../effects/frameLoop";
import { buildParticles, hexToRgb, readSource, type ParticleSource } from "./particleData";
import { ParticleRenderer, type Motion } from "./ParticleRenderer";
import { TouchTrail } from "./TouchTrail";

export interface InteractiveParticlesProps {
  /** What to sample: an image URL, a canvas or an ImageBitmap. Bright pixels become particles. */
  source: ParticleSource;
  /** Longest edge a URL source is downscaled to before sampling. Canvas sources are used as is. */
  maxDimension?: number;
  /** Particle tint at rest. */
  color?: string;
  /** Tint the particles pass through where the pointer has just been (and drift toward across the field). */
  midColor?: string;
  /** Tint in the pointer's trail, after midColor. */
  hotColor?: string;
  /** Tint at the very heart of the pointer's trail. Defaults to hotColor. */
  whiteHotColor?: string;
  /** How far the resting tint drifts toward midColor from left to right (0 to 1). */
  drift?: number;
  /** Steady-state particle size multiplier. */
  size?: number;
  /** Steady-state random spread, in sample pixels. */
  randomness?: number;
  /** Steady-state depth (z displacement). */
  depth?: number;
  /** Radius of the pointer's push, in CSS pixels. */
  touchRadiusPx?: number;
  /** Brightness (0 to 255) below which a pixel is not a particle. */
  threshold?: number;
  /** Play the forming animation. Off when the particles are rebuilt after a resize. */
  intro?: boolean;
  /** Sweep across the particles when they come into view (no hover needed on touch screens). */
  autoSweep?: boolean;
  /** Element whose pointer and touch input moves the particles (defaults to the canvas host). */
  interactionTarget?: HTMLElement | null;
  /** Highest device pixel ratio to render at. */
  maxPixelRatio?: number;
  /** Stops the loop while true (for example once the field has faded out of sight). */
  paused?: boolean;
  className?: string;
  onReady?: () => void;
  onError?: (error: unknown) => void;
}

const FPS = 30;
const SWEEP_MS = 1600;
const SWEEP_COOLDOWN_MS = 6000;
/** The forming animation: where each value starts, and how long it takes to settle. */
const INTRO = { random: 1, depth: 40, size: 0.5, sizeMs: 1200, depthMs: 1600 };

const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
const easeOutQuart = (t: number): number => 1 - (1 - t) ** 4;
const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

export function InteractiveParticlesGL({
  source,
  maxDimension = 320,
  color = "#ffffff",
  midColor = "#ffffff",
  hotColor = "#ffffff",
  whiteHotColor,
  drift = 0,
  size = 1.2,
  randomness = 1.8,
  depth = 3,
  touchRadiusPx = 80,
  threshold = 34,
  intro = true,
  autoSweep = true,
  interactionTarget,
  maxPixelRatio = 2,
  paused = false,
  className,
  onReady,
  onError,
}: InteractiveParticlesProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Callbacks in refs, so a parent re-render never rebuilds the field.
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };
  // Paused in a ref as well, so pausing never rebuilds the field; wake re-runs the loop check.
  const pausedRef = useRef(paused);
  const wakeRef = useRef<() => void>(() => {});
  useEffect(() => {
    pausedRef.current = paused;
    wakeRef.current();
  }, [paused]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    let disposed = false;
    let renderer: ParticleRenderer | null = null;
    let trail: TouchTrail | null = null;
    let rect = canvas.getBoundingClientRect();
    let introStart = -Infinity;
    const motion: Motion = { time: 0, random: randomness, depth, size };
    const pixelRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);

    const fail = (error: unknown) => {
      if (!disposed) callbacks.current.onError?.(error);
    };

    const applySize = () => {
      const width = host.clientWidth || 1;
      const height = host.clientHeight || 1;
      rect = canvas.getBoundingClientRect();
      renderer?.setSize(width, height, pixelRatio);
      trail?.setRadius((touchRadiusPx / Math.max(1, width)) * (trail?.width ?? 1));
    };

    // ---- input: page-level, so the canvas never blocks clicks or vertical scrolling ----
    const toUv = (clientX: number, clientY: number) => ({
      x: (clientX - rect.left) / rect.width,
      y: 1 - (clientY - rect.top) / rect.height,
    });
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !trail) return; // touches arrive through touchmove
      const { x, y } = toUv(e.clientX, e.clientY);
      trail.addTouch(x, y);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!trail) return;
      rect = canvas.getBoundingClientRect();
      const { x, y } = toUv(e.clientX, e.clientY);
      trail.addTouch(x, y, 1); // a tap sends one full-strength pulse
    };
    const onTouchMove = (e: TouchEvent) => {
      const point = e.touches[0];
      if (!point || !trail) return;
      rect = canvas.getBoundingClientRect();
      const { x, y } = toUv(point.clientX, point.clientY);
      trail.addTouch(x, y);
    };
    const target = interactionTarget ?? host;
    target.addEventListener("pointermove", onPointerMove);
    target.addEventListener("pointerdown", onPointerDown);
    target.addEventListener("touchmove", onTouchMove, { passive: true });

    // ---- the automatic sweep: a soft wave across the name ----
    let sweepStart = -Infinity;
    let lastSweep = -Infinity;
    const startSweep = (delay = 0) => {
      const at = performance.now() + delay;
      if (!autoSweep || at - lastSweep < SWEEP_COOLDOWN_MS) return;
      sweepStart = at;
      lastSweep = at;
      // The hero's light rays lean into the sweep as it passes (one light, not two).
      const detail: HeroSweep = { start: at, duration: SWEEP_MS };
      window.dispatchEvent(new CustomEvent(HERO_SWEEP_EVENT, { detail }));
    };
    const stepSweep = (now: number) => {
      const t = (now - sweepStart) / SWEEP_MS;
      if (!trail || t < 0 || t > 1) return;
      trail.addTouch(-0.05 + t * 1.1, 0.5 + 0.22 * Math.sin(t * Math.PI * 2));
    };

    // ---- the forming animation, eased in the loop ----
    const stepIntro = (now: number) => {
      const elapsed = now - introStart;
      const sizeT = easeOutCubic(Math.min(1, Math.max(0, elapsed / INTRO.sizeMs)));
      const depthT = easeOutQuart(Math.min(1, Math.max(0, elapsed / INTRO.depthMs)));
      motion.size = lerp(INTRO.size, size, sizeT);
      motion.random = lerp(INTRO.random, randomness, sizeT);
      motion.depth = lerp(INTRO.depth, depth, depthT);
    };

    // ---- build ----
    const build = async () => {
      try {
        const sample = await readSource(source, maxDimension);
        if (disposed) return;
        const particles = buildParticles(sample, threshold);
        trail = new TouchTrail(sample.width / sample.height);
        renderer = new ParticleRenderer(canvas, particles, sample, trail, {
          color: hexToRgb(color),
          midColor: hexToRgb(midColor),
          hotColor: hexToRgb(hotColor),
          whiteHot: hexToRgb(whiteHotColor ?? hotColor),
          drift,
        });
        host.dataset.count = String(particles.count); // for audits: how many particles
        host.dataset.renderer = "webgl";
        if (intro) introStart = performance.now();
        stepIntro(performance.now());
        applySize();
        renderer.render(motion);
        callbacks.current.onReady?.();
        startSweep(intro ? 1400 : 0);
        updateLoop();
      } catch (error) {
        fail(error);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      fail(new Error("WebGL context lost"));
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    const resizeObserver = new ResizeObserver(applySize);
    resizeObserver.observe(host);

    // ---- loop: 30 fps, and nothing at all while offscreen, paused or in a background tab ----
    let inView = true;
    let frame = 0;
    let lastFrame = 0;
    const renderFrame = (now: number) => {
      frame = requestFrame(renderFrame);
      if (!renderer || now - lastFrame < 1000 / FPS) return;
      // Seconds since the last frame, capped so a resumed loop never jumps.
      const delta = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0;
      lastFrame = now;
      stepSweep(now);
      stepIntro(now);
      trail?.update();
      motion.time += delta;
      renderer.render(motion);
    };
    const updateLoop = () => {
      cancelFrame(frame);
      frame = 0;
      if (disposed || !inView || pausedRef.current || document.hidden || !renderer) return;
      lastFrame = 0; // no time jump on resume
      frame = requestFrame(renderFrame);
    };
    const visibility = new IntersectionObserver(
      ([entry]) => {
        const wasInView = inView;
        inView = entry.isIntersecting;
        if (inView && !wasInView) startSweep(200);
        updateLoop();
      },
      { rootMargin: "120px" },
    );
    visibility.observe(host);
    wakeRef.current = updateLoop;
    document.addEventListener("visibilitychange", updateLoop);
    void build();

    return () => {
      disposed = true;
      wakeRef.current = () => {};
      cancelFrame(frame);
      visibility.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", updateLoop);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("pointerdown", onPointerDown);
      target.removeEventListener("touchmove", onTouchMove);
      renderer?.dispose();
    };
  }, [source, maxDimension, color, midColor, hotColor, whiteHotColor, drift, size, randomness, depth, touchRadiusPx, threshold, intro, autoSweep, interactionTarget, maxPixelRatio]);

  return (
    <span ref={hostRef} className={className} aria-hidden="true">
      <canvas ref={canvasRef} />
    </span>
  );
}

export default InteractiveParticlesGL;
