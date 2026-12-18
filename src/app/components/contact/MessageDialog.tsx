import { useCallback, useEffect, useRef } from "react";
import { X } from "lucide-react";
import { MESSAGE_ID } from "@/config/site";
import { lockScroll, unlockScroll } from "@/app/providers/scrollLock";
import { ContactForm } from "./ContactForm";
import { registerMessageDialog } from "./openMessage";
import "./messageDialog.css";

/** The close transition's length (messageDialog.css --mdialog-close). */
const CLOSE_MS = 150;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([tabindex="-1"]), textarea, [tabindex]:not([tabindex="-1"])';

/**
 * The message form in a real modal (a native <dialog> opened with showModal), opened by the
 * menu's "Send a message" item or by a link to #message. Focus moves to the first field and Tab
 * stays inside; Escape, the close button and a click on the dimmed page close it; focus then
 * goes back to the Menu button (or whatever opened it); the page behind does not scroll.
 *
 * The form is in the prerendered HTML once, here. Without scripting, a link to #message shows
 * the dialog as a plain panel (the :target rule in messageDialog.css) and the form posts
 * straight to Formspree.
 */
export function MessageDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnRef = useRef<HTMLElement | null>(null);
  const closingRef = useRef(0);

  const finishClose = useCallback(() => {
    const dialog = dialogRef.current;
    closingRef.current = 0;
    if (!dialog) return;
    dialog.removeAttribute("data-state");
    if (dialog.open) dialog.close();
    unlockScroll("dialog");
    if (window.location.hash === `#${MESSAGE_ID}`) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    const back = returnRef.current?.isConnected ? returnRef.current : document.querySelector<HTMLElement>(".smenu-toggle");
    back?.focus({ preventScroll: true });
    returnRef.current = null;
  }, []);

  const close = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog?.open || closingRef.current) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) return finishClose();
    dialog.setAttribute("data-state", "closing");
    closingRef.current = window.setTimeout(finishClose, CLOSE_MS);
  }, [finishClose]);

  const open = useCallback((returnTo: HTMLElement | null) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (closingRef.current) {
      window.clearTimeout(closingRef.current);
      closingRef.current = 0;
    }
    returnRef.current = returnTo;
    if (!dialog.open) {
      lockScroll("dialog");
      dialog.showModal();
    }
    dialog.querySelector<HTMLElement>("input:not([tabindex='-1'])")?.focus({ preventScroll: true });
    // The next frame: the closed state's styles are fixed, so the open transition runs.
    requestAnimationFrame(() => dialog.setAttribute("data-state", "open"));
  }, []);

  useEffect(() => {
    registerMessageDialog(open);
    const fromHash = () => {
      if (window.location.hash === `#${MESSAGE_ID}`) open(null);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => {
      registerMessageDialog(null);
      window.removeEventListener("hashchange", fromHash);
    };
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Escape: the browser's cancel, taken over so the close can animate and focus can return.
    const onCancel = (event: Event) => {
      event.preventDefault();
      close();
    };
    // A click on the dimmed page lands on the dialog element itself (its panel fills the rest).
    const onClick = (event: MouseEvent) => {
      if (event.target === dialog) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const stops = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!stops.length) return;
      const index = stops.indexOf(document.activeElement as HTMLElement);
      const last = stops.length - 1;
      if (event.shiftKey && index <= 0) {
        event.preventDefault();
        stops[last].focus();
      } else if (!event.shiftKey && index === last) {
        event.preventDefault();
        stops[0].focus();
      }
    };
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("click", onClick);
    dialog.addEventListener("keydown", onKey);
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("click", onClick);
      dialog.removeEventListener("keydown", onKey);
      if (closingRef.current) window.clearTimeout(closingRef.current);
    };
  }, [close]);

  return (
    <dialog ref={dialogRef} id={MESSAGE_ID} className="mdialog" aria-labelledby="message-title" data-lenis-prevent="">
      <div className="mdialog__panel">
        <div className="mdialog__head">
          <h2 id="message-title" className="mdialog__title">
            Send a message
          </h2>
          {/* A link, so it also closes the no-script panel (back to Connect). */}
          <a
            className="mdialog__close"
            href="#contact"
            onClick={(event) => {
              event.preventDefault();
              close();
            }}
          >
            <X aria-hidden="true" strokeWidth={1.75} />
            <span className="visually-hidden">Close</span>
          </a>
        </div>
        <p className="mdialog__intro">I&rsquo;ll reply to the email address you give as soon as I can.</p>
        <ContactForm />
      </div>
    </dialog>
  );
}
