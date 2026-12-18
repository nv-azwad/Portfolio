import { useEffect, type ReactNode } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { registerSmoothScroll } from "./scrollLock";

interface SmoothScrollProviderProps {
  children: ReactNode;
}

/**
 * Smooths the wheel only. A finger and the browser's momentum already scroll smoothly, so
 * touch-only screens keep native scrolling (Lenis would only listen and cost frames), and so
 * does anyone who asks for reduced motion. In-page links (#work, #contact) glide through Lenis.
 */
export function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  useEffect(() => {
    const finePointer = window.matchMedia("(any-pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduced) return;

    const lenis = new Lenis({ autoRaf: true, lerp: 0.12, anchors: { offset: 0 }, allowNestedScroll: true });
    registerSmoothScroll(lenis);
    return () => {
      registerSmoothScroll(null);
      lenis.destroy();
    };
  }, []);

  return <>{children}</>;
}
