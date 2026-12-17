import { useEffect, useState, type RefObject } from "react";
import { PORTRAIT } from "./portrait";

export type LensMode = "off" | "live" | "parked";

interface Point {
  x: number;
  y: number;
}

/** The lens's radius as a share of the frame's width, and its smallest size in px. */
const RADIUS_SHARE = 0.25;
const MIN_RADIUS = 56;
/** A critically damped spring: quick to follow, never overshooting. */
const STIFFNESS = 140;
const DAMPING = 2 * Math.sqrt(STIFFNESS);
/** After a finger lets go, the lens waits this long before gliding back to its scroll place. */
const TOUCH_HOLD_MS = 2400;
/** The glide played once if the figure is already in place when it first comes into view. */
const ENTRY_GLIDE_MS = 1400;
/** How far the figure rises as it enters, in px. */
const PARALLAX_PX = 56;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Drives the glass lens over the About portrait with CSS variables set in rAF:
 * --lx, --ly (the lens centre, px), --lr (its radius, px), --rise (the parallax, px).
 * Scroll glides it from a corner to the face as the figure enters; a mouse over the figure
 * leads it (spring damped); a finger drags it (vertical swipes still scroll the page).
 * Reduced motion: no loop at all, the lens parked on the face.
 */
export function useGlassLens(frameRef: RefObject<HTMLElement | null>): LensMode {
  const [mode, setMode] = useState<LensMode>("off");

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMode(prefersReducedMotion() ? "parked" : "live");
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || mode === "off") return;

    const size = () => ({ w: frame.clientWidth || 1, h: frame.clientHeight || 1 });
    const write = (p: Point, rise: number) => {
      const { w } = size();
      frame.style.setProperty("--lx", `${p.x.toFixed(1)}px`);
      frame.style.setProperty("--ly", `${p.y.toFixed(1)}px`);
      frame.style.setProperty("--lr", `${Math.max(MIN_RADIUS, w * RADIUS_SHARE).toFixed(1)}px`);
      frame.style.setProperty("--rise", `${rise.toFixed(1)}px`);
    };
    const at = (share: Point): Point => {
      const { w, h } = size();
      return { x: share.x * w, y: share.y * h };
    };

    if (mode === "parked") {
      const park = () => write(at(PORTRAIT.face), 0);
      park();
      const observer = new ResizeObserver(park);
      observer.observe(frame);
      return () => observer.disconnect();
    }

    // ---- live ----
    let pos = at(PORTRAIT.start);
    let vel: Point = { x: 0, y: 0 };
    let pointer: Point | null = null; // a mouse over the frame, or a finger's last place
    let touchHeldUntil = 0;
    let entryGlideStart = -Infinity;
    let seenInView = false;
    let inView = false;
    let raf = 0;
    let last = 0;
    let written = { x: NaN, y: NaN, rise: NaN, w: NaN };

    /** 0 as the frame's top meets the viewport's bottom, 1 once its centre reaches the middle. */
    const progress = (): number => {
      const rect = frame.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      return clamp01((vh - rect.top) / (vh / 2 + rect.height / 2));
    };

    const scrollTarget = (p: number, now: number): Point => {
      const glide = Math.min(easeOutCubic(p), easeOutCubic(clamp01((now - entryGlideStart) / ENTRY_GLIDE_MS)));
      const from = at(PORTRAIT.start);
      const to = at(PORTRAIT.face);
      return { x: lerp(from.x, to.x, glide), y: lerp(from.y, to.y, glide) };
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;
      const p = progress(); // read layout first, then write
      const target = pointer && (touchHeldUntil === 0 || now < touchHeldUntil) ? pointer : scrollTarget(p, now);
      if (touchHeldUntil && now >= touchHeldUntil) {
        pointer = null;
        touchHeldUntil = 0;
      }
      vel = {
        x: (vel.x + (target.x - pos.x) * STIFFNESS * dt) * Math.max(0, 1 - DAMPING * dt),
        y: (vel.y + (target.y - pos.y) * STIFFNESS * dt) * Math.max(0, 1 - DAMPING * dt),
      };
      pos = { x: pos.x + vel.x * dt, y: pos.y + vel.y * dt };
      const rise = (1 - easeOutCubic(p)) * PARALLAX_PX;
      const { w } = size();
      // At rest, write nothing: no style change, so the masked photo is not repainted.
      const moved =
        Math.abs(pos.x - written.x) > 0.05 || Math.abs(pos.y - written.y) > 0.05 ||
        Math.abs(rise - written.rise) > 0.05 || w !== written.w;
      if (moved) {
        write(pos, rise);
        written = { x: pos.x, y: pos.y, rise, w };
      }
      if (inView) raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (!raf && inView) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    const local = (e: PointerEvent): Point => {
      const rect = frame.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" && !frame.hasPointerCapture(e.pointerId)) return;
      pointer = local(e);
      touchHeldUntil = e.pointerType === "touch" ? Infinity : 0;
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      pointer = local(e);
      touchHeldUntil = Infinity;
      frame.setPointerCapture(e.pointerId);
    };
    const onRelease = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      touchHeldUntil = performance.now() + TOUCH_HOLD_MS;
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType !== "touch") pointer = null;
    };
    frame.addEventListener("pointermove", onMove);
    frame.addEventListener("pointerdown", onDown);
    frame.addEventListener("pointerup", onRelease);
    frame.addEventListener("pointercancel", onRelease); // the page took the swipe to scroll
    frame.addEventListener("pointerleave", onLeave);

    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView && !seenInView) {
        seenInView = true;
        // Already in place (a link straight to #about): play the glide once on a timer.
        if (progress() >= 1) entryGlideStart = performance.now();
        else entryGlideStart = -Infinity;
      }
      if (inView) start();
    });
    visibility.observe(frame);
    write(pos, PARALLAX_PX);

    return () => {
      cancelAnimationFrame(raf);
      visibility.disconnect();
      frame.removeEventListener("pointermove", onMove);
      frame.removeEventListener("pointerdown", onDown);
      frame.removeEventListener("pointerup", onRelease);
      frame.removeEventListener("pointercancel", onRelease);
      frame.removeEventListener("pointerleave", onLeave);
    };
  }, [frameRef, mode]);

  return mode;
}
