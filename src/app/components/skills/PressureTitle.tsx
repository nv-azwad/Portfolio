/*
 * Adapted from Text Pressure in React Bits (https://reactbits.dev, Docs section, free library), by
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
 * The original component is itself ported from Juan Fuentes' CodePen "Text Pressure"
 * (https://codepen.io/JuanFuentes/full/rgXKGQ); credit to him for the idea and the maths.
 * Changes for this site: TypeScript; a real h2 whose text is read once (the letters are
 * aria-hidden); the owner's settings (flex, width, weight, italic as Roboto Flex's slant axis,
 * radius 0.5, smoothing 0.5, idle wave at speed 1, click ripple, no alpha, no stroke, no scale,
 * at least 36 px); the size is set in CSS from the heading's own width (10.4cqi: the original's
 * width / (letters / 2) ran these 16 capitals past the edge), so nothing moves when the font arrives.
 * Roboto Flex is self-hosted as a Latin subset with the weight, width and slant axes only (no outside requests). The idle wave
 * plays for about five seconds after the heading scrolls into view, then rests (WCAG 2.2.2); after
 * that only a pointer over it or a touch moves it. Phones get touch only, no wave; with reduced
 * motion or without JavaScript the heading stands still. Listeners only while it is near the
 * screen.
 */
import { useEffect, useRef } from "react";

const RIPPLE_LIFE = 1.3;
const MAX_RIPPLES = 6;
const WAVE_PERIOD = 3.2;
/** How long the idle wave plays after the heading comes into view (s), then how long it settles. */
const WAVE_FOR = 5;
const SETTLE = 0.9;
/** The resting pressure: what the heading shows with no wave and no pointer (CSS matches it). */
const REST = 0.35;

const SETTINGS = { radius: 0.5, smoothing: 0.5, idleSpeed: 1 };

interface Point {
  x: number;
  y: number;
}
interface Ripple extends Point {
  start: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

function wavePressure(position: number, clock: number, spread: number): number {
  const crest = 0.5 + 0.5 * Math.cos(Math.PI * 2 * (position / spread - clock / WAVE_PERIOD));
  return crest * crest;
}

function ripplePressure(ripples: Ripple[], point: Point, now: number, span: number): number {
  const band = Math.max(span * 0.14, 32);
  let total = 0;
  for (const ripple of ripples) {
    const age = (now - ripple.start) / 1000;
    if (age <= 0 || age >= RIPPLE_LIFE) continue;
    const offset = (dist(ripple, point) - age * span * 1.25) / band;
    if (offset <= -1 || offset >= 1) continue;
    const fade = 1 - age / RIPPLE_LIFE;
    const swell = (1 - offset * offset) ** 2 * fade * fade * Math.min(1, age / 0.06);
    total = 1 - (1 - total) * (1 - swell);
  }
  return total;
}

/** "wght" 100 to 900, "wdth" 25 to 151, "slnt" 0 to -10, from a pressure of 0 to 1. */
export function pressureSettings(pressure: number): string {
  const wght = Math.round(100 + 800 * pressure);
  const wdth = Math.round(25 + 126 * pressure);
  const slnt = (-10 * pressure).toFixed(1);
  return `"wght" ${wght}, "wdth" ${wdth}, "slnt" ${slnt}`;
}

function startPressure(box: HTMLElement, letters: HTMLElement[], touchOnly: boolean): () => void {
  const cursor = { x: 0, y: 0, seen: false };
  const mouse = { x: 0, y: 0 };
  const ripples: Ripple[] = [];
  const applied: string[] = [];
  let raf = 0;
  let last = 0;
  let engage = 0;
  let clock = 0;
  let waveLeft = touchOnly ? 0 : WAVE_FOR;
  let wave = touchOnly ? 0 : 1;
  let visible = false;
  let near = false;

  const tick = (now: number) => {
    raf = 0;
    const elapsed = last ? Math.min(now - last, 64) : 1000 / 60;
    last = now;
    const lag = 1000 * SETTINGS.smoothing * SETTINGS.smoothing;
    const follow = 1 - Math.exp(-elapsed / lag);
    mouse.x += (cursor.x - mouse.x) * follow;
    mouse.y += (cursor.y - mouse.y) * follow;

    const rect = box.getBoundingClientRect();
    const inside = cursor.seen && cursor.x >= rect.left && cursor.x <= rect.right && cursor.y >= rect.top && cursor.y <= rect.bottom;
    const present = inside ? 1 : 0;
    engage += (present - engage) * (1 - Math.exp(-elapsed / 320));
    if (Math.abs(present - engage) < 0.002) engage = present;

    // The wave plays while the heading is on screen, for WAVE_FOR seconds in all, then fades to rest.
    if (visible && waveLeft > 0) {
      clock += (elapsed / 1000) * SETTINGS.idleSpeed;
      waveLeft -= elapsed / 1000;
    } else if (wave > 0 && waveLeft <= 0) {
      wave = Math.max(0, wave - elapsed / 1000 / SETTLE);
    }

    while (ripples.length && now - ripples[0].start > RIPPLE_LIFE * 1000) ripples.shift();
    const maxDist = Math.max(rect.width * SETTINGS.radius, 1);
    const spread = Math.max(SETTINGS.radius * 2, 0.2);
    const centres = letters.map((letter) => {
      const r = letter.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });

    letters.forEach((letter, i) => {
      const centre = centres[i];
      const position = (centre.x - rect.left) / Math.max(rect.width, 1);
      const resting = REST + (wavePressure(position, clock, spread) - REST) * wave;
      const pointed = clamp01(1 - dist(mouse, centre) / maxDist);
      let pressure = resting + (pointed - resting) * engage;
      if (ripples.length) pressure = 1 - (1 - pressure) * (1 - ripplePressure(ripples, centre, now, rect.width));
      const settings = pressureSettings(pressure);
      if (applied[i] !== settings) {
        letter.style.fontVariationSettings = settings;
        applied[i] = settings;
      }
    });

    const moving = Math.abs(cursor.x - mouse.x) > 0.1 || Math.abs(cursor.y - mouse.y) > 0.1;
    const waving = visible && (waveLeft > 0 || wave > 0);
    if (visible && (moving || waving || engage !== present || ripples.length > 0)) raf = requestAnimationFrame(tick);
    else last = 0;
  };

  const wake = () => {
    if (!raf && visible) raf = requestAnimationFrame(tick);
  };
  const track = (x: number, y: number) => {
    cursor.x = x;
    cursor.y = y;
    if (!cursor.seen) {
      mouse.x = x;
      mouse.y = y;
    }
    cursor.seen = true;
    wake();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && !touchOnly) track(e.clientX, e.clientY);
  };
  const onTouch = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t) track(t.clientX, t.clientY);
  };
  const onLeave = () => {
    cursor.seen = false;
    wake();
  };
  const onPress = (e: PointerEvent) => {
    ripples.push({ x: e.clientX, y: e.clientY, start: performance.now() });
    if (ripples.length > MAX_RIPPLES) ripples.shift();
    wake();
  };

  let listening = false;
  const listen = (on: boolean) => {
    if (on === listening) return;
    listening = on;
    const m = on ? "addEventListener" : "removeEventListener";
    window[m]("pointermove", onMove as EventListener, { passive: true } as AddEventListenerOptions);
    box[m]("touchstart", onTouch as EventListener, { passive: true } as AddEventListenerOptions);
    box[m]("touchmove", onTouch as EventListener, { passive: true } as AddEventListenerOptions);
    box[m]("touchend", onLeave);
    box[m]("touchcancel", onLeave);
    box[m]("pointerdown", onPress as EventListener);
    document.documentElement[m]("pointerleave", onLeave);
    window[m]("scroll", wake, { passive: true } as AddEventListenerOptions);
  };

  const nearObserver = new IntersectionObserver(
    (entries) => {
      near = entries.some((e) => e.isIntersecting);
      listen(near);
    },
    { rootMargin: "50% 0px" },
  );
  // "In view" for the wave: most of the heading on screen.
  const viewObserver = new IntersectionObserver(
    (entries) => {
      visible = entries.some((e) => e.isIntersecting);
      wake();
    },
    { threshold: 0.6 },
  );
  nearObserver.observe(box);
  viewObserver.observe(box);
  wake();

  return () => {
    cancelAnimationFrame(raf);
    listen(false);
    nearObserver.disconnect();
    viewObserver.disconnect();
    letters.forEach((letter) => letter.style.removeProperty("font-variation-settings"));
  };
}

interface PressureTitleProps {
  text: string;
}

/** The letters of a heading that swell under the pointer. Put it inside the real h2. */
export function PressureTitle({ text }: PressureTitleProps) {
  const boxRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const touch = window.matchMedia("(hover: none), (pointer: coarse)");
    let stop: (() => void) | null = null;
    const decide = () => {
      stop?.();
      stop = motion.matches ? null : startPressure(box, [...box.querySelectorAll<HTMLElement>(".pressure__char")], touch.matches);
    };
    decide();
    motion.addEventListener("change", decide);
    return () => {
      motion.removeEventListener("change", decide);
      stop?.();
    };
  }, []);

  return (
    <>
      <span className="visually-hidden">{text}</span>
      <span ref={boxRef} className="pressure" aria-hidden="true">
        {Array.from(text).map((char, i) => (
          <span key={i} className="pressure__char">
            {char === " " ? "\u00a0" : char}
          </span>
        ))}
      </span>
    </>
  );
}
