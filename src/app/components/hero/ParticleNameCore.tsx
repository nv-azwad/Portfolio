import { useEffect, useState, type ComponentType, type RefObject } from "react";
import type { InteractiveParticlesProps } from "./particles/gl/InteractiveParticlesGL";
import { drawNameSource } from "./particles/nameSource";

/** Must match --particle-bleed in hero.css. */
const BLEED_EM = 0.18;
const RESIZE_DEBOUNCE_MS = 180;

export interface ParticleNameProps {
  nameRef: RefObject<HTMLSpanElement | null>;
  interactionRef: RefObject<HTMLElement | null>;
  onReady: () => void;
  onFail: () => void;
  /** Stops drawing (the name has faded out while settling into the nav). */
  paused?: boolean;
}

interface Built {
  canvas: HTMLCanvasElement;
  width: number;
  intro: boolean;
}

function readToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * The hero name in particles: draws the real h1's text (once Gloock has loaded) and hands it
 * to a particle renderer. Rebuilt without the intro when the name's width changes, so the
 * particles always sit on the text's layout. Loaded lazily; never part of the first bundle.
 */
export function createParticleName(Particles: ComponentType<InteractiveParticlesProps>) {
  return function ParticleName({ nameRef, interactionRef, onReady, onFail, paused = false }: ParticleNameProps) {
    const [built, setBuilt] = useState<Built | null>(null);

    useEffect(() => {
      const nameEl = nameRef.current;
      if (!nameEl) return;
      let cancelled = false;
      let timer = 0;
      let lastWidth = 0;

      const build = (intro: boolean) => {
        // Measure the name's own layout, not the scroll settle's transform of it.
        nameEl.style.animation = "none";
        try {
          const width = Math.round(nameEl.getBoundingClientRect().width);
          if (width === lastWidth) return;
          lastWidth = width;
          const { canvas } = drawNameSource(nameEl, BLEED_EM);
          if (!cancelled) setBuilt({ canvas, width, intro });
        } catch {
          if (!cancelled) onFail();
        } finally {
          nameEl.style.animation = "";
        }
      };

      const start = async () => {
        try {
          await document.fonts.load(`400 100px "Gloock"`);
          await document.fonts.ready;
          if (!document.fonts.check(`400 100px "Gloock"`)) throw new Error("Gloock did not load");
        } catch {
          if (!cancelled) onFail();
          return;
        }
        if (!cancelled) build(true);
      };
      void start();

      const observer = new ResizeObserver(() => {
        if (!lastWidth) return;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => build(false), RESIZE_DEBOUNCE_MS);
      });
      observer.observe(nameEl);

      return () => {
        cancelled = true;
        window.clearTimeout(timer);
        observer.disconnect();
      };
    }, [nameRef, onFail]);

    if (!built) return null;

    return (
      <Particles
        key={built.width}
        className="hero__particles"
        source={built.canvas}
        color={readToken("--champagne") || "#f0d9b5"}
        midColor={readToken("--particle-mid") || "#d398e0"}
        hotColor={readToken("--particle-hot") || "#f4a62a"}
        whiteHotColor={readToken("--particle-white-hot") || "#ffe3a2"}
        drift={0.3 * (parseFloat(readToken("--light")) || 1)}
        size={1.7}
        randomness={0.45}
        depth={2.5}
        touchRadiusPx={70}
        threshold={40}
        intro={built.intro}
        interactionTarget={interactionRef.current}
        paused={paused}
        onReady={onReady}
        onError={onFail}
      />
    );
  };
}
