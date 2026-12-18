/*
 * Adapted from Echo Text in React Bits (https://reactbits.dev, Docs section, free library), by
 * David Haz. Used under the licence below; see also ATTRIBUTIONS.md.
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
 * Changes for this site: TypeScript, no 'use client', trimmed to the settings in use (echoes 12,
 * 6 on phones; lag 0.24; offset 36; direction right; fade 0.72; blur 3, none on phones; solid
 * echoes at scale 1; mode both; trail pointer; click burst; cursor radius 320; 900 ms ease-out).
 * The echoes run from champagne behind the front copy through orchid to amber (the palette, not
 * the original's blue tint). The entrance plays once, when the title comes into view rather than
 * on mount (it sits far down the page), and the pointer is only followed while the title is near
 * the screen. The echo copies are drawn only in the browser and are aria-hidden, so the heading's
 * text is in the HTML once; with reduced motion there are no echoes at all.
 */
import { useEffect, useRef, useState } from "react";
import "./echoTitle.css";

export interface EchoTitleProps {
  text: string;
  /** Behind the front copy, from nearest to farthest: champagne, then orchid, then amber. */
  colours?: readonly [string, string, string];
}

const SETTINGS = { echoes: 12, phoneEchoes: 6, lag: 0.24, offset: 36, fade: 0.72, blur: 3, cursorRadius: 320, duration: 900 };
const BURST_LIFE = 1100;
const BURST_GAP = 80;
/** How much of the title must be on screen before its entrance plays. */
const ENTRANCE_AT = 0.35;
const DEFAULT_COLOURS = ["#f0d9b5", "#a678b9", "#f4a62a"] as const;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(" ")})`;
}

/** The ramp's colour at depth 0..1: champagne, orchid at the middle, amber at the back. */
function rampColour(colours: readonly [string, string, string], depth: number): string {
  return depth < 0.5 ? mixHex(colours[0], colours[1], depth * 2) : mixHex(colours[1], colours[2], (depth - 0.5) * 2);
}

interface Burst {
  start: number;
  x: number;
  y: number;
  nodes: HTMLElement[];
}

export function EchoTitle({ text, colours = DEFAULT_COLOURS }: EchoTitleProps) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const burstRef = useRef<HTMLSpanElement>(null);
  const copyRefs = useRef<(HTMLSpanElement | null)[]>([]);
  // 0 until mounted in the browser (and for reduced motion): the HTML carries the front copy only.
  const [count, setCount] = useState(0);

  // The copies are only made once the title is within a screen of view, so nothing is added to
  // the page while it loads.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const phone = window.matchMedia("(max-width: 47.99rem), (pointer: coarse)");
    let near = false;
    const decide = () => setCount(!near || motion.matches ? 0 : phone.matches ? SETTINGS.phoneEchoes : SETTINGS.echoes);
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        near = true;
        decide();
        io.disconnect();
      },
      { rootMargin: "100% 0px" },
    );
    io.observe(root);
    motion.addEventListener("change", decide);
    return () => {
      io.disconnect();
      motion.removeEventListener("change", decide);
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || count === 0) return;
    const lite = window.matchMedia("(max-width: 47.99rem), (pointer: coarse)").matches;
    const following = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const { offset, lag, fade, cursorRadius, duration } = SETTINGS;
    const blur = lite ? 0 : SETTINGS.blur;
    const burstReach = clamp(offset / 36, 0.35, 2.5);

    const positions = Array.from({ length: count + 1 }, (_, i) => ({ x: offset * (i + 0.35), y: 0 }));
    let targetX = 0;
    let targetY = 0;
    let lastTargetX = 0;
    let lastTargetY = 0;
    let activity = 1;
    let entranceStart = -1; // not played yet: the copies wait at their entrance offsets, unseen
    let lastTime = 0;
    let frame = 0;
    let bursts: Burst[] = [];

    for (let i = 1; i <= count; i += 1) {
      const copy = copyRefs.current[i];
      if (copy) copy.style.filter = blur > 0 ? `blur(${((blur * i) / count).toFixed(2)}px)` : "none";
    }

    const renderBursts = (now: number) => {
      bursts = bursts.filter((burst) => {
        const age = now - burst.start;
        let alive = false;
        burst.nodes.forEach((node, i) => {
          const local = (age - i * BURST_GAP) / BURST_LIFE;
          if (local < 1) alive = true;
          const progress = clamp(local, 0, 1);
          const spread = easeOut(progress);
          const peak = 0.75 * Math.pow(fade, i * 0.5);
          const opacity = local <= 0 ? 0 : Math.min(1, progress * 8) * Math.pow(1 - progress, 1.5) * peak;
          node.style.transform = `translate3d(${burst.x.toFixed(2)}px, ${burst.y.toFixed(2)}px, 0) scale(${(1 + spread * 0.34 * burstReach).toFixed(4)})`;
          node.style.opacity = opacity.toFixed(3);
        });
        if (!alive) burst.nodes.forEach((node) => node.remove());
        return alive;
      });
    };

    const render = (now: number) => {
      frame = 0;
      const dt = lastTime ? clamp(now - lastTime, 0, 64) : 16.67;
      const step = dt / 16.67;
      lastTime = now;
      const entrance = entranceStart < 0 ? 0 : clamp((now - entranceStart) / duration, 0, 1);
      const rest = entranceStart < 0 ? 1 : 1 - easeOut(entrance);
      const velocity = Math.hypot(targetX - lastTargetX, targetY - lastTargetY);
      lastTargetX = targetX;
      lastTargetY = targetY;

      let separation = 0;
      let gap = 0;
      for (let i = 0; i <= count; i += 1) {
        const copy = copyRefs.current[i];
        const p = positions[i];
        if (!copy || !p) continue;
        const desiredX = targetX + rest * offset * (i + 0.35);
        const desiredY = targetY;
        const lerp = 1 - Math.pow(1 - clamp(0.34 / (1 + i * lag * 4.2), 0.018, 0.36), step);
        p.x += (desiredX - p.x) * lerp;
        p.y += (desiredY - p.y) * lerp;
        gap = Math.max(gap, Math.abs(desiredX - p.x), Math.abs(desiredY - p.y));
        copy.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0)`;
        if (i > 0) separation = Math.max(separation, Math.hypot(p.x - positions[0].x, p.y - positions[0].y));
      }

      const next = Math.max(entranceStart < 0 ? 0 : rest, clamp(separation / (offset * 2.25), 0, 1), clamp(velocity / (offset * 0.35), 0, 1));
      activity += (next - activity) * (1 - Math.pow(0.82, step));
      renderBursts(now);

      const running = entranceStart >= 0 && (entrance < 1 || activity > 0.002 || gap > 0.05 || bursts.length > 0);
      if (!running && entranceStart >= 0) activity = 0;
      for (let i = 1; i <= count; i += 1) {
        const copy = copyRefs.current[i];
        if (copy) copy.style.opacity = entranceStart < 0 ? "0" : String(Math.pow(fade, i) * activity);
      }
      if (running) frame = requestAnimationFrame(render);
    };

    const wake = () => {
      if (frame || entranceStart < 0) return;
      lastTime = 0;
      frame = requestAnimationFrame(render);
    };

    const onPointerMove = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const distance = Math.hypot(dx, dy);
      const reach = distance > 0 ? clamp(distance / cursorRadius, 0, 1) : 0;
      targetX = distance > 0 ? (dx / distance) * reach * offset : 0;
      targetY = distance > 0 ? (dy / distance) * reach * offset * 0.72 : 0;
      wake();
    };
    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget) return;
      targetX = 0;
      targetY = 0;
      wake();
    };

    const onClick = (event: MouseEvent) => {
      const layer = burstRef.current;
      const rect = root.getBoundingClientRect();
      if (!layer || !rect.width || entranceStart < 0) return;
      const originX = clamp((event.clientX - rect.left) / rect.width, 0, 1) * 100;
      const originY = clamp((event.clientY - rect.top) / rect.height, 0, 1) * 100;
      const n = clamp(Math.round(count / 3) + 2, 3, 6);
      const nodes: HTMLElement[] = [];
      for (let i = 0; i < n; i += 1) {
        const source = copyRefs.current[1 + Math.round((i / Math.max(1, n - 1)) * (count - 1))];
        if (!source) continue;
        const node = source.cloneNode(true) as HTMLElement;
        node.style.transformOrigin = `${originX.toFixed(1)}% ${originY.toFixed(1)}%`;
        node.style.opacity = "0";
        node.style.filter = "none";
        layer.appendChild(node);
        nodes.push(node);
      }
      bursts.push({ start: performance.now(), x: positions[0].x, y: positions[0].y, nodes });
      while (bursts.length > 4) bursts.shift()?.nodes.forEach((node) => node.remove());
      wake();
    };

    let listening = false;
    const listen = (on: boolean) => {
      if (!following || on === listening) return;
      listening = on;
      if (on) {
        window.addEventListener("pointermove", onPointerMove, { passive: true });
        document.addEventListener("pointerout", onPointerOut);
      } else {
        window.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("pointerout", onPointerOut);
      }
    };

    // The entrance plays the first time enough of the title is on screen; the pointer is only
    // followed while the title is near the screen.
    const entranceIo = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || entranceStart >= 0) return;
        entranceStart = performance.now();
        activity = 1;
        root.setAttribute("data-echo", "live");
        wake();
        entranceIo.disconnect();
      },
      { threshold: ENTRANCE_AT },
    );
    const nearIo = new IntersectionObserver((entries) => listen(entries.some((e) => e.isIntersecting)), { rootMargin: "50% 0px" });
    entranceIo.observe(root);
    nearIo.observe(root);
    root.addEventListener("click", onClick);
    render(performance.now());

    return () => {
      cancelAnimationFrame(frame);
      entranceIo.disconnect();
      nearIo.disconnect();
      listen(false);
      root.removeEventListener("click", onClick);
      bursts.forEach((burst) => burst.nodes.forEach((node) => node.remove()));
      root.removeAttribute("data-echo");
    };
  }, [count]);

  return (
    <span ref={rootRef} className="echo" data-echoes={count || undefined}>
      {Array.from({ length: count }, (_, k) => count - k).map((i) => (
        <span
          key={i}
          aria-hidden="true"
          className="echo__copy"
          ref={(el) => {
            copyRefs.current[i] = el;
          }}
          style={{ color: rampColour(colours, count > 1 ? (i - 1) / (count - 1) : 0), opacity: 0 }}
        >
          {text}
        </span>
      ))}
      {count > 0 && <span aria-hidden="true" className="echo__bursts" ref={burstRef} />}
      <span
        className="echo__copy echo__copy--front"
        ref={(el) => {
          copyRefs.current[0] = el;
        }}
      >
        {text}
      </span>
    </span>
  );
}
