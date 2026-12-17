import { FileDown } from "lucide-react";
import { SITE } from "@/config/site";
import { ContactDetails } from "./ContactDetails";
import { ContactForm } from "./ContactForm";
import "./contact.css";

export function Contact() {
  return (
    <section id="contact" className="contact" aria-labelledby="contact-title">
      <div className="contact__inner">
        <div className="contact__lead">
          <h2 id="contact-title" className="contact__title">
            Let&rsquo;s work together
          </h2>
          <p className="contact__intro">
            Have a project in mind, or just want to talk it through? Send me a message and I&rsquo;ll get
            back to you as soon as I can.
          </p>
          <p className="contact__availability">I&rsquo;m open to work in cybersecurity and full-stack development.</p>

          <ContactDetails />

          <div className="contact__more">
            <a className="button button--secondary" href={SITE.cv} download>
              <FileDown aria-hidden="true" strokeWidth={1.75} />
              Download my CV
            </a>
            <ul className="contact__socials">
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
            </ul>
          </div>
        </div>

        <div className="contact__form-wrap">
          <h3 className="contact__form-title">Send a message</h3>
          <ContactForm />
        </div>
      </div>
    </section>
  );
}
