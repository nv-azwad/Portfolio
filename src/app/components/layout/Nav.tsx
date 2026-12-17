import { useEffect, useId, useRef, useState } from "react";
import "./nav.css";
import { SECTIONS, SITE } from "@/config/site";
import { useActiveSection } from "./useActiveSection";
import { useScrolledPast } from "./useScrolledPast";

/**
 * A plain bar: the name (in a capsule that fades in once the hero's monument has scrolled
 * away), four links and one action. On phones the links fold behind a "Menu" button.
 * No backdrop blur: the capsules are solid, so no content shows through as it passes under.
 */
export function Nav() {
  const scrolled = useScrolledPast(48);
  const active = useActiveSection(SECTIONS.map((s) => s.id));
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  // Escape closes the menu and gives focus back to its button.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="nav" data-scrolled={scrolled ? "" : undefined} data-open={open ? "" : undefined}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <div className="nav__bar">
        <a className="nav__brand" href="#top" aria-label={`${SITE.name}, back to the top`}>
          <span className="nav__brand-text">{SITE.name}</span>
        </a>

        <nav className="nav__links" aria-label="Main">
          <ul>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} aria-current={active === s.id ? "location" : undefined}>
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <a className="nav__action button" href="#contact">
          Get in touch
        </a>

        <button
          ref={toggleRef}
          type="button"
          className="nav__toggle"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>

      <nav id={menuId} className="nav__menu" aria-label="Main" hidden={!open}>
        <ul>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} onClick={() => setOpen(false)}>
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        <a className="button" href="#contact" onClick={() => setOpen(false)}>
          Get in touch
        </a>
      </nav>
    </header>
  );
}
