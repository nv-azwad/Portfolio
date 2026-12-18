import { useEffect, useState, type RefObject } from "react";

/** The share of the settle over which the particles fade out (and then stop drawing). */
const PARTICLE_FADE_SHARE = 0.3;

/** True when the browser can run the settle: scroll-driven animation and no reduced motion. */
function canSettle(): boolean {
  return (
    typeof CSS !== "undefined" &&
    CSS.supports("animation-timeline: scroll()") &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * The hero name settling into the nav's brand as the page scrolls out of the hero.
 *
 * The motion itself is pure CSS (hero.css and nav.css, on a scroll() timeline, transform and
 * opacity only). This hook only measures, on load and on resize, never on scroll:
 * - --settle-end: how far the page scrolls before the name's centre reaches the nav's centre.
 *   Because the name scrolls up with the page, it arrives at the nav's height by itself; the
 *   animation only has to slide it sideways and shrink it into the brand.
 * - --settle-dx, --settle-scale and --settle-origin on the name.
 * It marks the root with data-name-settle so the CSS runs only when the browser can ("stacked"
 * when the name sits on two lines, as on phones: the move is then shorter and the name has gone
 * before the one-line brand arrives), and reports when the particles have faded, so their WebGL
 * loop can stop.
 */
export function useNameSettle(
  nameRef: RefObject<HTMLElement | null>,
  sentinelRef: RefObject<HTMLElement | null>,
): { particlesFaded: boolean } {
  const [particlesFaded, setParticlesFaded] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const name = nameRef.current;
    const sentinel = sentinelRef.current;
    const brand = document.querySelector<HTMLElement>(".nav__brand");
    const brandText = brand?.querySelector<HTMLElement>(".nav__brand-text");
    if (!name || !sentinel || !brand || !brandText) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let observer: IntersectionObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const measure = () => {
      // Read the name's own layout, not the settle's transform of it.
      name.style.animation = "none";
      const box = name.getBoundingClientRect();
      const words = Array.from(name.querySelectorAll<HTMLElement>(".hero__word"), (w) => w.getBoundingClientRect());
      name.style.animation = "";
      if (!words.length) return;

      const left = Math.min(...words.map((r) => r.left));
      const right = Math.max(...words.map((r) => r.right));
      const top = Math.min(...words.map((r) => r.top));
      const bottom = Math.max(...words.map((r) => r.bottom));
      const textX = (left + right) / 2;
      const textY = (top + bottom) / 2;

      const pill = brand.getBoundingClientRect();
      const pillX = pill.left + pill.width / 2;
      const pillY = pill.top + pill.height / 2;
      const scale = parseFloat(getComputedStyle(brandText).fontSize) / parseFloat(getComputedStyle(name).fontSize);
      const end = Math.max(1, textY + window.scrollY - pillY);

      const stacked = words.some((r) => Math.abs(r.top - words[0].top) > r.height / 2);
      root.setAttribute("data-name-settle", stacked ? "stacked" : "line");
      root.style.setProperty("--settle-end", `${Math.round(end)}px`);
      name.style.setProperty("--settle-dx", `${Math.round(pillX - textX)}px`);
      name.style.setProperty("--settle-scale", scale.toFixed(4));
      name.style.setProperty("--settle-origin", `${Math.round(textX - box.left)}px ${Math.round(textY - box.top)}px`);
    };

    const start = () => {
      root.setAttribute("data-name-settle", "line");
      measure();
      void document.fonts?.ready.then(measure);
      resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(name);
      resizeObserver.observe(brand);
      // The sentinel sits where the particles have finished fading: once it has scrolled above
      // the screen, the particles are invisible and their loop can stop.
      sentinel.style.top = `calc(var(--settle-end) * ${PARTICLE_FADE_SHARE})`;
      observer = new IntersectionObserver(([entry]) => {
        setParticlesFaded(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      });
      observer.observe(sentinel);
    };

    const stop = () => {
      root.removeAttribute("data-name-settle");
      observer?.disconnect();
      resizeObserver?.disconnect();
      observer = null;
      resizeObserver = null;
      setParticlesFaded(false);
    };

    const update = () => {
      stop();
      if (canSettle()) start();
    };

    update();
    motion.addEventListener("change", update);
    return () => {
      motion.removeEventListener("change", update);
      stop();
    };
  }, [nameRef, sentinelRef]);

  return { particlesFaded };
}
