/*
 * Adapted from Flex Carousel in React Bits (https://reactbits.dev, Docs section, free
 * library), by David Haz. Used under the licence below; see also ATTRIBUTIONS.md.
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
 * Changes for this site: rewritten from scratch in TypeScript on plain WebGL 2 (the original
 * uses ogl), with no 'use client'. Kept, with the owner's chosen settings: the row of cards at
 * their natural aspect ratio, the liquid preset's tilted lens with the twist curl and colour split,
 * the squeeze while moving, the slight parallax inside each card and the rise intro. Gone: the
 * other presets and the props, the wheel capture, the autoplay, the follow-cursor lens, the
 * focus zoom (a click on the centred card shows its details instead), the captions on the canvas
 * (the carousel's own caption and counter sit under the centre card) and the mipmaps. Added: the
 * site's palette, dirty-flag rendering, pausing off screen and in hidden tabs, a pixel budget and
 * a lighter profile on phones and tablets, downscaled textures, a slow-device watchdog that only
 * acts on a measured, sustained low frame rate, and a fall back to the CSS carousel on any
 * failure. The carousel's state, keys, swipe, dots and live caption stay in
 * PerspectiveCarousel.tsx; this only draws, and reports which card a point is over.
 */
import { useEffect, useRef } from "react";
import { hexToRgb } from "../../effects/colour";
import { isLiteDevice } from "../../effects/useEffectGate";
import { startFlex, type FlexHandle } from "./flexEngine";
import "./flexCarousel.css";

export interface FlexCarouselGLProps {
  /** One picture per card, in order, as AVIF and as WebP. */
  sources: readonly { avif: string; webp: string }[];
  active: number;
  /** The sideways drag in px (0 when let go). */
  drag: number;
  /** Width over height of the pictures (each card then takes its own picture's ratio). */
  aspect: number;
  /** True once the canvas has drawn; false if it cannot start or gives up (the CSS cards come back). */
  onLiveChange: (live: boolean) => void;
  /** Receives the hit test while live, so a click can tell which card it landed on. */
  hitRef: { current: ((clientX: number, clientY: number) => number) | null };
}

const FALLBACK_BASE = "#0d0c20";

/**
 * The URL to load for each card: the one the page's own slide already chose (so it comes from the
 * cache), else the small AVIF if the browser chose AVIF anywhere, else the small WebP.
 */
function pickSources(canvas: HTMLCanvasElement, sources: FlexCarouselGLProps["sources"]): string[] {
  const slides = [...(canvas.closest(".pcar")?.querySelectorAll(".pcar__slide") ?? [])];
  const chosen = slides.map((slide) => slide.querySelector("img")?.currentSrc ?? "");
  const avif = chosen.some((src) => src.endsWith(".avif"));
  return sources.map((source, i) => chosen[i] || (avif ? source.avif : source.webp));
}

export default function FlexCarouselGL({ sources, active, drag, aspect, onLiveChange, hitRef }: FlexCarouselGLProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<FlexHandle | null>(null);
  const liveRef = useRef(onLiveChange);
  liveRef.current = onLiveChange;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const style = getComputedStyle(canvas);
    const engine = startFlex(canvas, pickSources(canvas, sources), {
      lite: isLiteDevice(),
      base: hexToRgb(style.getPropertyValue("--deep-2"), FALLBACK_BASE),
      aspect,
      onReady: () => liveRef.current(true),
      onLost: () => {
        hitRef.current = null;
        liveRef.current(false);
      },
    });
    if (!engine) {
      liveRef.current(false);
      return;
    }
    engineRef.current = engine;
    engine.setActive(activeRef.current);
    hitRef.current = engine.hit;

    // A pointer over a card shows it can be clicked (a side card comes to the centre).
    const viewport = canvas.parentElement;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !viewport) return;
      const over = engine.hit(event.clientX, event.clientY) >= 0;
      if (over !== viewport.hasAttribute("data-over")) viewport.toggleAttribute("data-over", over);
    };
    viewport?.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      viewport?.removeEventListener("pointermove", onMove);
      viewport?.removeAttribute("data-over");
      engine.destroy();
      engineRef.current = null;
      hitRef.current = null; // unmounted on purpose (reduced motion): the parent hides the overlay
    };
  }, [sources, aspect, hitRef]);

  useEffect(() => {
    engineRef.current?.setActive(active);
  }, [active]);

  useEffect(() => {
    engineRef.current?.setDrag(drag);
  }, [drag]);

  return <canvas ref={canvasRef} className="flexgl__canvas" aria-hidden="true" />;
}
