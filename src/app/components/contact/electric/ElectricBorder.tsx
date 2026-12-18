/*
 * Adapted from Electric Border in React Bits (https://reactbits.dev, Docs section, free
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
 * Changes for this site: TypeScript, no 'use client'; the props are gone (the look is fixed in
 * electricEngine.ts); the light theme is gone; the colours come from the site's tokens (amber
 * core, orchid and violet glow); the render loop lives in electricEngine.ts with device profiles,
 * a frame-rate cap and a calm mode; the component draws round its parent (the contact card)
 * instead of wrapping children, and reports when it is live so the card can swap its static
 * gradient border for the dark base, and back again on context loss.
 */
import { useEffect, useRef } from "react";
import { FULL, LITE, startElectric, type Colours, type Engine } from "./electricEngine";
import { isLiteDevice } from "../../effects/useEffectGate";
import { hexToRgb } from "../../effects/colour";

export interface ElectricBorderProps {
  /** Ease into the quiet look (the card is open). */
  calm: boolean;
  /** True once the first frame is on screen, false again if the context is lost. */
  onLiveChange: (live: boolean) => void;
}

const FALLBACK_HEX = { amber: "#f4a62a", orchid: "#d398e0", violet: "#8f6ce0" };

function readColours(el: HTMLElement): Colours {
  const style = getComputedStyle(el);
  const token = (name: string) => style.getPropertyValue(name);
  const amber = hexToRgb(token("--amber"), FALLBACK_HEX.amber);
  return {
    // The original lifts its core 55% toward white; amber only 20%, so it stays amber when lit.
    core: amber.map((c) => c + (1 - c) * 0.2),
    glow: hexToRgb(token("--orchid-bright"), FALLBACK_HEX.orchid),
    glowB: hexToRgb(token("--violet-sat"), FALLBACK_HEX.violet),
    radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 16,
  };
}

export default function ElectricBorder({ calm, onLiveChange }: ElectricBorderProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const liveRef = useRef(onLiveChange);
  liveRef.current = onLiveChange;
  const calmRef = useRef(calm);
  calmRef.current = calm;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    if (!canvas || !container) return;
    const engine = startElectric(
      canvas,
      container,
      isLiteDevice() ? LITE : FULL,
      readColours(container),
      () => liveRef.current(true),
      () => liveRef.current(false),
    );
    if (!engine) return;
    engine.setCalm(calmRef.current);
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
      liveRef.current(false);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setCalm(calm);
  }, [calm]);

  return <canvas ref={canvasRef} className="electric-border__canvas" aria-hidden="true" />;
}
