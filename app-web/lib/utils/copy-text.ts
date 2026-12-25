/**
 * Puts text on the clipboard. Browsers give `navigator.clipboard` only to https pages and localhost, and a school's own
 * server on the Wi-Fi is neither, so there the older way is used: a hidden box, selected and copied.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refused (no permission, or the page isn't in front): try the older way.
  }
  const focused = document.activeElement;
  const box = document.createElement("textarea");
  box.value = text;
  box.readOnly = true;
  // On the screen, or iPhones won't select it; in place, so the page doesn't jump.
  box.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  // Inside an open dialog, because one keeps the focus to itself.
  (focused?.closest("dialog") ?? document.body).append(box);
  box.select();
  box.setSelectionRange(0, text.length);
  let done = false;
  try {
    done = document.execCommand("copy");
  } catch {
    done = false;
  }
  box.remove();
  if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  return done;
}
