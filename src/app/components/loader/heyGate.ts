/**
 * The "Hey!" greeting on a first visit (the loader itself is in heyLoader.ts, its own chunk).
 * It never holds the page back: the prerendered page paints and hydrates as usual, and the
 * greeting is laid over it only if every condition holds:
 *  - JavaScript runs (without it this never starts),
 *  - it is the first page of the browser session (sessionStorage),
 *  - the screen is wider than a phone (PHONE_QUERY): on a phone it would cost the first load
 *    more than it gives,
 *  - the visitor has not asked for reduced motion and the device has hardware WebGL 2,
 *  - its code arrives within LOAD_DEADLINE_MS; otherwise it is skipped without a trace.
 * It lasts about 2 s (held 1.65 s, or until the hero is ready if that is later, at most 1.9 s,
 * then a 0.35 s fade), and a click, tap, key, wheel, touch or scroll ends it at once.
 */
import { hasWebGL2 } from "../effects/useEffectGate";

const SEEN_KEY = "hey-seen";
const LOAD_DEADLINE_MS = 800;
/** Phone widths, the same switch as the nav (nav.css, 48rem). */
const PHONE_QUERY = "(max-width: 47.99rem)";
export const HERO_READY_EVENT = "hero:ready";

function firstVisit(): boolean {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false;
    sessionStorage.setItem(SEEN_KEY, "1");
    return true;
  } catch {
    return false; // storage blocked: no greeting rather than one on every page
  }
}

export function startHeyGreeting(): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (window.matchMedia(PHONE_QUERY).matches) return;
  if (!firstVisit() || !hasWebGL2()) return;
  const asked = performance.now();
  import("./heyLoader")
    .then(({ runHey }) => {
      if (performance.now() - asked > LOAD_DEADLINE_MS) return;
      const heroReady = () => document.querySelector(".hero")?.hasAttribute("data-ready") ?? true;
      runHey({ heroReady, readyEvent: HERO_READY_EVENT });
    })
    .catch(() => {
      /* the greeting is optional: the page is already there */
    });
}
