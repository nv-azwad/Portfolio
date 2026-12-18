import type { MouseEvent as ReactMouseEvent } from "react";
import { MESSAGE_ID } from "@/config/site";
import { ContactDetails } from "./ContactDetails";
import { EchoTitle } from "./echo/EchoTitle";
import { SocialFlip } from "./flip/SocialFlip";
import { openMessageDialog } from "./openMessage";
import "./contact.css";

/** The lead's "send me a message" opens the form's dialog; focus comes back to it after. */
function onMessageLink(event: ReactMouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  openMessageDialog(event.currentTarget);
}

/**
 * Connect: the title with its echoes, centred, a short lead, then the tap-reveal card on the
 * left and the TALK links on the right (stacked on phones). The section keeps the id "contact"
 * so old links still land; #connect is an alias anchored at the same spot.
 */
export function Contact() {
  return (
    <section id="contact" className="contact" aria-labelledby="contact-title">
      <span id="connect" className="contact__alias" aria-hidden="true" />
      <div className="contact__inner">
        <header className="contact__head">
          <h2 id="contact-title" className="contact__title">
            <EchoTitle text="Let&rsquo;s Connect" />
          </h2>
          <p className="contact__intro">
            Have a project in mind, or just want to talk it through?{" "}
            <a className="text-link" href={`#${MESSAGE_ID}`} onClick={onMessageLink} aria-haspopup="dialog">
              Send me a message
            </a>{" "}
            and I&rsquo;ll get back to you as soon as I can.
          </p>
          <p className="contact__availability">I&rsquo;m open to work in cybersecurity and full-stack development.</p>
        </header>

        <div className="contact__grid">
          <ContactDetails />
          <div className="contact__links">
            <SocialFlip />
          </div>
        </div>
      </div>
    </section>
  );
}
