import { SITE } from "@/config/site";
import { ScrollFloatName } from "./ScrollFloatName";
import { AuroraEnding } from "../ending/AuroraEnding";
import "./footer.css";

/**
 * The close: the name once more, floating up into place, then the aurora as the last band of
 * the page with the way back up and the copyright line at its foot. The links live in Connect.
 */
export function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <ScrollFloatName className="footer__name" text={SITE.name} />
      </div>
      <AuroraEnding>
        <div className="footer__meta">
          <a className="text-link" href="#main">
            Back to top
          </a>
          <p className="footer__small">&copy; 2026 {SITE.name}. All rights reserved.</p>
        </div>
      </AuroraEnding>
    </footer>
  );
}
