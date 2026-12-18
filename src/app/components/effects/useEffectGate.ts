import { useEffect, useState, type RefObject } from "react";

/**
 * Shared gate for the decorative effects (the electric border now, the projects' WebGL later).
 * An effect only loads when its element is near the viewport, the browser has WebGL 2, the
 * visitor has not asked for reduced motion or data saving, and the device is not very low-end.
 * Anything else keeps today's static version, which is what the prerendered HTML shows anyway.
 */

interface NavigatorHints {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

const MIN_MEMORY_GB = 2;
const DEFAULT_MARGIN = "600px";

let webgl2Cache: boolean | null = null;

/** Renderers that draw WebGL on the CPU: no GPU behind them, so the effects stay off. */
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/**
 * True when a hardware-accelerated WebGL 2 context can be created. A software renderer (a
 * blocklisted GPU driver, SwiftShader, llvmpipe, Microsoft Basic Render) is refused: either it
 * reports a major performance caveat, or its name gives it away. The probe context is released
 * at once.
 */
export function hasWebGL2(): boolean {
  if (webgl2Cache !== null) return webgl2Cache;
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const renderer = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    webgl2Cache = gl !== null && !SOFTWARE_RENDERER.test(renderer);
  } catch {
    webgl2Cache = false;
  }
  return webgl2Cache;
}

function deviceAllows(checkMemory: boolean): boolean {
  const hints = navigator as Navigator & NavigatorHints;
  if (hints.connection?.saveData) return false;
  if (checkMemory && (hints.deviceMemory ?? MIN_MEMORY_GB) < MIN_MEMORY_GB) return false;
  return hasWebGL2();
}

/** Phones and small tablets: the effects run a lighter profile there. */
export function isLiteDevice(): boolean {
  return window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
}

/**
 * True once the element has come within `margin` of the viewport and the device can afford a
 * WebGL effect. It stays true after that (the effect pauses itself off screen), and turns false
 * again if the visitor switches on reduced motion.
 */
export function useEffectGate(
  ref: RefObject<Element | null>,
  margin = DEFAULT_MARGIN,
  /** False for an effect that measures its own frame rate instead (the Work carousel). */
  checkMemory = true,
): boolean {
  const [near, setNear] = useState(false);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: margin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, margin, near]);

  useEffect(() => {
    if (!near) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const decide = () => setAllowed(!motion.matches && deviceAllows(checkMemory));
    decide();
    motion.addEventListener("change", decide);
    return () => motion.removeEventListener("change", decide);
  }, [near, checkMemory]);

  return allowed;
}
