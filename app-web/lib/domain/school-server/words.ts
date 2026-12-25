import { LOW_ROOM, ROOM_TO_LEAVE } from "./copies";

/** The sentences on the server page. Plain, for somebody who has never run a server. */

export function sizeWords(bytes: number): string {
  if (bytes < 1024 * 1024) return "less than 1 MB";
  const mb = bytes / 1024 ** 2;
  if (mb < 1000) return `${Math.round(mb)} MB`;
  const gb = bytes / 1024 ** 3;
  return `${gb < 10 ? gb.toFixed(1).replace(/\.0$/, "") : Math.round(gb)} GB`;
}

export type RoomState = "plenty" | "low" | "full";
export const roomState = (free: number): RoomState => (free < ROOM_TO_LEAVE ? "full" : free < LOW_ROOM ? "low" : "plenty");

export function roomWords(free: number): string {
  const state = roomState(free);
  if (state === "plenty") return "Plenty of room.";
  if (state === "low") return "Getting full. Delete files you don't need from this computer, or move them to another drive.";
  return "Nearly full. No more safety copies can be made until there is more room. Delete files you don't need from this computer.";
}

const DAY = 24 * 60 * 60 * 1000;

/** "today at 02:00", "yesterday at 14:10", "on Monday 21 December". */
export function whenWords(at: number, now: number): string {
  const day = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(at);
  const days = Math.round((day(now) - day(at)) / DAY);
  if (days <= 0) return `today at ${time}`;
  if (days === 1) return `yesterday at ${time}`;
  return `on ${new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(at)}`;
}

/** A copy is worrying once it is older than a long weekend. */
export const copyIsOld = (at: number | null, now: number): boolean => at === null || now - at > 4 * DAY;

export interface Helpers {
  internet: boolean;
  /** An online model is set up for the whole school. */
  onlineKey: boolean;
  /** The online model's own address answers. */
  onlineUp: boolean;
  /** Ollama answers on this computer. */
  local: boolean;
}

/** What the AI tutor can do at this moment, and what that means for a student. */
export function tutorWords({ internet, onlineKey, onlineUp, local }: Helpers): { state: "online" | "local" | "lessons"; title: string; detail: string } {
  if (onlineKey && onlineUp) return { state: "online", title: "The AI tutor is on", detail: "It answers over this computer's internet connection. Students' phones need no internet of their own." };
  const why = !onlineKey ? "" : internet ? " The online tutor isn't answering just now." : " The online tutor comes back when the internet does.";
  if (local) return { state: "local", title: "The AI tutor runs on this computer", detail: `It needs no internet. With many students asking at once, answers will be slow.${why}` };
  return {
    state: "lessons",
    title: "The tutor answers from the lessons",
    detail: `Students still get hints and explanations taken from their lessons. Lessons, practice, class tests, results and registers all work as usual.${why}`,
  };
}

export const internetWords = (internet: boolean): { title: string; detail: string } =>
  internet
    ? { title: "This computer has internet", detail: "Mindspark uses it only for the AI tutor. Everything else stays in the school." }
    : { title: "This computer has no internet", detail: "That's fine. Students need the school's Wi-Fi, not the internet." };

export function usingWords(now: number): string {
  if (now === 0) return "Nobody is using it just now";
  return now === 1 ? "1 person is using it now" : `${now} people are using it now`;
}
