import { useState } from "react";
import "./nav.css";
import { SECTIONS, SITE } from "@/config/site";
import { useActiveSection } from "./useActiveSection";
import { useScrolledPast } from "./useScrolledPast";
import { SiteMenu } from "./menu/SiteMenu";

/**
 * A plain bar at every width: the name (in a capsule that fades in once the hero's monument has
 * scrolled away), the one action, and the Menu capsule that opens the staggered site menu from
 * the right (menu/SiteMenu.tsx). The section links live in that menu, not in the bar.
 */
export function Nav() {
  const scrolled = useScrolledPast(48);
  const active = useActiveSection(SECTIONS.map((s) => s.id));
  const [open, setOpen] = useState(false);

  return (
    <header className="nav" data-scrolled={scrolled ? "" : undefined} data-open={open ? "" : undefined}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <div className="nav__bar">
        <a className="nav__brand" href="#top" aria-label={`${SITE.name}, back to the top`}>
          <span className="nav__brand-text">{SITE.name}</span>
        </a>

        <a className="nav__action button" href="#contact">
          Get in touch
        </a>

        <SiteMenu open={open} onOpenChange={setOpen} active={active} />
      </div>
    </header>
  );
}
