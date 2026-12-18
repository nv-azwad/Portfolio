/*
 * Adapted from Electric Border in React Bits (https://reactbits.dev), by David Haz.
 * The licence notice is in the header of ElectricBorder.tsx beside this file.
 *
 * The render loop, split out of the original component. Changes: two device profiles (phones get
 * fewer strands and arcs, a smaller pixel budget and margin, and 30 frames a second); only a
 * band round the card is shaded; a calm mode the card eases into once it is open (phones then
 * hold the last frame and stop); a watchdog times the first 40 frames and hands back to the
 * static border if the device is too slow; arcs are rate-limited so nothing flashes more than twice a
 * second; pointer listeners on window exist only while the card is on screen, and all
 * listeners go on destroy; the loop stops off screen and in hidden tabs; context loss hands
 * back to the static gradient border.
 */
import { VERTEX, fragmentSource } from "./electricShader";
import { clamp, nearestOn, pathOf, pointOn, type BorderPath } from "./electricPath";

export interface Profile {
  strands: number;
  arcs: number;
  pulses: number;
  margin: number;
  pixelBudget: number;
  maxRatio: number;
  fps: number;
  /** Frames a second once calm; 0 freezes on the last frame (no loop at all). */
  calmFps: number;
  /** The watchdog gives up if the first frames average slower than this. */
  slowMs: number;
}

export const FULL: Profile = { strands: 3, arcs: 3, pulses: 2, margin: 48, pixelBudget: 1.4e6, maxRatio: 2, fps: 60, calmFps: 30, slowMs: 37 };
export const LITE: Profile = { strands: 2, arcs: 2, pulses: 2, margin: 36, pixelBudget: 3e5, maxRatio: 1, fps: 30, calmFps: 0, slowMs: 50 };

/** The look while sealed, and once open. Calm keeps one slow strand and no arcs. */
const LIVELY = { speed: 1, strands: 3, intensity: 0.5, glow: 1.25, arcRate: 1 };
const CALM = { speed: 0.35, strands: 1, intensity: 0.32, glow: 0.85, arcRate: 0 };
const LOOK = { chaos: 0.45, spread: 0.55, thickness: 1.5, flicker: 0.15, cursorRadius: 90 };
const MIN_ARC_GAP_S = 0.5; // never more than two arcs a second
const CALM_SECONDS = 0.6;
/** Pixels deeper than this inside the card get no light worth drawing, so they are not shaded. */
const INSET = 44;
/** The watchdog times this many frames after the first against the profile's slowMs. */
const PROBE_FRAMES = 40;

export interface Colours {
  core: number[];
  glow: number[];
  glowB: number[];
  radius: number;
}

export interface Engine {
  setCalm(calm: boolean): void;
  destroy(): void;
}

interface Spark {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  bow: number;
  seed: number;
  born: number;
  life: number;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;

function link(gl: WebGL2RenderingContext, profile: Profile): { program: WebGLProgram; u: Uniforms } | null {
  const make = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  };
  const vs = make(gl.VERTEX_SHADER, VERTEX);
  const fs = make(gl.FRAGMENT_SHADER, fragmentSource(profile));
  const program = vs && fs ? gl.createProgram() : null;
  if (!vs || !fs || !program) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, "aPos");
  gl.linkProgram(program);
  // Only once linked: deleting a shader that is not attached frees it at once.
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const u: Uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(program, info.name);
  }
  return { program, u };
}

function spawnArc(path: BorderPath, margin: number, now: number, near: number | null): Spark {
  const span = Math.min(path.perimeter * 0.3, 60 + Math.random() * 90);
  const start = near ?? Math.random() * path.perimeter;
  const from = start - span * (0.2 + Math.random() * 0.6);
  const to = from + span;
  const a = pointOn(path, from);
  const b = pointOn(path, to);
  const mid = pointOn(path, (from + to) / 2);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const side = (-dy / length) * mid.nx + (dx / length) * mid.ny;
  const bow = Math.min(margin - 20, length * (0.14 + Math.random() * 0.16) + 5);
  return {
    ax: a.x, ay: a.y, bx: b.x, by: b.y,
    bow: side >= 0 ? bow : -bow,
    seed: 1 + Math.random() * 60,
    born: now,
    life: 0.35 + Math.random() * 0.45,
  };
}

/**
 * Uploads the band round the card as four quads (in clip space) and returns the vertex count:
 * the whole canvas less the inner rectangle [x0, x1] x [y0, y1], in CSS pixels from the top left.
 */
function uploadRing(
  gl: WebGL2RenderingContext,
  buffer: WebGLBuffer | null,
  w: number,
  h: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): number {
  const X = (x: number) => (x / w) * 2 - 1;
  const Y = (y: number) => 1 - (y / h) * 2;
  const quad = (ax: number, ay: number, bx: number, by: number) => [
    X(ax), Y(ay), X(bx), Y(ay), X(ax), Y(by),
    X(ax), Y(by), X(bx), Y(ay), X(bx), Y(by),
  ];
  const hollow = x1 - x0 > 8 && y1 - y0 > 8;
  const data = hollow
    ? [...quad(0, 0, w, y0), ...quad(0, y1, w, h), ...quad(0, y0, x0, y1), ...quad(x1, y0, w, y1)]
    : quad(0, 0, w, h);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  return data.length / 2;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);

/**
 * Starts the border on `canvas`, drawn round `container`. Returns null when WebGL 2 or the
 * shader is not available, so the caller keeps the static border. `onLost` fires on context loss.
 */
export function startElectric(
  canvas: HTMLCanvasElement,
  container: HTMLElement,
  profile: Profile,
  colours: Colours,
  onFirstFrame: () => void,
  onLost: () => void,
): Engine | null {
  const gl = canvas.getContext("webgl2", {
    alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power",
  });
  const linked = gl ? link(gl, profile) : null;
  if (!gl || !linked) return null;
  const { program, u } = linked;
  const vao = gl.createVertexArray();
  const ring = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, ring);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  let ringVertices = 0;
  const M = profile.margin;
  const arcEnds = new Float32Array(profile.arcs * 4);
  const arcShape = new Float32Array(profile.arcs * 4);
  const pulseData = new Float32Array(profile.pulses * 4);
  const size = { width: 1, height: 1, ratio: 1 };
  const pointer = { x: 0, y: 0, over: false, near: false };
  const hover = { x: 0, y: 0, vx: 0, vy: 0, power: 0 };
  const sparks: Spark[] = [];
  const pulses: { s: number; born: number }[] = [];
  let path = pathOf(1, 1, 0);
  let power = 0;
  let reveal = 0;
  let calmTarget = 0;
  let calm = 0;
  let time = Math.random() * 100;
  let lastArc = -Infinity;
  let raf = 0;
  let last = 0;
  let lastDraw = 0;
  let visible = false;
  let pageVisible = document.visibilityState !== "hidden";
  let lost = false;
  let resizePending = true;
  let drawn = false;
  let listening = false;
  let probeCount = 0;
  let probeStart = 0;

  const applyResize = () => {
    const width = Math.max(1, container.offsetWidth);
    const height = Math.max(1, container.offsetHeight);
    const cw = width + M * 2;
    const ch = height + M * 2;
    const ratio = Math.min(window.devicePixelRatio || 1, profile.maxRatio, Math.sqrt(profile.pixelBudget / (cw * ch)));
    const pw = Math.max(1, Math.round(cw * ratio));
    const ph = Math.max(1, Math.round(ch * ratio));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    canvas.style.top = `${-M}px`;
    canvas.style.left = `${-M}px`;
    size.width = width;
    size.height = height;
    size.ratio = pw / cw;
    path = pathOf(width, height, colours.radius);
    ringVertices = uploadRing(gl, ring, cw, ch, M + INSET, M + width - INSET, M + INSET, M + height - INSET);
  };

  const look = () => {
    const k = smooth(calm);
    return {
      speed: mix(LIVELY.speed, CALM.speed, k),
      strands: mix(LIVELY.strands, CALM.strands, k),
      intensity: mix(LIVELY.intensity, CALM.intensity, k),
      glow: mix(LIVELY.glow, CALM.glow, k),
      arcRate: mix(LIVELY.arcRate, CALM.arcRate, k),
    };
  };

  const render = (heat: number, l: ReturnType<typeof look>) => {
    const w = size.width + M * 2;
    const h = size.height + M * 2;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (power <= 0.001 && !sparks.length) return;
    gl.useProgram(program);
    gl.uniform2f(u.uSize, w, h);
    gl.uniform1f(u.uRatio, size.ratio);
    gl.uniform2f(u.uCenter, w / 2, h / 2);
    gl.uniform2f(u.uHalf, path.hx, path.hy);
    gl.uniform1f(u.uRadius, path.r);
    gl.uniform3f(u.uParam, path.ax, path.ay, path.vr);
    gl.uniform1f(u.uPerimeter, path.perimeter);
    const p = path.perimeter;
    gl.uniform4f(u.uCells, Math.max(1, Math.round(p / 75)), Math.max(2, Math.round(p / 25)), Math.max(3, Math.round(p / 9)), Math.max(4, Math.round(p / 4)));
    gl.uniform2f(u.uSoft, Math.max(1, Math.round(p / 150)), Math.max(1, Math.round(p / 50)));
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uPower, smooth(power));
    gl.uniform1f(u.uReveal, reveal);
    gl.uniform3f(u.uHover, hover.x + M, hover.y + M, heat);
    gl.uniform1f(u.uHoverRadius, LOOK.cursorRadius);
    gl.uniform4fv(u.uPulses, pulseData);
    gl.uniform3fv(u.uCore, colours.core);
    gl.uniform3fv(u.uGlowColor, colours.glow);
    gl.uniform3fv(u.uGlowColorB, colours.glowB);
    gl.uniform1f(u.uIntensity, l.intensity);
    gl.uniform1f(u.uGlow, l.glow);
    gl.uniform1f(u.uThickness, LOOK.thickness);
    gl.uniform1f(u.uStrands, Math.min(l.strands, profile.strands));
    gl.uniform1f(u.uChaos, LOOK.chaos);
    gl.uniform1f(u.uSpread, LOOK.spread);
    gl.uniform1f(u.uFlicker, LOOK.flicker);
    gl.uniform4fv(u.uArcEnds, arcEnds);
    gl.uniform4fv(u.uArcShape, arcShape);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, ringVertices);
  };

  const updateSparks = (dt: number, arcRate: number) => {
    for (let i = sparks.length - 1; i >= 0; i--) {
      if (time - sparks[i].born > sparks[i].life) sparks.splice(i, 1);
    }
    const roomy = sparks.length < profile.arcs && time - lastArc > MIN_ARC_GAP_S;
    if (roomy && reveal >= 1 && arcRate > 0.05) {
      const chance = dt * arcRate;
      let spark: Spark | null = null;
      if (Math.random() < chance * 4 * hover.power) {
        spark = spawnArc(path, M, time, nearestOn(path, hover.x - size.width / 2, hover.y - size.height / 2));
      } else if (Math.random() < chance * (0.5 + path.perimeter / 2400)) {
        spark = spawnArc(path, M, time, null);
      }
      if (spark) {
        sparks.push(spark);
        lastArc = time;
      }
    }
    const fit = smooth(power);
    for (let i = 0; i < profile.arcs; i++) {
      const o = i * 4;
      const spark = sparks[i];
      if (!spark) {
        arcShape[o + 1] = 0;
        continue;
      }
      const k = clamp((time - spark.born) / spark.life, 0, 1);
      arcEnds[o] = spark.ax + size.width / 2 + M;
      arcEnds[o + 1] = spark.ay + size.height / 2 + M;
      arcEnds[o + 2] = spark.bx + size.width / 2 + M;
      arcEnds[o + 3] = spark.by + size.height / 2 + M;
      arcShape[o] = spark.bow;
      arcShape[o + 1] = Math.sin(Math.PI * k) * fit;
      arcShape[o + 2] = spark.seed;
    }
  };

  const updatePulses = (now: number) => {
    for (let i = pulses.length - 1; i >= 0; i--) {
      if (now - pulses[i].born > 2200) pulses.splice(i, 1);
    }
    for (let i = 0; i < profile.pulses; i++) {
      const o = i * 4;
      const pulse = pulses[i];
      pulseData[o + 2] = pulse ? 1 : 0;
      if (!pulse) continue;
      pulseData[o] = pulse.s;
      pulseData[o + 1] = (now - pulse.born) / 1000;
    }
  };

  const updateHover = (dt: number) => {
    const engaged = pointer.near && calm < 0.5;
    if (engaged && hover.power < 0.01) {
      hover.x = pointer.x;
      hover.y = pointer.y;
      hover.vx = 0;
      hover.vy = 0;
    }
    hover.vx += ((pointer.x - hover.x) * 120 - hover.vx * 19) * dt;
    hover.vy += ((pointer.y - hover.y) * 120 - hover.vy * 19) * dt;
    hover.x += hover.vx * dt;
    hover.y += hover.vy * dt;
    hover.power += ((engaged ? 1 : 0) - hover.power) * (1 - Math.exp(-dt / (engaged ? 0.3 : 0.55)));
  };

  const frame = (now: number) => {
    raf = 0;
    if (lost) return;
    if (resizePending) {
      resizePending = false;
      applyResize();
    }
    const fps = calm > 0.95 && profile.calmFps > 0 ? profile.calmFps : profile.fps;
    // Skip a vsync when it comes early for the frame-rate cap (a 1 ms slack for timer jitter).
    if (drawn && now - lastDraw < 1000 / fps - 1) {
      raf = requestAnimationFrame(frame);
      return;
    }
    lastDraw = now;
    const dt = clamp((now - last) / 1000 || 0, 0, 0.06);
    last = now;
    calm = clamp(calm + (calmTarget ? dt : -dt) / CALM_SECONDS, 0, 1);
    const l = look();
    time += dt * l.speed;
    power += (1 - power) * (1 - Math.exp(-dt / 0.28));
    reveal = Math.min(1, reveal + dt / 0.9);
    updateHover(dt);
    updateSparks(dt, l.arcRate);
    updatePulses(now);
    render(hover.power, l);
    if (!drawn) {
      drawn = true;
      probeStart = now;
      onFirstFrame();
    } else if (probeCount < PROBE_FRAMES && ++probeCount === PROBE_FRAMES) {
      // Too slow for this device: clear, stop, and let the card show its static border again.
      if ((now - probeStart) / PROBE_FRAMES > profile.slowMs) return giveUp();
    }
    // A calm frame rate of 0 leaves the last frame on screen and stops the loop.
    const frozen = profile.calmFps === 0 && calm >= 1 && calmTarget === 1;
    if (visible && pageVisible && !frozen) raf = requestAnimationFrame(frame);
  };

  const giveUp = () => {
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    listen(false);
    onLost();
  };

  const wake = () => {
    if (raf || lost || !visible || !pageVisible) return;
    last = performance.now();
    // Time spent paused (off screen, hidden tab, frozen calm) must not count as slow frames.
    if (probeCount < PROBE_FRAMES) {
      probeCount = 0;
      probeStart = last;
    }
    raf = requestAnimationFrame(frame);
  };

  const locate = (event: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.over = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= rect.width && pointer.y <= rect.height;
    const m = M / 2;
    pointer.near = pointer.x >= -m && pointer.y >= -m && pointer.x <= rect.width + m && pointer.y <= rect.height + m;
  };
  const onPointerMove = (event: PointerEvent) => locate(event);
  const onPointerDown = (event: PointerEvent) => {
    locate(event);
    if (!pointer.over || calm > 0.5) return;
    pulses.push({ s: nearestOn(path, pointer.x - size.width / 2, pointer.y - size.height / 2), born: performance.now() });
    if (pulses.length > profile.pulses) pulses.shift();
  };
  const onLeave = () => {
    pointer.over = false;
    pointer.near = false;
  };
  const listen = (on: boolean) => {
    if (on === listening) return;
    listening = on;
    const method = on ? "addEventListener" : "removeEventListener";
    window[method]("pointermove", onPointerMove as EventListener, { passive: true } as AddEventListenerOptions);
    window[method]("pointerdown", onPointerDown as EventListener, { passive: true } as AddEventListenerOptions);
    document.documentElement[method]("pointerleave", onLeave);
    if (!on) onLeave();
  };

  const onContextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0;
    onLost();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);

  const resizeObserver = new ResizeObserver(() => {
    resizePending = true;
    wake();
  });
  resizeObserver.observe(container);
  const intersection = new IntersectionObserver(
    (entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      listen(visible);
      wake();
    },
    { rootMargin: `${M}px` },
  );
  intersection.observe(container);
  const onVisibility = () => {
    pageVisible = document.visibilityState !== "hidden";
    wake();
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    setCalm(next) {
      calmTarget = next ? 1 : 0;
      wake();
    },
    destroy() {
      cancelAnimationFrame(raf);
      raf = 0;
      lost = true;
      listen(false);
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      if (!gl.isContextLost()) {
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(ring);
        gl.deleteProgram(program);
        // Give the context back (the page keeps at most two, effects/glBudget.ts).
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    },
  };
}
