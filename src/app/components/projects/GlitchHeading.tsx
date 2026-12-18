/*
 * Adapted from Glitch Text in React Bits (https://reactbits.dev, Docs section, free library),
 * by David Haz. Used under the licence below; see also ATTRIBUTIONS.md.
 *
 * MIT + Commons Clause License Condition v1.0
 *
 * Copyright (c) 2026 David Haz
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software
 * and associated documentation files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy, modify, merge, publish, and
 * distribute the Software as part of an application, website, or product, subject to the
 * following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or
 * substantial portions of the Software.
 *
 * Commons Clause Restriction
 *
 * You may use this Software, including for any commercial purpose, so long as you do not sell,
 * sublicense, or redistribute the components themselves-whether alone, in a bundle, or as a
 * ported version.
 *
 * The same restriction covers the React Bits tools (Background Studio, Texture Lab, Shape Magic,
 * Center Stage, Sound Lab and any tools added later) and the sounds in the sound library. You may
 * not sell, sublicense, or redistribute the tools or the sounds themselves, or offer the tools or
 * a substantially similar copy of them as a hosted service-whether alone, in a bundle, or as a
 * ported version.
 *
 * What you make with the tools is yours to use. You can use exported code, images, videos, and
 * audio files in any personal or commercial application, website, or product, including paid
 * ones. You may not sell or redistribute the exports on their own, either individually or as the
 * product itself, such as a sound, texture, background, or template pack.
 *
 * No Warranty
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
 * BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 *
 * Changes for this site: TypeScript, no 'use client'; slices mode only (rgb, scan and noise and
 * their props are gone); it renders a real h2 whose text is in the page once, and the two
 * decorative copies exist only during a burst, aria-hidden; the triggers are a 0.6 s burst when
 * the heading scrolls into view, on mouse hover and on tap, and it is perfectly still otherwise;
 * a burst makes three abrupt changes (it starts, the slices jump once at 300 ms, it ends) and
 * bursts rest 1.5 s apart, so nothing changes more than three times a second; between jumps the
 * slices only drift back as the burst fades; the offset scales with the font size; orchid and
 * amber replace red and cyan; nothing runs with reduced motion.
 */
import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";

export interface GlitchHeadingProps {
  id: string;
  className?: string;
  /** Plain text, so the copies match it exactly. */
  children: string;
}

const BURST_MS = 600;
const JUMP_MS = 300;
const REST_MS = 1500;
const OFFSET_EM = 0.08;
const IN_VIEW = 0.6;

interface Jump {
  aTop: number;
  aHeight: number;
  bTop: number;
  bHeight: number;
  ax: number;
  bx: number;
  ay: number;
  by: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function fitBand(top: number, bottom: number): [number, number] {
  const t = clamp(top, 0, 100);
  const b = clamp(bottom, 0, 100);
  return t + b >= 100 ? [0, 100] : [t, b];
}

function makeJump(): Jump {
  const r = Math.random;
  const sign = () => (r() < 0.5 ? -1 : 1);
  return {
    aTop: r() * 80, aHeight: 5 + r() * 22, bTop: r() * 85, bHeight: 3 + r() * 14,
    ax: sign() * (1.3 + r() * 1.5), bx: sign() * (1.1 + r() * 1.2),
    ay: (r() - 0.5) * 0.5, by: (r() - 0.5) * 0.5,
  };
}

/** The slice positions `elapsed` ms into a burst: the jump's bands, drifting back as it fades. */
function sliceVars(elapsed: number, jump: Jump, offset: number): Record<string, string> {
  const scale = 0.4 + 1.2 * (1 - (elapsed / BURST_MS) * 0.55);
  const a = fitBand(jump.aTop, 100 - jump.aTop - jump.aHeight);
  const b = fitBand(jump.bTop, 100 - jump.bTop - jump.bHeight);
  const ax = offset * scale * jump.ax;
  const bx = offset * scale * jump.bx;
  return {
    "--glitch-a-top": `${a[0].toFixed(2)}%`,
    "--glitch-a-bottom": `${a[1].toFixed(2)}%`,
    "--glitch-b-top": `${b[0].toFixed(2)}%`,
    "--glitch-b-bottom": `${b[1].toFixed(2)}%`,
    "--glitch-a-x": `${ax.toFixed(2)}px`,
    "--glitch-a-y": `${(offset * jump.ay).toFixed(2)}px`,
    "--glitch-b-x": `${bx.toFixed(2)}px`,
    "--glitch-b-y": `${(offset * jump.by).toFixed(2)}px`,
    "--glitch-a-shadow-x": `${(-ax / 2).toFixed(2)}px`,
    "--glitch-b-shadow-x": `${(-bx / 2).toFixed(2)}px`,
  };
}

/** Runs one burst on `root`, then calls `done`. Returns a cancel function. */
function runBurst(root: HTMLElement, done: () => void): () => void {
  const offset = parseFloat(getComputedStyle(root).fontSize) * OFFSET_EM;
  let start = -1;
  let jump = makeJump();
  let jumped = false;
  let raf = 0;
  const frame = (now: number) => {
    if (start < 0) start = now;
    const elapsed = now - start;
    if (elapsed >= BURST_MS) {
      done();
      return;
    }
    if (!jumped && elapsed >= JUMP_MS) {
      jump = makeJump();
      jumped = true;
    }
    const vars = sliceVars(elapsed, jump, offset);
    for (const name in vars) root.style.setProperty(name, vars[name]);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

export function GlitchHeading({ id, className, children }: GlitchHeadingProps): ReactElement {
  const rootRef = useRef<HTMLHeadingElement>(null);
  const [bursting, setBursting] = useState(false);
  const busyRef = useRef(false);
  const lastEndRef = useRef(-Infinity);

  // Every trigger waits out the rest period; reduced motion is read live, so switching it on stops it.
  const trigger = useCallback(() => {
    if (busyRef.current || performance.now() - lastEndRef.current < REST_MS) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    busyRef.current = true;
    setBursting(true);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) trigger();
      },
      { threshold: IN_VIEW },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [trigger]);

  useEffect(() => {
    const root = rootRef.current;
    if (!bursting || !root) return;
    const cancel = runBurst(root, () => setBursting(false));
    return () => {
      cancel();
      root.removeAttribute("style");
      busyRef.current = false;
      lastEndRef.current = performance.now();
    };
  }, [bursting]);

  return (
    <h2
      ref={rootRef}
      id={id}
      className={["glitch", className].filter(Boolean).join(" ")}
      data-glitch={bursting ? "on" : undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") trigger();
      }}
      onClick={trigger}
    >
      <span className="glitch__text">{children}</span>
      {bursting && (
        <>
          <span className="glitch__slice glitch__slice--b" aria-hidden="true">
            {children}
          </span>
          <span className="glitch__slice glitch__slice--a" aria-hidden="true">
            {children}
          </span>
        </>
      )}
    </h2>
  );
}
