/**
 * Opens the message form's dialog (MessageDialog.tsx) from anywhere: the site menu's "Send a
 * message" item calls openMessageDialog with the element that focus should return to. If the
 * dialog has not mounted yet (a click during hydration), the request waits for it.
 */
type Opener = (returnTo: HTMLElement | null) => void;

let opener: Opener | null = null;
let waiting: { returnTo: HTMLElement | null } | null = null;

export function registerMessageDialog(open: Opener | null): void {
  opener = open;
  if (open && waiting) {
    const { returnTo } = waiting;
    waiting = null;
    open(returnTo);
  }
}

export function openMessageDialog(returnTo: HTMLElement | null): void {
  if (opener) opener(returnTo);
  else waiting = { returnTo };
}
