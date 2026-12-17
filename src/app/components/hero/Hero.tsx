import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { SITE } from "@/config/site";
import { useNameSettle } from "./useNameSettle";
import { useParticleGate } from "./useParticleGate";
import "./hero.css";

import type { ParticleNameProps } from "./ParticleNameCore";

/** Stands in if the chunk fails to download: report it, and the text name simply stays. */
function ParticlesUnavailable({ onFail }: ParticleNameProps) {
  useEffect(onFail, [onFail]);
  return null;
}

// The particle renderer lives only in this chunk, fetched on idle after first paint. A failed
// download resolves to the stand-in instead of throwing, so it can never break the page.
const ParticleName = lazy(() =>
  import("./ParticleName").catch(() => ({ default: ParticlesUnavailable })),
);

type ParticleState = "loading" | "live" | "off";

/**
 * The name as a monument. The first screen answers "who and what": the name, the role and one
 * action. The real h1 is in the prerendered HTML and paints first; when the browser can afford
 * it, the particle version is drawn from that same text, in the same place, and forms the name
 * while the text fades out. The h1 stays in the DOM for screen readers and search engines.
 * Without WebGL, with reduced motion, on a low-end device or if anything fails, the text stays.
 */
export function Hero() {
  const heroRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);
  const settleRef = useRef<HTMLSpanElement>(null);
  const { particlesFaded } = useNameSettle(nameRef, settleRef);
  const canLoad = useParticleGate();
  const [particles, setParticles] = useState<ParticleState>("loading");

  const handleReady = useCallback(() => setParticles("live"), []);
  const handleFail = useCallback(() => setParticles("off"), []);
  const showParticles = canLoad && particles !== "off";

  return (
    <section
      id="top"
      ref={heroRef}
      className="hero"
      aria-labelledby="hero-title"
      data-particles={showParticles && particles === "live" ? "live" : undefined}
    >
      {/* Marks where the particles have faded as the name settles into the nav. */}
      <span className="hero__settle-mark" ref={settleRef} aria-hidden="true" />
      <div className="hero__lights" aria-hidden="true">
        <span className="hero__light hero__light--amber hero__light--lo" />
        <span className="hero__light hero__light--amber hero__light--hi" />
        <span className="hero__light hero__light--violet hero__light--hi" />
        <span className="hero__light hero__light--violet hero__light--lo" />
      </div>
      <div className="hero__stage">
        <h1 id="hero-title" className="hero__title">
          <span className="hero__name" ref={nameRef}>
            <span className="hero__word">Azwad</span> <span className="hero__word">Jilani</span>
            {showParticles && (
              <Suspense fallback={null}>
                <ParticleName
                  nameRef={nameRef}
                  interactionRef={heroRef}
                  onReady={handleReady}
                  onFail={handleFail}
                  paused={particlesFaded}
                />
              </Suspense>
            )}
          </span>
          <span className="visually-hidden">, </span>
          {/* A non-breaking hyphen keeps "full-stack" whole when the role wraps on phones. */}
          <span className="hero__role">
            <span className="hero__role-text">{SITE.role.replace("-", "\u2011")}</span>
          </span>
        </h1>

        <div className="hero__actions">
          <a className="button" href="#contact">
            Get in touch
          </a>
          <a className="button button--secondary hero__cv" href={SITE.cv} target="_blank" rel="noopener">
            Open my CV <span className="visually-hidden">(PDF, opens in a new tab)</span>
          </a>
        </div>
      </div>
    </section>
  );
}
