/**
 * One shared frame loop for the hero's WebGL effects (the particle name and the light rays):
 * a single requestAnimationFrame per frame calls every subscriber, so the two draw on the same
 * frames instead of each waking the browser on its own. Same contract as requestAnimationFrame:
 * the callback runs once, with the frame's timestamp, and must ask again for the next frame.
 */
type FrameCallback = (now: number) => void;

let nextId = 1;
let native = 0;
let queue = new Map<number, FrameCallback>();

function run(now: number): void {
  native = 0;
  const due = queue;
  queue = new Map();
  due.forEach((callback) => callback(now));
}

export function requestFrame(callback: FrameCallback): number {
  const id = nextId++;
  queue.set(id, callback);
  if (!native) native = requestAnimationFrame(run);
  return id;
}

export function cancelFrame(id: number): void {
  if (!id) return;
  queue.delete(id);
  if (!queue.size && native) {
    cancelAnimationFrame(native);
    native = 0;
  }
}

/** The particle name's colour sweep, so the light rays can lean into it as it passes. */
export interface HeroSweep {
  /** performance.now() time the sweep starts (it may be in the future). */
  start: number;
  duration: number;
}

export const HERO_SWEEP_EVENT = "hero:sweep";
