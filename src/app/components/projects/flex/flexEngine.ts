/*
 * The Work carousel's WebGL 2 renderer (see FlexCarouselGL.tsx for the licence and credit).
 * Plain WebGL 2, no library. Settings follow the owner's chosen React Bits values: preset liquid,
 * intro rise, cardHeight 0.5, gap 12, squeeze 0.2, fit natural, radius 0, lensWidth 0.74,
 * lensHeight 1.18, tilt 62, roundness 1, bend 0.34, reach 0.38, curl twist, dispersion 0.45,
 * liquid 0, no follow-cursor, no autoplay, no wheel capture.
 *
 * It draws only when something changed (a dirty flag), pauses off screen and in hidden tabs, caps
 * the pixel ratio and the canvas at a pixel budget (lower on phones and tablets), uses textures
 * downscaled to the card's drawn size and no mipmaps. A watchdog gives up only on a measured,
 * sustained low frame rate: it skips a warm-up, never counts time spent paused, and ignores
 * single hitches. The caller falls back to the CSS carousel on that, on a lost context, on a
 * failed picture or on any start-up failure.
 */
import { CARD_FRAGMENT, CARD_VERTEX, LENS_VERTEX, lensFragment } from "./flexShader";

export interface FlexHandle {
  /** Glide to card `index` along the shortest way round the row (instantly on the first call). */
  setActive: (index: number) => void;
  /** The finger's or mouse's sideways drag in px, 0 when let go. */
  setDrag: (px: number) => void;
  /** The card under a point in client px, or -1. */
  hit: (clientX: number, clientY: number) => number;
  destroy: () => void;
}

export interface FlexOptions {
  /** Phones and tablets: a lower pixel ratio, a smaller budget and fewer colour-split taps. */
  lite: boolean;
  /** The cards' placeholder colour (0..1 RGB). */
  base: [number, number, number];
  /** Width over height of the pictures until each has loaded. */
  aspect: number;
  onReady: () => void;
  onLost: () => void;
}

interface Card {
  tex: WebGLTexture;
  image: [number, number];
  ready: number;
  loaded: boolean;
}

const SETTINGS = {
  cardHeight: 0.5,
  gap: 12,
  squeeze: 0.2,
  lensWidth: 0.74,
  lensHeight: 1.18,
  tilt: 62,
  bend: 0.34,
  reach: 0.38,
  dispersion: 0.45,
};
/** The reference stage is about 1.86 times as wide as it is tall: the lens is sized on that, so
    a wide screen bends the row as the reference does, and never narrower than the centre card. */
const LENS_BASIS_ASPECT = 1.86;
const LENS_MIN_CARDS = 2.4;
const PROFILE = {
  desk: { budget: 2.4e6, maxRatio: 2, taps: 12 },
  lite: { budget: 1.2e6, maxRatio: 1.5, taps: 6 },
};
/** The spring that moves the strip, in px: a short glide with a hint of give. */
const STIFFNESS = 95;
const DAMPING = 2 * Math.sqrt(STIFFNESS) * 0.86;
/** Intro "rise": the cards come up from below, nearest first, and the lens eases in. */
const INTRO_S = 2.1;
/** Watchdog: skip WARMUP animated frames after every start or resume, ignore frames longer than
    HITCH_MS (a tab switch, a scroll stall, a collection), then judge WINDOW frames at a time: give
    up only if SLOW_SHARE of them took longer than SLOW_MS (under about 25 frames a second). A
    display or battery saver capped at 30 frames a second passes. */
const WARMUP = 30;
const HITCH_MS = 250;
const WINDOW = 45;
const SLOW_MS = 40;
const SLOW_SHARE = 0.7;

const clamp01 = (v: number): number => Math.min(Math.max(v, 0), 1);
const wrap = (v: number, size: number): number => ((((v + size / 2) % size) + size) % size) - size / 2;
const easeOutQuint = (v: number): number => 1 - Math.pow(1 - clamp01(v), 5);
const easeInOut = (v: number): number => {
  const t = clamp01(v);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram | null {
  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ].map(([type, src]) => {
    const shader = gl.createShader(type as number)!;
    gl.shaderSource(shader, src as string);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.bindAttribLocation(program, 0, "aPos");
  gl.linkProgram(program);
  shaders.forEach((shader) => gl.deleteShader(shader));
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function uniforms(gl: WebGL2RenderingContext, program: WebGLProgram, names: string[]) {
  return Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])) as Record<string, WebGLUniformLocation | null>;
}

function buffer(gl: WebGL2RenderingContext, data: number[]): WebGLVertexArrayObject {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return vao;
}

function emptyTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  return tex;
}

/** The row's geometry in CSS px for a stage of `height`. */
function layout(cards: Card[], height: number) {
  const cardH = Math.max(24, SETTINGS.cardHeight * height);
  const widths = cards.map((card) => (card.image[0] / card.image[1]) * cardH);
  const centers: number[] = [];
  let cursor = 0;
  for (const w of widths) {
    centers.push(cursor + w / 2);
    cursor += w + SETTINGS.gap;
  }
  return { cardH, widths, centers, loop: Math.max(cursor, 1) };
}

/** Starts the renderer on `canvas`. Returns null if WebGL 2 or the shaders fail. */
export function startFlex(canvas: HTMLCanvasElement, sources: readonly string[], options: FlexOptions): FlexHandle | null {
  const profile = options.lite ? PROFILE.lite : PROFILE.desk;
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, alpha: true, depth: false, stencil: false });
  if (!gl) return null;
  const cardProgram = compile(gl, CARD_VERTEX, CARD_FRAGMENT);
  const lensProgram = compile(gl, LENS_VERTEX, lensFragment(profile.taps));
  if (!cardProgram || !lensProgram) return null;
  const cu = uniforms(gl, cardProgram, ["uRect", "uRes", "uTex", "uSize", "uImage", "uRatio", "uReady", "uAlpha", "uShift", "uBase"]);
  const lu = uniforms(gl, lensProgram, ["uScene", "uRes", "uRatio", "uCenter", "uHalf", "uAngle", "uInner", "uOuter", "uFlow", "uDispersion", "uStrength", "uSceneAlpha"]);
  const quad = buffer(gl, [-1, -1, 1, -1, -1, 1, 1, 1]);
  const tri = buffer(gl, [-1, -1, 3, -1, -1, 3]);
  const sceneTex = emptyTexture(gl);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const cards: Card[] = sources.map(() => ({ tex: emptyTexture(gl), image: [options.aspect, 1], ready: 0, loaded: false }));
  let width = 1;
  let height = 1;
  let ratio = 1;
  let geo = layout(cards, 1);
  let index = 0; // the active card
  let pos = 0; // px along the row under the centre
  let vel = 0;
  let goal = 0;
  let drag = 0;
  let lastPos = 0;
  let energy = 0;
  let started = false;
  let intro = -1; // seconds into the intro; -1 before it starts (nothing drawn)
  let inView = false;
  let drawn = false;
  let dirty = true;
  let raf = 0;
  let last = 0;
  let visible = true;
  let alive = true;
  let lostSent = false;
  let warm = 0;
  let probe = { frames: 0, slow: 0 };
  let boxes: { i: number; x0: number; x1: number; y0: number; y1: number }[] = [];

  function giveUp() {
    alive = false;
    cancelAnimationFrame(raf);
    raf = 0;
    if (lostSent) return;
    lostSent = true;
    options.onLost();
  }

  function kick() {
    if (!raf && alive && visible) raf = requestAnimationFrame(frame);
  }

  const relayout = () => {
    // Keep the active card where it is: carry the offset from its centre across.
    const offset = pos - geo.centers[index];
    const goalOffset = goal - geo.centers[index];
    geo = layout(cards, height);
    pos = geo.centers[index] + offset;
    goal = geo.centers[index] + goalOffset;
    lastPos = pos;
  };

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const cap = Math.sqrt(profile.budget / Math.max(1, w * h));
    ratio = Math.min(window.devicePixelRatio || 1, profile.maxRatio, cap);
    width = w;
    height = h;
    relayout();
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    dirty = true;
    kick();
  };

  const load = (src: string, card: Card) => {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    img
      .decode()
      .then(() => {
        const drawnW = (img.naturalWidth / img.naturalHeight) * SETTINGS.cardHeight * height * ratio * 1.08;
        const w = Math.max(1, Math.min(img.naturalWidth, Math.ceil(drawnW)));
        card.image = [img.naturalWidth, img.naturalHeight];
        return createImageBitmap(img, { resizeWidth: w, resizeHeight: Math.round((w * img.naturalHeight) / img.naturalWidth), resizeQuality: "high" });
      })
      .then((bitmap) => {
        if (!alive) return bitmap.close();
        gl.bindTexture(gl.TEXTURE_2D, card.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
        bitmap.close();
        card.loaded = true;
        relayout();
        dirty = true;
        kick();
      })
      .catch(() => {
        if (alive) giveUp(); // a picture failed to load: the CSS carousel shows the same set
      });
  };

  /** Pass 1: the cards into the offscreen target, far to near; `t` is the intro's progress. */
  const drawCards = (t: number) => {
    const homeX = width / 2;
    const homeY = height / 2;
    const at = pos - drag;
    const shrink = 1 - SETTINGS.squeeze * energy;
    const draws: { i: number; rel: number; x: number; y: number; w: number; h: number; alpha: number }[] = [];
    cards.forEach((_, i) => {
      const w = geo.widths[i];
      const baseRel = wrap(geo.centers[i] - at, geo.loop);
      for (let k = -2; k <= 2; k++) {
        const rel = baseRel + k * geo.loop;
        if (Math.abs(rel) - w / 2 > width / 2 + 40) continue;
        let y = homeY;
        let scale = shrink;
        let alpha = 1;
        if (t < 1) {
          const delay = Math.min(Math.abs(rel) / (width * 0.6), 1) * 0.34;
          const local = clamp01((t - delay) / 0.6);
          alpha = clamp01(local * 4);
          y += (1 - easeOutQuint(local)) * height * 0.62;
          scale *= 0.5 + 0.5 * easeInOut((local - 0.18) / 0.82);
        }
        if (alpha > 0.001) draws.push({ i, rel, x: homeX + rel, y, w: w * scale, h: geo.cardH * scale, alpha });
      }
    });
    draws.sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel));
    gl.useProgram(cardProgram);
    gl.bindVertexArray(quad);
    gl.uniform2f(cu.uRes, width, height);
    gl.uniform1f(cu.uRatio, ratio);
    gl.uniform3fv(cu.uBase, options.base);
    gl.uniform1i(cu.uTex, 0);
    gl.activeTexture(gl.TEXTURE0);
    boxes = [];
    for (const d of draws) {
      const card = cards[d.i];
      gl.bindTexture(gl.TEXTURE_2D, card.tex);
      gl.uniform4f(cu.uRect, d.x, d.y, d.w + 2, d.h + 2);
      gl.uniform2f(cu.uSize, d.w, d.h);
      gl.uniform2f(cu.uImage, card.image[0], card.image[1]);
      gl.uniform1f(cu.uReady, card.ready);
      gl.uniform1f(cu.uAlpha, d.alpha);
      gl.uniform1f(cu.uShift, Math.max(-1, Math.min(1, d.rel / (width * 0.75))));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      boxes.push({ i: d.i, x0: d.x - d.w / 2, x1: d.x + d.w / 2, y0: d.y - d.h / 2, y1: d.y + d.h / 2 });
    }
  };

  /** Pass 2: the target to the screen through the lens. */
  const drawLens = (strength: number) => {
    const basis = Math.max(Math.min(width, height * LENS_BASIS_ASPECT), geo.widths[index] * LENS_MIN_CARDS);
    const halfW = Math.max(1, (SETTINGS.lensWidth * basis) / 2);
    const halfH = Math.max(1, (SETTINGS.lensHeight * basis) / 2);
    const inner = Math.max(4, SETTINGS.reach * (halfW + halfH) * 0.5);
    gl.useProgram(lensProgram);
    gl.bindVertexArray(tri);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(lu.uScene, 0);
    gl.uniform2f(lu.uRes, width, height);
    gl.uniform1f(lu.uRatio, ratio);
    gl.uniform2f(lu.uCenter, width / 2, height / 2);
    gl.uniform2f(lu.uHalf, halfW, halfH);
    gl.uniform1f(lu.uAngle, (SETTINGS.tilt * Math.PI) / 180);
    gl.uniform1f(lu.uInner, inner);
    gl.uniform1f(lu.uOuter, inner * 1.6);
    gl.uniform1f(lu.uFlow, SETTINGS.bend * (halfW + halfH) * 0.45);
    gl.uniform1f(lu.uDispersion, SETTINGS.dispersion * 0.12);
    gl.uniform1f(lu.uStrength, strength);
    gl.uniform1f(lu.uSceneAlpha, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const draw = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const t = intro < 0 ? 0 : clamp01(intro / INTRO_S);
    if (intro >= 0) drawCards(t);
    else boxes = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    drawLens(intro < 0 ? 0 : easeInOut((t - 0.3) / 0.65));
  };

  /** Counts one animated frame of `ms`; false once the device has shown it is too slow. */
  const watch = (ms: number): boolean => {
    if (warm < WARMUP) {
      warm += 1;
      return true;
    }
    if (ms > HITCH_MS) return true;
    probe = { frames: probe.frames + 1, slow: probe.slow + (ms > SLOW_MS ? 1 : 0) };
    if (probe.frames < WINDOW) return true;
    const ok = probe.slow / WINDOW < SLOW_SHARE;
    probe = { frames: 0, slow: 0 };
    return ok;
  };

  /** Stops the loop; the next start begins a fresh warm-up and never counts the pause. */
  const pause = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    warm = 0;
  };

  /** Advances the strip's spring, the squeeze energy, the picture fades and the intro. */
  const step = (dt: number): boolean => {
    let moving = false;
    const steps = Math.ceil(dt * 240);
    for (let k = 0; k < steps; k++) {
      vel += (STIFFNESS * (goal - pos) - DAMPING * vel) * (dt / steps);
      pos += vel * (dt / steps);
    }
    if (Math.abs(goal - pos) < 0.05 && Math.abs(vel) < 0.5) {
      pos = goal;
      vel = 0;
    } else moving = true;
    const travel = Math.abs(pos - lastPos) / Math.max(dt, 1e-3);
    lastPos = pos;
    const target = Math.min(travel / 2600, 1);
    energy += (target - energy) * (1 - Math.exp(-dt / (target > energy ? 0.07 : 0.35)));
    if (energy > 0.001) moving = true;
    else energy = 0;
    for (const card of cards) {
      if (card.loaded && card.ready < 1) {
        card.ready = Math.min(1, card.ready + dt / 0.45);
        moving = true;
      }
    }
    if (intro >= 0 && intro < INTRO_S) {
      intro = Math.min(INTRO_S, intro + dt);
      moving = true;
    }
    return moving;
  };

  function frame(now: number) {
    raf = 0;
    if (!alive) return;
    if (!visible) return pause();
    const ms = last ? now - last : 1000 / 60;
    if (last && !watch(ms)) return giveUp();
    last = now;
    const moving = step(Math.min(0.05, ms / 1000));
    if (moving || dirty) {
      dirty = false;
      draw();
      if (!drawn) {
        drawn = true;
        options.onReady();
      }
    }
    if (moving) raf = requestAnimationFrame(frame);
    else pause();
  }

  const beginIntro = () => {
    if (intro === -1 && started && inView) intro = 0;
  };
  // The intro waits until a good part of the stage is on screen.
  const io = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      visible = inView && !document.hidden;
      if (visible) {
        beginIntro();
        dirty = true;
        kick();
      }
    },
    { threshold: 0.3 },
  );
  io.observe(canvas);
  const onVisibility = () => {
    visible = inView && !document.hidden;
    if (visible) {
      dirty = true;
      kick();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const onContextLost = (event: Event) => {
    event.preventDefault();
    giveUp();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);

  resize();
  sources.forEach((src, i) => load(src, cards[i]));

  return {
    setActive(next) {
      const n = cards.length;
      index = ((next % n) + n) % n;
      const target = geo.centers[index];
      if (!started) {
        started = true;
        pos = goal = lastPos = target;
        beginIntro();
      } else {
        goal += wrap(target - goal, geo.loop);
      }
      dirty = true;
      kick();
    },
    setDrag(px) {
      drag = px;
      dirty = true;
      kick();
    },
    hit(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      const x = clientX - r.left;
      const y = clientY - r.top;
      for (let k = boxes.length - 1; k >= 0; k--) {
        const b = boxes[k];
        if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return b.i;
      }
      return -1;
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
