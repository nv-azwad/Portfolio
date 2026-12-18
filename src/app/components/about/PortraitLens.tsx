import { useRef } from "react";
import { PORTRAIT } from "./portrait";
import { useGlassLens } from "./useGlassLens";
import "./portraitReveal.css";

/**
 * The portrait behind a glass lens. Two layers of the same crop: the tritone below, the real
 * photo above, seen only inside the lens (a CSS mask), magnified a touch, with a lit rim.
 *
 * Without scripting (or before hydration) only the real photo is there, as a plain image with
 * its alt text. The tritone is added after mount, so it is never downloaded without the effect.
 */
export function PortraitLens() {
  const frameRef = useRef<HTMLDivElement>(null);
  const mode = useGlassLens(frameRef);
  const lensOn = mode !== "off";

  return (
    <figure className="portrait">
      <div ref={frameRef} className="portrait__frame" data-lens={mode}>
        {/* The stage holds the layers so the scroll-in can zoom them together (about.css). */}
        <div className="portrait__stage">
        {lensOn && (
          <picture>
          <source type="image/avif" srcSet={PORTRAIT.tritoneAvif} />
          <img
            className="portrait__tone"
            src={PORTRAIT.tritone}
            alt=""
            aria-hidden="true"
            width={PORTRAIT.width}
            height={PORTRAIT.height}
            loading="lazy"
            decoding="async"
          />
          </picture>
        )}
        <picture>
        <source type="image/avif" srcSet={PORTRAIT.photoAvif} />
        <img
          className="portrait__photo"
          src={PORTRAIT.photo}
          alt={PORTRAIT.alt}
          width={PORTRAIT.width}
          height={PORTRAIT.height}
          loading="lazy"
          decoding="async"
        />
        </picture>
        {lensOn && <span className="portrait__lens" aria-hidden="true" />}
        </div>
      </div>
    </figure>
  );
}
