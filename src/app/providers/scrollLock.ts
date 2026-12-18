/**
 * The page's one scroll lock, used while the site menu or the message dialog is open. Each
 * holder locks and unlocks under its own name, so the menu closing as the dialog opens (the
 * menu's "Send a message") cannot release the dialog's lock. It stops Lenis (when it runs)
 * and hides the root's overflow, keeping the scrollbar's width as padding so nothing shifts.
 * Unlocking is synchronous, so a link clicked inside the menu can scroll the page straight away
 * (Lenis's own anchor handling, or the browser's, runs after the click handler).
 */

interface Stoppable {
  stop(): void;
  start(): void;
}

let lenis: Stoppable | null = null;
const holders = new Set<string>();

/** SmoothScrollProvider registers its Lenis instance here, and null when it is destroyed. */
export function registerSmoothScroll(instance: Stoppable | null): void {
  lenis = instance;
  if (instance && holders.size) instance.stop();
}

export function lockScroll(holder = "menu"): void {
  const already = holders.size > 0;
  holders.add(holder);
  if (already) return;
  const root = document.documentElement;
  const gap = window.innerWidth - root.clientWidth;
  root.style.setProperty("--lock-gap", `${gap}px`);
  root.setAttribute("data-scroll-locked", "");
  lenis?.stop();
}

export function unlockScroll(holder = "menu"): void {
  if (!holders.delete(holder) || holders.size) return;
  const root = document.documentElement;
  root.removeAttribute("data-scroll-locked");
  root.style.removeProperty("--lock-gap");
  lenis?.start();
}
