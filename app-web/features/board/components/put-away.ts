import type { BoardDoc, BoardLink } from "@/lib/domain/board/types";

/**
 * Sketches put away while their last save was still on its way. Going to the next question closes the sketch at once;
 * coming straight back must wait for that save, or take over the drawing if it never got through, and not open an older
 * one from the server.
 */
export interface LeftOver {
  id: string;
  doc: BoardDoc;
  rev: number;
}

/** Ends the closed sketch's saving and gives back what it had not saved, or null when everything was. */
type TakeBack = () => Promise<LeftOver | null>;

const away = new Map<string, TakeBack>();
const drawn = new Set<string>();
const keyOf = (link: BoardLink) => `${link.kind}|${link.ref}`;

export function putAway(link: BoardLink, take: TakeBack): void {
  let taken: Promise<LeftOver | null> | null = null;
  away.set(keyOf(link), () => (taken ??= take()));
}

/** May be asked more than once (a sketch opened, closed and opened again while it waits): the answer is the same. */
export async function takeBack(link: BoardLink): Promise<LeftOver | null> {
  return (await away.get(keyOf(link))?.()) ?? null;
}

/** The sketch is open again and saving for itself. */
export const takenBack = (link: BoardLink) => void away.delete(keyOf(link));

/** Remembered while the page is open, so the button can say there is a sketch here already. */
export const noteDrawn = (link: BoardLink) => void drawn.add(keyOf(link));
export const wasDrawn = (link: BoardLink) => drawn.has(keyOf(link));
