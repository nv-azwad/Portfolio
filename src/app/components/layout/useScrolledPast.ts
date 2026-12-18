import { useEffect, useState } from "react";

/**
 * True once the page has scrolled more than `px` from the top. Uses an IntersectionObserver
 * on a sentinel instead of a scroll listener, so nothing runs while the visitor scrolls.
 * Starts false on the server and the first client render, so hydration matches.
 */
export function useScrolledPast(px: number): boolean {
  const [past, setPast] = useState(false);

  useEffect(() => {
    const sentinel = document.createElement("div");
    sentinel.setAttribute("aria-hidden", "true");
    sentinel.style.cssText = `position:absolute;top:0;left:0;width:1px;height:${px}px;pointer-events:none;`;
    document.body.prepend(sentinel);
    const observer = new IntersectionObserver(([entry]) => setPast(!entry.isIntersecting));
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
      sentinel.remove();
    };
  }, [px]);

  return past;
}
