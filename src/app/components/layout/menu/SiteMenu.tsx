/*
 * Adapted from Staggered Menu in React Bits (https://reactbits.dev, Docs section, free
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
 * Changes for this site: rebuilt without gsap. The open and close timeline (pre-layers sliding
 * in one after another, then the panel, the items rising with a small rotation, the numbering
 * fading in, the socials rising) is CSS transitions whose delays come from each element's index
 * (siteMenu.css); the component only sets data-open. TypeScript, no 'use client', no logo, no
 * left position, no colour props: the palette comes from the tokens, and one token
 * (--menu-dark in tokens.css) switches the panel between champagne and deep indigo.
 * Accessibility, which the original lacks: the closed panel is inert (not just aria-hidden with
 * focusable links); focus moves into the panel on open and back to the button on close; Tab is
 * trapped while open and everything else on the page is inert; Escape, a click outside and any
 * link close it; the button's name follows its visible label; the page scroll locks only while
 * it is open; links land on their sections through the browser or Lenis. The links are real
 * anchors in the prerendered HTML. Reduced motion: instant open and close.
 * December 2026: the menu serves every width (the bar's own links are gone), the current section
 * is marked (aria-current and an amber bar), and a fifth item, "Send a message", opens the
 * message form's dialog (contact/MessageDialog.tsx) instead of scrolling.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { MESSAGE_ID, SECTIONS, SITE } from "@/config/site";
import { openMessageDialog } from "@/app/components/contact/openMessage";
import { lockScroll, unlockScroll } from "@/app/providers/scrollLock";
import "./siteMenu.css";

export interface SiteMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The section on screen (useActiveSection), marked in the list. */
  active: string | null;
}

/** Everything outside the menu that must not take focus or clicks while it is open. */
const OUTSIDE = "#main, .footer, .ending, .skip-link, .nav__brand, .nav__action";

const FOCUSABLE = "a[href], button:not([disabled])";

/** The close transition's length (siteMenu.css --close); the overlay leaves the layout after it. */
const CLOSE_MS = 320;

/** useLayoutEffect in the browser, useEffect while prerendering (where it would only warn). */
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** React 18 has no typed `inert`; an empty string renders the attribute, undefined removes it. */
const inertProp = (on: boolean) => (on ? { inert: "" } : {}) as Record<string, string>;

export function SiteMenu({ open, onOpenChange, active }: SiteMenuProps) {
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // How the menu last closed: a link moves focus to its section, anything else to the button.
  const closedByLink = useRef(false);
  const wasOpen = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // While closed (and done closing) the overlay is display: none, so it costs no layout on load.
  // Opening mounts it in its closed state first, then sets data-open, so the transitions run.
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    setShown(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setMounted(false), reduce ? 0 : CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  useBrowserLayoutEffect(() => {
    if (!open || !mounted || shown) return;
    rootRef.current?.getBoundingClientRect(); // fix the closed state's styles before opening
    setShown(true);
  }, [open, mounted, shown]);

  // Open: lock scroll, make the rest of the page inert, move focus in. Close: undo, return focus.
  useEffect(() => {
    if (!shown) {
      if (wasOpen.current && !closedByLink.current) toggleRef.current?.focus({ preventScroll: true });
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    closedByLink.current = false;
    lockScroll();
    const outside = Array.from(document.querySelectorAll<HTMLElement>(OUTSIDE));
    outside.forEach((el) => el.setAttribute("inert", ""));
    const first = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus({ preventScroll: true });
    return () => {
      outside.forEach((el) => el.removeAttribute("inert"));
      unlockScroll();
    };
  }, [shown]);

  // Escape, Tab kept inside (the button and the panel), and a click anywhere else.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onOpenChange(false);
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      const toggle = toggleRef.current;
      if (!panel || !toggle) return;
      const stops = [toggle, ...Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))];
      const index = stops.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? (index <= 0 ? stops.length - 1 : index - 1) : (index + 1) % stops.length;
      event.preventDefault();
      stops[next].focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || toggleRef.current?.contains(target)) return;
      onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, onOpenChange]);

  // A link closes the menu and unlocks the page in the same click, so the browser (or Lenis,
  // which listens after React) scrolls to the section as it would from any in-page link.
  const onLink = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    closedByLink.current = event.currentTarget.getAttribute("href")?.startsWith("#") ?? false;
    document.querySelectorAll(OUTSIDE).forEach((el) => el.removeAttribute("inert"));
    unlockScroll();
    onOpenChange(false);
  };

  // "Send a message": close the menu without handing focus back to its button, then open the
  // dialog, which takes focus and returns it to the Menu button when it closes.
  const onMessage = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    closedByLink.current = true;
    document.querySelectorAll(OUTSIDE).forEach((el) => el.removeAttribute("inert"));
    unlockScroll();
    onOpenChange(false);
    openMessageDialog(toggleRef.current);
  };

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        className="smenu-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onOpenChange(!open)}
      >
        <span className="visually-hidden">{open ? "Close menu" : "Menu"}</span>
        <span className="smenu-toggle__text" aria-hidden="true">
          <span className="smenu-toggle__lines">
            <span>Menu</span>
            <span>Close</span>
          </span>
        </span>
        <span className="smenu-toggle__icon" aria-hidden="true">
          <span />
          <span />
        </span>
      </button>

      <div
        ref={rootRef}
        className="smenu"
        data-mounted={mounted ? "" : undefined}
        data-open={shown ? "" : undefined}
      >
        <div className="smenu__scrim" aria-hidden="true" />
        <div className="smenu__layers" aria-hidden="true">
          <span className="smenu__layer" style={{ ["--i" as string]: 0 }} />
          <span className="smenu__layer" style={{ ["--i" as string]: 1 }} />
        </div>
        <div
          ref={panelRef}
          id={panelId}
          className="smenu__panel"
          role="dialog"
          aria-modal="true"
          aria-label="Site menu"
          {...inertProp(!shown)}
        >
          <nav className="smenu__nav" aria-label="Menu">
            <ol className="smenu__list">
              {SECTIONS.map((section, index) => (
                <li key={section.id} className="smenu__item" style={{ ["--i" as string]: index }}>
                  <a
                    className="smenu__link"
                    href={`#${section.id}`}
                    onClick={onLink}
                    aria-current={active === section.id ? "location" : undefined}
                  >
                    <span className="smenu__label">{section.label}</span>
                    <span className="smenu__num" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </a>
                </li>
              ))}
              <li className="smenu__item smenu__item--message" style={{ ["--i" as string]: SECTIONS.length }}>
                <a className="smenu__link" href={`#${MESSAGE_ID}`} onClick={onMessage} aria-haspopup="dialog">
                  <span className="smenu__label">Send a message</span>
                  <span className="smenu__num" aria-hidden="true">
                    {String(SECTIONS.length + 1).padStart(2, "0")}
                  </span>
                </a>
              </li>
            </ol>
          </nav>
          <div className="smenu__socials">
            {/* Not a heading: in the page source this sits before the h1. */}
            <p className="smenu__socials-title">Elsewhere</p>
            <ul className="smenu__socials-list">
              <li style={{ ["--i" as string]: 0 }}>
                <a className="smenu__social" href={SITE.socials.github} target="_blank" rel="noopener noreferrer" onClick={onLink}>
                  GitHub<span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              </li>
              <li style={{ ["--i" as string]: 1 }}>
                <a className="smenu__social" href={SITE.socials.linkedin} target="_blank" rel="noopener noreferrer" onClick={onLink}>
                  LinkedIn<span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              </li>
              <li style={{ ["--i" as string]: 2 }}>
                <a className="smenu__social" href={SITE.cv} download onClick={onLink}>
                  Download my CV
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
