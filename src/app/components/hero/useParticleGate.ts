import { useEffect, useState } from "react";

const IDLE_TIMEOUT_MS = 2000;
const MIN_CORES = 4;
const MIN_MEMORY_GB = 4;

interface NavigatorHints {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

/** WebGL, enough hardware, no data saver and no reduced-motion request. */
function canAffordParticles(): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const hints = navigator as Navigator & NavigatorHints;
  if (hints.connection?.saveData) return false;
  if ((navigator.hardwareConcurrency ?? MIN_CORES) < MIN_CORES) return false;
  if ((hints.deviceMemory ?? MIN_MEMORY_GB) < MIN_MEMORY_GB) return false;
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") ?? probe.getContext("webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

/**
 * True once the page has loaded, the main thread is idle and the device can afford the
 * particle name. Turns false again if the visitor switches on reduced motion.
 */
export function useParticleGate(): boolean {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let idleId = 0;
    let timerId = 0;

    const decide = () => setAllowed(canAffordParticles());
    const schedule = () => {
      if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(decide, { timeout: IDLE_TIMEOUT_MS });
      else timerId = window.setTimeout(decide, 200);
    };
    const onMotionChange = () => (motion.matches ? setAllowed(false) : schedule());

    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    motion.addEventListener("change", onMotionChange);

    return () => {
      window.removeEventListener("load", schedule);
      motion.removeEventListener("change", onMotionChange);
      if (idleId) window.cancelIdleCallback(idleId);
      if (timerId) window.clearTimeout(timerId);
    };
  }, []);

  return allowed;
}
