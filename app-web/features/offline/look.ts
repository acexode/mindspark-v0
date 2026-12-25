/**
 * How a page should look for this student, kept on the device while they are online, because the offline page is made
 * without knowing who is asking. The theme already has its own place (ms.theme).
 */
export interface Look {
  dyslexia?: string;
  contrast?: string;
  motion?: string;
  readAloud?: string;
  scale?: string;
  level?: string;
  /** "Ask how sure I am" (Profile). */
  asks?: boolean;
}

const LOOK_KEY = "ms.look";

export function rememberLook(level: string, asks: boolean): void {
  const root = document.documentElement;
  const { dyslexia, contrast, motion, readAloud } = root.dataset;
  const look: Look = { dyslexia, contrast, motion, readAloud, scale: root.style.getPropertyValue("--text-scale") || undefined, level, asks };
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    // Storage blocked: the offline page is drawn in the ordinary way.
  }
}

export function readLook(): Look {
  try {
    return (JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null") as Look | null) ?? {};
  } catch {
    return {};
  }
}

/** Runs before the offline page is painted, so nobody who needs large text or high contrast first sees it without. */
export const LOOK_SCRIPT = `try{var l=JSON.parse(localStorage.getItem("${LOOK_KEY}")||"{}"),r=document.documentElement;["dyslexia","contrast","motion","readAloud","level"].forEach(function(k){if(typeof l[k]==="string"&&!r.dataset[k])r.dataset[k]=l[k]});if(l.scale&&!r.style.getPropertyValue("--text-scale"))r.style.setProperty("--text-scale",l.scale)}catch(e){}`;
