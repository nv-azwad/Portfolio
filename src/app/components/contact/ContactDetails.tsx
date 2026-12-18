import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from "react";
import { Check, Copy } from "lucide-react";
import { SITE } from "@/config/site";
import { useEffectGate } from "../effects/useEffectGate";
import { useGLLease } from "../effects/glBudget";
import { TapReveal } from "./TapReveal";
import { CONTACT_CARD_ID } from "./flip/SocialFlip";
import type { ElectricBorderProps } from "./electric/ElectricBorder";

const COPIED_MS = 1800;

// Its own chunk, fetched only when the card comes near the screen on a capable device. If the
// chunk cannot load (offline, a failed request), nothing renders and the gradient border stays.
const ElectricBorder = lazy<ComponentType<ElectricBorderProps>>(() =>
  import("./electric/ElectricBorder").catch(() => ({ default: () => null })),
);

/**
 * Email and phone behind the tap reveal, in a gradient-bordered card.
 *
 * Neither is in the page's HTML: both are written in only once the page runs in a browser (the
 * phone only once the card is revealed), which keeps them away from harvesters that read page
 * source. They are still in the JavaScript bundle, so this is a speed bump, not a secret.
 * Without scripting the card says where else to find Azwad instead.
 */
export function ContactDetails() {
  const [revealed, setRevealed] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const cardRef = useRef<HTMLDivElement>(null);
  // The border holds one of the page's WebGL contexts while the card is near the screen
  // (effects/glBudget.ts); without it the gradient border stays.
  const electricGated = useEffectGate(cardRef);
  const electricAllowed = useGLLease(cardRef, electricGated);
  // The static gradient border stays until the electric border has drawn its first frame.
  const [electricLive, setElectricLive] = useState(false);

  return (
    <div ref={cardRef} id={CONTACT_CARD_ID} className="contact-card" data-electric={electricAllowed && electricLive ? "on" : undefined}>
      <TapReveal
        className="contact-card__reveal"
        contentClassName="contact-card__content"
        label="Show email and phone"
        hideLabel="Hide email and phone"
        revealed={revealed}
        onRevealedChange={setRevealed}
      >
        {mounted ? (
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
          </dl>
        ) : (
          // Only seen without scripting (the browser swaps it for the list straight away).
          <p className="contact-card__noscript">
            My email and phone show here when JavaScript is on. You can also find me on{" "}
            <a className="text-link" href={SITE.socials.linkedin}>
              LinkedIn
            </a>
            .
          </p>
        )}
      </TapReveal>
      {electricAllowed && (
        <Suspense fallback={null}>
          <ElectricBorder calm={revealed} onLiveChange={setElectricLive} />
        </Suspense>
      )}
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
