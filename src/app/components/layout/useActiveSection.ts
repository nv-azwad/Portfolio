import { useEffect, useState } from "react";

/**
 * The id of the section that crosses the middle band of the screen, for the nav's
 * aria-current. One IntersectionObserver, no scroll listener. The hero (#top) is watched
 * too, so scrolling back to the top clears the mark instead of leaving the last one lit.
 */
export function useActiveSection(ids: readonly string[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  const key = ids.join(",");

  useEffect(() => {
    const sections = ["top", ...key.split(",")]
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive(hit.target.id === "top" ? null : hit.target.id);
      },
      // A thin band just above the middle of the screen: one section at a time.
      { rootMargin: "-45% 0px -54% 0px" },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [key]);

  return active;
}
