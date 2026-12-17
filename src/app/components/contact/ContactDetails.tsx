import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { SITE } from "@/config/site";
import { TapReveal } from "./TapReveal";

const COPIED_MS = 1800;

/**
 * Email and phone behind the tap reveal, in a gradient-bordered card.
 *
 * The reveal only hides things visually: the email is in the page's HTML (it is public anyway,
 * and needs to work as a mailto link). The phone number is not in the HTML at all: it is only
 * written into the page once the card is revealed, which keeps it away from harvesters that read
 * page source. It is still in the JavaScript bundle, so this is a speed bump, not a secret.
 * Without scripting the card is simply open, with the email and without the phone row.
 */
export function ContactDetails() {
  const [revealed, setRevealed] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div className="contact-card">
      <TapReveal
        className="contact-card__reveal"
        contentClassName="contact-card__content"
        label="Show email and phone"
        hideLabel="Hide email and phone"
        revealed={revealed}
        onRevealedChange={setRevealed}
      >
        <dl className="contact-card__list">
          <div className="contact-card__row">
            <dt>Email</dt>
            <dd>
              <a className="contact-card__value" href={`mailto:${SITE.email}`}>
                {SITE.email}
              </a>
              <CopyButton text={SITE.email} what="email address" />
            </dd>
          </div>
          {mounted && (
            <div className="contact-card__row">
              <dt>Phone</dt>
              <dd>
                {revealed ? (
                  <a className="contact-card__value" href={SITE.phone.href}>
                    {SITE.phone.display}
                  </a>
                ) : (
                  // Holds the line's height until the number is written in.
                  <span className="contact-card__value" aria-hidden="true">
                    +00 00-000 0000
                  </span>
                )}
              </dd>
            </div>
          )}
        </dl>
      </TapReveal>
    </div>
  );
}

function CopyButton({ text, what }: { text: string; what: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      // No clipboard (an insecure context, or permission refused): open the mail app instead.
      window.location.href = `mailto:${text}`;
    }
  };

  return (
    <>
      <button type="button" className="copy-button" onClick={copy} data-copied={copied || undefined}>
        {copied ? <Check aria-hidden="true" strokeWidth={2} /> : <Copy aria-hidden="true" strokeWidth={1.75} />}
        <span>{copied ? "Copied" : "Copy"}</span>
        <span className="visually-hidden"> {what}</span>
      </button>
      <span className="visually-hidden" role="status">
        {copied ? `The ${what} is copied` : ""}
      </span>
    </>
  );
}
