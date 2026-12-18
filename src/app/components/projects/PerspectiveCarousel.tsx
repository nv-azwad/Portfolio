/*
 * Adapted from the Perspective Carousel in Vengeance UI.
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
 * Changes for this site: the slides are landscape (an aspect prop) and render anything (a
 * renderSlide prop); the motion runs on CSS transitions over CSS variables rather than
 * framer-motion, so the carousel adds no animation library to the page; pointer swipe and drag
 * (vertical swipes still scroll the page); the side slides are out of the tab order and hidden
 * from assistive tech, with the active slide announced in a polite live region; one caption under
 * the active slide; the Home and End keys; a counter under the caption; a click on the centred card
 * hands over to the page (onActiveClick); and the light-source theme in projects.css. An optional
 * overlay (the WebGL view, FlexCarouselGL.tsx) can draw over the viewport: the carousel keeps its
 * state, keys, swipe, dots and caption, hands the overlay the drag, and asks it which card a
 * click landed on.
 */
import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PerspectiveCarouselItem {
  id: string;
  title: string;
}

export interface PerspectiveCarouselProps<T extends PerspectiveCarouselItem> {
  items: readonly T[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  renderSlide: (item: T, isActive: boolean) => ReactNode;
  /** What the carousel holds, for assistive tech ("Projects"). */
  label: string;
  /** Width over height of every slide. */
  aspect?: number;
  /** Degrees each step away from the centre turns a slide. */
  rotationStep?: number;
  inactiveScale?: number;
  /** Slides further than this from the active one are hidden. */
  visibleRange?: number;
  /** Drawn inside the viewport over the slides, given the current sideways drag in px. */
  overlay?: (drag: number) => ReactNode;
  /** True while the overlay draws the slides (the CSS slides are hidden then). */
  overlayLive?: boolean;
  /** A click on the viewport itself (not after a drag), in client px. */
  onViewportClick?: (clientX: number, clientY: number) => void;
  /** A click on the card that is already in the centre. */
  onActiveClick?: () => void;
}

/** A sideways move past this many px turns the carousel; under the slop it is still a click. */
const SWIPE_THRESHOLD = 40;
const CLICK_SLOP = 6;

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);
const pad = (n: number): string => String(n).padStart(2, "0");

export function PerspectiveCarousel<T extends PerspectiveCarouselItem>({
  items,
  activeIndex,
  onActiveIndexChange,
  renderSlide,
  label,
  aspect = 16 / 10,
  rotationStep = 42,
  inactiveScale = 0.84,
  visibleRange = 2,
  overlay,
  overlayLive = false,
  onViewportClick,
  onActiveClick,
}: PerspectiveCarouselProps<T>) {
  const maxIndex = Math.max(0, items.length - 1);
  const current = clamp(activeIndex, 0, maxIndex);
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<{ x: number; id: number } | null>(null);
  const dragged = useRef(false);

  const select = useCallback(
    (index: number) => onActiveIndexChange(clamp(index, 0, maxIndex)),
    [maxIndex, onActiveIndexChange],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      select(current - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      select(current + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      select(0);
    } else if (event.key === "End") {
      event.preventDefault();
      select(maxIndex);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragStart.current = { x: event.clientX, id: event.pointerId };
    dragged.current = false;
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (!dragged.current && Math.abs(dx) > CLICK_SLOP) {
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (dragged.current) setDrag(dx);
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    dragStart.current = null;
    setDrag(0);
    if (event.type === "pointercancel" || !dragged.current) return; // the page took a vertical swipe
    if (dx <= -SWIPE_THRESHOLD) select(current + 1);
    else if (dx >= SWIPE_THRESHOLD) select(current - 1);
  };
  // A drag ends with a click on whatever is under the pointer: swallow it.
  const onClickCapture = (event: MouseEvent) => {
    if (dragged.current) {
      event.preventDefault();
      event.stopPropagation();
      dragged.current = false;
    }
  };

  if (!items.length) return null;
  const active = items[current];

  return (
    <div
      className="pcar"
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
      data-gl={overlayLive || undefined}
      style={{ "--aspect": aspect, "--step-deg": `${rotationStep}deg`, "--inactive-scale": inactiveScale } as CSSProperties}
    >
      <div
        className="pcar__viewport"
        data-dragging={drag !== 0 || undefined}
        style={{ "--drag": `${drag}px` } as CSSProperties}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        onClick={onViewportClick ? (event) => onViewportClick(event.clientX, event.clientY) : undefined}
      >
        <span className="pcar__light" aria-hidden="true" />
        {overlay?.(drag)}
        {items.map((item, index) => {
          const offset = index - current;
          const isActive = offset === 0;
          const isVisible = Math.abs(offset) <= visibleRange;
          return (
            <div
              key={item.id}
              className="pcar__slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${items.length}: ${item.title}`}
              aria-hidden={isActive ? undefined : true}
              data-active={isActive || undefined}
              data-visible={isVisible || undefined}
              style={{ "--offset": offset, "--distance": Math.abs(offset) } as CSSProperties}
            >
              <button
                type="button"
                className="pcar__card"
                tabIndex={-1}
                aria-label={isActive ? undefined : `Show ${item.title}`}
                onClick={() => (isActive ? onActiveClick?.() : select(index))}
              >
                {renderSlide(item, isActive)}
              </button>
            </div>
          );
        })}
      </div>

      <p className="pcar__caption" aria-live="polite">
        <span className="visually-hidden">
          Project {current + 1} of {items.length}:{" "}
        </span>
        <span key={active.id} className="pcar__caption-text">
          {active.title}
        </span>
        <span className="pcar__count" aria-hidden="true">
          {pad(current + 1)} <span className="pcar__count-of">/ {pad(items.length)}</span>
        </span>
      </p>

      <div className="pcar__controls">
        <button
          type="button"
          className="pcar__arrow"
          aria-label="Previous project"
          disabled={current === 0}
          onClick={() => select(current - 1)}
        >
          <ChevronLeft aria-hidden="true" strokeWidth={1.75} />
        </button>
        <div className="pcar__dots">
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className="pcar__dot"
              aria-label={`Show project ${index + 1}: ${item.title}`}
              aria-current={index === current ? "true" : undefined}
              onClick={() => select(index)}
            />
          ))}
        </div>
        <button
          type="button"
          className="pcar__arrow"
          aria-label="Next project"
          disabled={current === maxIndex}
          onClick={() => select(current + 1)}
        >
          <ChevronRight aria-hidden="true" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
