import { useEffect, useState, type RefObject } from "react";

/**
 * The page's WebGL context budget: at most MAX_CONTEXTS live at once (the hero's particles and
 * rays count two; the Work carousel, the contact card's electric border, the aurora ending and
 * the first-visit greeting one each).
 *
 * An effect holds a lease while its element is near the screen. A lease is let go a while after
 * its element has left the screen (RELEASE_MS), and the effect unmounts, which releases its
 * context (loseContext in each effect's cleanup). When a lease is asked for and the budget is
 * full, the lease whose element has been off screen longest is taken back first; one that is on
 * screen is never taken back, so the newcomer waits (and its static fallback stays) until room
 * is made.
 */
export const MAX_CONTEXTS = 2;
const RELEASE_MS = 3000;
const NEAR_MARGIN = "60% 0px";

interface Lease {
  cost: number;
  visible: boolean;
  lastSeen: number;
  wanted: boolean;
  granted: boolean;
  notify: (granted: boolean) => void;
}

const leases = new Map<number, Lease>();
let nextId = 1;

function settle(): void {
  let used = 0;
  leases.forEach((lease) => {
    if (lease.granted) used += lease.cost;
  });
  // Visible effects first, then the one that has waited near the screen longest.
  const waiting = [...leases.values()].filter((l) => l.wanted && !l.granted).sort((a, b) => Number(b.visible) - Number(a.visible));
  for (const lease of waiting) {
    while (used + lease.cost > MAX_CONTEXTS) {
      const victim = [...leases.values()]
        .filter((l) => l.granted && !l.visible && l !== lease)
        .sort((a, b) => a.lastSeen - b.lastSeen)[0];
      if (!victim) break;
      victim.granted = false;
      used -= victim.cost;
      victim.notify(false);
    }
    if (used + lease.cost <= MAX_CONTEXTS) {
      lease.granted = true;
      used += lease.cost;
      lease.notify(true);
    }
  }
}

/** For code outside React (the greeting): returns a handle, or null if the budget has no room. */
export function takeContexts(cost = 1): { release: () => void } | null {
  const id = nextId++;
  const lease: Lease = { cost, visible: true, lastSeen: performance.now(), wanted: true, granted: false, notify: () => {} };
  leases.set(id, lease);
  settle();
  if (!lease.granted) {
    leases.delete(id);
    return null;
  }
  return {
    release: () => {
      leases.delete(id);
      settle();
    },
  };
}

/** Live contexts in use now (for the checks). */
export function contextsInUse(): number {
  let used = 0;
  leases.forEach((lease) => {
    if (lease.granted) used += lease.cost;
  });
  return used;
}

/**
 * True while the effect on `ref` may hold `cost` WebGL contexts. Asks once the element is within
 * NEAR_MARGIN of the screen and `enabled` is true; lets go RELEASE_MS after it has gone further.
 */
export function useGLLease(ref: RefObject<Element | null>, enabled: boolean, cost = 1): boolean {
  const [granted, setGranted] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) {
      setGranted(false);
      return;
    }
    const id = nextId++;
    const lease: Lease = { cost, visible: false, lastSeen: 0, wanted: false, granted: false, notify: setGranted };
    leases.set(id, lease);
    let timer = 0;

    const near = new IntersectionObserver(
      (entries) => {
        const isNear = entries.some((e) => e.isIntersecting);
        window.clearTimeout(timer);
        if (isNear) {
          if (!lease.wanted) {
            lease.wanted = true;
            settle();
          }
        } else if (lease.wanted) {
          timer = window.setTimeout(() => {
            lease.wanted = false;
            if (lease.granted) {
              lease.granted = false;
              setGranted(false);
            }
            settle();
          }, RELEASE_MS);
        }
      },
      { rootMargin: NEAR_MARGIN },
    );
    const seen = new IntersectionObserver((entries) => {
      lease.visible = entries.some((e) => e.isIntersecting);
      lease.lastSeen = performance.now();
      if (lease.visible && lease.wanted && !lease.granted) settle();
    });
    near.observe(el);
    seen.observe(el);

    return () => {
      window.clearTimeout(timer);
      near.disconnect();
      seen.disconnect();
      leases.delete(id);
      setGranted(false);
      settle();
    };
  }, [ref, enabled, cost]);

  return granted;
}
