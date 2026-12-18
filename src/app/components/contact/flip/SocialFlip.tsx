import { useEffect, useRef, type MouseEvent as ReactMouseEvent, type ReactElement } from "react";
import { FileDown, Github, Linkedin, Mail, type LucideIcon } from "lucide-react";
import { SITE } from "@/config/site";
import "./socialFlip.css";

/**
 * The Connect section's links as a bar of square tiles that spell TALK. The look follows the
 * owner's reference (a rounded bordered bar, letters on the front, the tiles flipping one after
 * another to show icons, a label above the tile in use, thin light running along the top and
 * bottom edges); the code is the site's own (CSS 3D transforms, no animation library).
 *
 * Every tile is a real link with an aria-label. Pointer hover or keyboard focus anywhere in the
 * bar flips it. On touch screens, which cannot hover, the bar flips once when it comes into view
 * and stays on its icons. Reduced motion: no flip, the icons simply show. The Email tile never
 * shows the address: it scrolls to the tap-reveal card beside it and puts focus there.
 */

export const CONTACT_CARD_ID = "contact-details";

interface Tile {
  letter: string;
  label: string;
  name: string;
  href: string;
  Icon: LucideIcon;
  external?: boolean;
  download?: boolean;
  toCard?: boolean;
}

const TILES: readonly Tile[] = [
  { letter: "T", label: "GitHub", name: "GitHub (opens in a new tab)", href: SITE.socials.github, Icon: Github, external: true },
  { letter: "A", label: "LinkedIn", name: "LinkedIn (opens in a new tab)", href: SITE.socials.linkedin, Icon: Linkedin, external: true },
  { letter: "L", label: "CV", name: "Download my CV (PDF)", href: SITE.cv, Icon: FileDown, download: true },
  { letter: "K", label: "Email", name: "Email: show my email and phone", href: `#${CONTACT_CARD_ID}`, Icon: Mail, toCard: true },
];

/** The Email tile: to the tap-reveal card, focused. Without scripting it is a plain in-page link. */
function goToCard(event: ReactMouseEvent<HTMLAnchorElement>) {
  const card = document.getElementById(CONTACT_CARD_ID);
  const reveal = card?.querySelector<HTMLElement>(".tap-reveal");
  if (!card || !reveal) return;
  event.preventDefault();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
  reveal.focus({ preventScroll: true });
}

export function SocialFlip(): ReactElement {
  const barRef = useRef<HTMLDivElement>(null);

  // Touch screens: flip once, when most of the bar is on screen, and stay flipped. Every device:
  // mark the bar as seen so its edge light runs twice (then only while it is pointed at).
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const touch = window.matchMedia("(hover: none)").matches;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        bar.setAttribute("data-seen", "");
        if (touch) bar.setAttribute("data-flipped", "");
        io.disconnect();
      },
      { threshold: 0.7 },
    );
    io.observe(bar);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={barRef} className="flipbar">
      <span className="flipbar__edge flipbar__edge--top" aria-hidden="true" />
      <span className="flipbar__edge flipbar__edge--bottom" aria-hidden="true" />
      <ul className="flipbar__list" aria-label="Links">
        {TILES.map((tile, index) => (
          <li key={tile.label} style={{ ["--i" as string]: index }}>
            <a
              className="flip"
              href={tile.href}
              aria-label={tile.name}
              {...(tile.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              {...(tile.download ? { download: "" } : {})}
              onClick={tile.toCard ? goToCard : undefined}
            >
              <span className="flip__tip" aria-hidden="true">
                {tile.label}
              </span>
              <span className="flip__card" aria-hidden="true">
                <span className="flip__face flip__face--front">{tile.letter}</span>
                <span className="flip__face flip__face--back">
                  <tile.Icon strokeWidth={1.75} />
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
