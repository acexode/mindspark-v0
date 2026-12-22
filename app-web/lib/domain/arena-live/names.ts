import { seededRng } from "@/lib/domain/utme/random";

/**
 * Call signs. Students in a room see these and nothing else about each other: there is no free text anywhere in the
 * live Arena, so there is nothing to moderate.
 */
const FIRST = ["Swift", "Bold", "Calm", "Bright", "Quick", "Steady", "Sharp", "Golden", "Daring", "Clever", "Mighty", "Silent", "Lucky", "Royal", "Fearless", "Early", "Loud", "Gentle", "Nimble", "Proud", "Iron", "Copper", "Distant", "Rising"];
const SECOND = ["Agama", "Kingfisher", "Pangolin", "Hornbill", "Duiker", "Heron", "Gecko", "Crane", "Civet", "Falcon", "Manatee", "Ibis", "Mongoose", "Antelope", "Parrot", "Leopard", "Tortoise", "Weaver", "Genet", "Buffalo", "Sunbird", "Python", "Eagle", "Catfish"];

export function callSign(seed: string, taken: ReadonlySet<string>): string {
  const rng = seededRng(`name:${seed}`);
  for (let i = 0; i < 400; i++) {
    const name = `${FIRST[Math.floor(rng() * FIRST.length)]} ${SECOND[Math.floor(rng() * SECOND.length)]}`;
    if (!taken.has(name)) return name;
  }
  return `Player ${taken.size + 1}`;
}

/** Letters and digits that cannot be mistaken for each other when read off a board. */
const CODE_LETTERS = "ABCDEFGHJKMNPQRTUVWXY346789";
export const CODE_LENGTH = 5;
const CODE = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`);

export function roomCode(random: () => number): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)]).join("");
}

/** What someone typed, tidied; null when it cannot be a room code. */
export function readCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[\s-]/g, "");
  return CODE.test(code) ? code : null;
}

/** Set messages players can send. Shown with their call sign. */
export const CHEERS = ["Let’s go!", "Well played", "Nearly there", "Good luck", "Stay together", "What a round!"] as const;
