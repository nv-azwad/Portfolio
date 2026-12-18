/*
 * Adapted from Tap Reveal in Vengeance UI.
 *
 * MIT License
 *
 * Copyright (c) 2025-2026 Ashutoshx7
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software
 * and associated documentation files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy, modify, merge, publish,
 * distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or
 * substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
 * BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 *
 * Changes for this site: the Tailwind classes (and their light and dark pairs) are replaced by
 * the site's own classes in contact.css, which also set the palette (the --tap-reveal-*
 * variables); there is no class-merging helper. The pixel field is drawn only in the browser:
 * in the prerendered HTML, and without scripting, the card is open (data-state "static") with
 * no field, so nothing is ever locked behind a reveal that cannot run. Otherwise the pixel
 * field's logic is unchanged.
 */
import * as React from "react";
import { Eye, EyeOff } from "lucide-react";

export interface TapRevealProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** Content hidden behind the pixel field until it is revealed. */
  children: React.ReactNode;
  /** Text in the chip shown over the sealed field. */
  label?: React.ReactNode;
  /** Accessible name of the button that seals the content again. */
  hideLabel?: string;
  /** Size of one pixel cell in CSS pixels, including its 1px gap. */
  cellSize?: number;
  /** Length of the dissolve in milliseconds. */
  duration?: number;
  /** Let a few cells brighten and settle while the field is sealed. */
  shimmer?: boolean;
  /** Controlled revealed state. */
  revealed?: boolean;
  /** Initial revealed state when uncontrolled. */
  defaultRevealed?: boolean;
  /** Called when the content is revealed or sealed again. */
  onRevealedChange?: (revealed: boolean) => void;
  /** Show a button that seals the content again after it is revealed. */
  hideable?: boolean;
  /** Classes for the wrapper around children, merged with cn. */
  contentClassName?: string;
}

type Point = { x: number; y: number };

interface Palette {
  base: string;
  shades: [string, string, string];
  twinkle: string;
  flash: string;
}

interface Field {
  reveal: (origin: Point | null) => void;
  seal: () => void;
}

// Very large cards get bigger cells so painting and sorting stay bounded.
const MAX_CELLS = 40_000;
// A tap only sets the dissolve origin for a reveal that follows it straight away.
const ORIGIN_TTL_MS = 250;

const FALLBACK: Palette = {
  base: "#ffffff",
  shades: ["#f4f4f5", "#efeff1", "#e4e4e7"],
  twinkle: "#d4d4d8",
  flash: "#18181b",
};

function hash(value: number) {
  let n = Math.imul(value ^ 0x9e3779b9, 0x85ebca6b);
  n ^= n >>> 13;
  n = Math.imul(n, 0xc2b2ae35);
  n ^= n >>> 16;
  return n >>> 0;
}

function hashString(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function readPalette(el: HTMLElement): Palette {
  const style = getComputedStyle(el);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const background = style.backgroundColor;
  const opaque = background && background !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(background);
  return {
    // The gaps between cells use the card background so the field reads as one surface.
    base: opaque ? background : read("--tap-reveal-base", FALLBACK.base),
    shades: [
      read("--tap-reveal-1", FALLBACK.shades[0]),
      read("--tap-reveal-2", FALLBACK.shades[1]),
      read("--tap-reveal-3", FALLBACK.shades[2]),
    ],
    twinkle: read("--tap-reveal-twinkle", FALLBACK.twinkle),
    flash: read("--tap-reveal-flash", FALLBACK.flash),
  };
}

export function TapReveal({
  children,
  label = "Tap to reveal",
  hideLabel = "Hide again",
  cellSize = 8,
  duration = 650,
  shimmer = true,
  revealed,
  defaultRevealed = false,
  onRevealedChange,
  hideable = true,
  className,
  contentClassName,
  onClick,
  onKeyDown,
  "aria-label": ariaLabel,
  ...props
}: TapRevealProps) {
  const id = React.useId();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const fieldRef = React.useRef<Field | null>(null);
  const originRef = React.useRef<{ point: Point; at: number } | null>(null);
  const [internalRevealed, setInternalRevealed] = React.useState(defaultRevealed);
  // False in the prerendered HTML and until hydration: the card renders open, with no field.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const isRevealed = revealed ?? internalRevealed;
  const revealedRef = React.useRef(isRevealed);

  const setRevealed = (next: boolean) => {
    if (revealed === undefined) setInternalRevealed(next);
    onRevealedChange?.(next);
  };

  // The pixel field lives in a canvas and is driven imperatively, outside React renders.
  React.useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!root || !canvas || !ctx) return;

    const requestedCell = Math.max(2, Math.round(Number.isFinite(cellSize) ? cellSize : 8));
    const dissolveMs = Number.isFinite(duration) ? Math.max(0, duration) : 650;
    let cell = requestedCell;
    let gap = 1;
    const seed = hashString(id);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const darkScheme = window.matchMedia("(prefers-color-scheme: dark)");

    let state: "sealed" | "revealing" | "open" = revealedRef.current ? "open" : "sealed";
    let palette = readPalette(root);
    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let visible = true;
    let revealFrame = 0;
    let shimmerFrame = 0;
    let nextTwinkle = 0;
    const twinkles = new Map<number, number>();

    const shadeOf = (i: number) => {
      const h = hash(i + seed) % 10;
      return palette.shades[h < 6 ? 0 : h < 9 ? 1 : 2];
    };
    const paintCell = (i: number, color: string) => {
      const x = (i % cols) * cell;
      const y = Math.floor(i / cols) * cell;
      ctx.fillStyle = palette.base;
      ctx.fillRect(x, y, cell, cell);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, cell - gap, cell - gap);
    };
    const clearCell = (i: number) => {
      ctx.clearRect((i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
    };
    const clearAll = () => ctx.clearRect(0, 0, width, height);
    const paintAll = () => {
      twinkles.clear();
      ctx.fillStyle = palette.base;
      ctx.fillRect(0, 0, width, height);
      for (let i = 0, n = cols * rows; i < n; i++) paintCell(i, shadeOf(i));
    };

    const shimmerTick = (now: number) => {
      shimmerFrame = 0;
      if (state !== "sealed" || !visible || !shimmer || reduceMotion.matches) return;
      twinkles.forEach((until, i) => {
        if (now > until) {
          paintCell(i, shadeOf(i));
          twinkles.delete(i);
        }
      });
      if (now > nextTwinkle && cols * rows > 0) {
        for (let k = 0; k < 2; k++) {
          const i = Math.floor(Math.random() * cols * rows);
          paintCell(i, Math.random() < 0.5 ? palette.twinkle : palette.shades[2]);
          twinkles.set(i, now + 380 + Math.random() * 420);
        }
        nextTwinkle = now + 90 + Math.random() * 120;
      }
      shimmerFrame = requestAnimationFrame(shimmerTick);
    };
    const startShimmer = () => {
      if (!shimmerFrame) shimmerFrame = requestAnimationFrame(shimmerTick);
    };

    const resize = () => {
      const nextWidth = root.clientWidth;
      const nextHeight = root.clientHeight;
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth;
      height = nextHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = Math.max(requestedCell, Math.ceil(Math.sqrt((width * height) / MAX_CELLS)));
      // The area estimate can undershoot for very narrow or very tall cards, so check the real count.
      while (Math.ceil(width / cell) * Math.ceil(height / cell) > MAX_CELLS) cell++;
      gap = cell >= 4 ? 1 : 0;
      cols = Math.ceil(width / cell);
      rows = Math.ceil(height / cell);
      if (state === "sealed") paintAll();
      else finish();
    };

    const finish = () => {
      cancelAnimationFrame(revealFrame);
      state = "open";
      clearAll();
    };

    const reveal = (origin: Point | null) => {
      if (state !== "sealed") return;
      state = "revealing";
      twinkles.clear();
      if (reduceMotion.matches || dissolveMs <= 0) {
        finish();
        return;
      }

      const ox = origin?.x ?? width / 2;
      const oy = origin?.y ?? height / 2;
      const reach = Math.max(
        Math.hypot(ox, oy),
        Math.hypot(width - ox, oy),
        Math.hypot(ox, height - oy),
        Math.hypot(width - ox, height - oy),
      ) || 1;
      const flash = Math.min(70, dissolveMs * 0.12);
      const jitter = dissolveMs * 0.2;
      const spread = Math.max(0, dissolveMs - flash - jitter);
      const count = cols * rows;
      const start = new Float32Array(count);
      const order = new Uint32Array(count);
      for (let i = 0; i < count; i++) {
        const cx = (i % cols) * cell + cell / 2;
        const cy = Math.floor(i / cols) * cell + cell / 2;
        start[i] = (Math.hypot(cx - ox, cy - oy) / reach) * spread + ((hash(i ^ seed) % 1000) / 1000) * jitter;
        order[i] = i;
      }
      order.sort((a, b) => start[a] - start[b]);

      let lit = 0;
      let cleared = 0;
      let startedAt = -1;
      const frame = (now: number) => {
        if (startedAt < 0) startedAt = now;
        const elapsed = now - startedAt;
        while (lit < count && start[order[lit]] <= elapsed) paintCell(order[lit++], palette.flash);
        while (cleared < lit && start[order[cleared]] + flash <= elapsed) clearCell(order[cleared++]);
        if (cleared < count) revealFrame = requestAnimationFrame(frame);
        else finish();
      };
      revealFrame = requestAnimationFrame(frame);
    };

    const repaint = (force = false) => {
      if (state !== "sealed") return;
      const next = readPalette(root);
      // Other scripts (smooth scrolling, scroll locks) also touch <html>; only repaint when a colour changed.
      if (!force && JSON.stringify(next) === JSON.stringify(palette)) return;
      palette = next;
      paintAll();
    };

    const seal = () => {
      if (state === "sealed") return;
      cancelAnimationFrame(revealFrame);
      state = "sealed";
      repaint(true);
      startShimmer();
    };

    resize();
    startShimmer();
    fieldRef.current = { reveal, seal };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(root);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) startShimmer();
    });
    visibilityObserver.observe(root);
    // Follow theme switches on <html>, <body> or the card itself (class, style, data-theme) and the OS scheme.
    const onThemeChange = () => repaint();
    const themeObserver = new MutationObserver(onThemeChange);
    for (const target of [document.documentElement, document.body, root]) {
      themeObserver.observe(target, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    }
    darkScheme.addEventListener("change", onThemeChange);
    const onMotionChange = () => {
      if (reduceMotion.matches && state === "revealing") finish();
      startShimmer();
    };
    reduceMotion.addEventListener("change", onMotionChange);

    return () => {
      fieldRef.current = null;
      cancelAnimationFrame(revealFrame);
      cancelAnimationFrame(shimmerFrame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      themeObserver.disconnect();
      darkScheme.removeEventListener("change", onThemeChange);
      reduceMotion.removeEventListener("change", onMotionChange);
    };
  }, [id, cellSize, duration, shimmer, mounted]);

  React.useEffect(() => {
    revealedRef.current = isRevealed;
    const pending = originRef.current;
    originRef.current = null;
    const field = fieldRef.current;
    if (!field) return;
    // A stale tap (e.g. a controlled parent that revealed later) dissolves from the centre.
    if (isRevealed) field.reveal(pending && performance.now() - pending.at < ORIGIN_TTL_MS ? pending.point : null);
    else field.seal();
  }, [isRevealed]);

  // A null origin dissolves from the centre.
  const revealFrom = (origin: Point | null) => {
    originRef.current = origin ? { point: origin, at: performance.now() } : null;
    setRevealed(true);
  };

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || isRevealed) return;
    // detail is 0 for clicks synthesised from the keyboard.
    if (event.detail === 0) return revealFrom(null);
    // The bounding rect includes CSS transforms such as scale() and the border; the canvas
    // uses the card's untransformed padding box, so map the tap into that space.
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const scaleX = el.offsetWidth ? rect.width / el.offsetWidth : 1;
    const scaleY = el.offsetHeight ? rect.height / el.offsetHeight : 1;
    revealFrom({
      x: (event.clientX - rect.left) / scaleX - el.clientLeft,
      y: (event.clientY - rect.top) / scaleY - el.clientTop,
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || isRevealed || event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      revealFrom(null);
    }
  };

  const handleHide = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setRevealed(false);
    requestAnimationFrame(() => rootRef.current?.focus());
  };

  return (
    <div
      {...props}
      ref={rootRef}
      role={isRevealed || !mounted ? props.role : "button"}
      // -1 once revealed keeps keyboard focus on the card instead of dropping it to the body.
      tabIndex={!mounted ? props.tabIndex : isRevealed ? props.tabIndex ?? -1 : 0}
      aria-label={isRevealed || !mounted ? ariaLabel : ariaLabel ?? (typeof label === "string" ? label : "Reveal hidden content")}
      data-state={!mounted ? "static" : isRevealed ? "revealed" : "sealed"}
      onClick={mounted ? handleClick : onClick}
      onKeyDown={mounted ? handleKeyDown : onKeyDown}
      className={["tap-reveal", className].filter(Boolean).join(" ")}
    >
      {/* Before the content in the DOM so Tab goes card, hide button, then any controls inside the content. */}
      {mounted && hideable && (
        <button
          type="button"
          aria-label={hideLabel}
          tabIndex={isRevealed ? 0 : -1}
          onClick={handleHide}
          // Fades in after the dissolve; once sealed it stops taking taps straight away (contact.css).
          className="tap-reveal__hide"
        >
          <EyeOff aria-hidden="true" strokeWidth={1.75} />
        </button>
      )}

      {/* Hidden from view and assistive tech until revealed. The text is still in the page source, so do not use this for secrets. */}
      <div className={["tap-reveal__content", contentClassName].filter(Boolean).join(" ")}>{children}</div>

      {mounted && <canvas ref={canvasRef} aria-hidden="true" className="tap-reveal__field" />}

      {mounted && (
        <div aria-hidden="true" className="tap-reveal__seal">
          <span className="tap-reveal__chip">
            <Eye aria-hidden="true" strokeWidth={1.75} />
            {label}
          </span>
        </div>
      )}
    </div>
  );
}
