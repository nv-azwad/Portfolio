import { SITE } from "@/config/site";
import "./footer.css";

/** The close: the name once more, the links, and a way back up. */
export function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <p className="footer__name">{SITE.name}</p>
        <ul className="footer__links">
          <li>
            <a className="text-link" href={SITE.socials.github} target="_blank" rel="noopener noreferrer">
              GitHub<span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </li>
          <li>
            <a className="text-link" href={SITE.socials.linkedin} target="_blank" rel="noopener noreferrer">
              LinkedIn<span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </li>
          <li>
            <a className="text-link" href="#main">
              Back to top
            </a>
          </li>
        </ul>
        <p className="footer__small">&copy; 2026 {SITE.name}. All rights reserved.</p>
      </div>
    </footer>
  );
}
