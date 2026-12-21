import { SKILLS, SKILL_CATEGORIES, findSkillByCommand } from "./catalogue";
import type { SkillCategory, SkillDefinition, SkillLevel, SkillOffline } from "./types";

/**
 * The tutor's slash palette (plan §7.4): which skills work in a conversation,
 * how typing filters them, and how a typed command is read back. Pure, so the
 * ranking is tested without a browser.
 */

export interface PaletteEntry {
  skill: SkillDefinition;
  /** "converse" runs in the conversation; "open" goes to the skill's page for this lesson. */
  action: "converse" | "open";
  href?: string;
}

export interface PaletteGroup {
  category: SkillCategory;
  name: string;
  entries: PaletteMatch[];
}

export interface PaletteMatch extends PaletteEntry {
  /** The command or alias that matched what was typed, shown in the mono chip. */
  matched: string;
  score: number;
}

/**
 * Skills offered in the tutor at this level: every available dialogue skill, plus
 * lesson skills that are ready for the unit being discussed (they open their page).
 */
export function tutorPalette(level: SkillLevel, openable: ReadonlyArray<{ id: string; href: string }> = []): PaletteEntry[] {
  const hrefs = new Map(openable.map((entry) => [entry.id, entry.href]));
  const converse: PaletteEntry[] = [];
  const open: PaletteEntry[] = [];
  for (const skill of SKILLS) {
    if (skill.status !== "available" || !skill.levels.includes(level)) continue;
    if (skill.renderer === "dialogue" && skill.dialogue) converse.push({ skill, action: "converse" });
    else if (hrefs.has(skill.id)) open.push({ skill, action: "open", href: hrefs.get(skill.id) });
  }
  // In a conversation, the skills that run in it come first.
  return [...converse, ...open];
}

function words(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

/** How well one entry matches the typed query (without its slash); 0 means no match. */
export function scoreEntry(skill: SkillDefinition, query: string): { score: number; matched: string } {
  const q = query.trim().toLowerCase().replace(/^\//, "");
  if (!q) return { score: 1, matched: skill.command };
  const names = [skill.command, ...skill.aliases].map((name) => name.slice(1));

  if (names[0] === q) return { score: 120, matched: skill.command };
  const exactAlias = names.findIndex((name, i) => i > 0 && name === q);
  if (exactAlias > 0) return { score: 110, matched: `/${names[exactAlias]}` };
  if (names[0].startsWith(q)) return { score: 100 - names[0].length / 100, matched: skill.command };
  const alias = names.findIndex((name, i) => i > 0 && name.startsWith(q));
  if (alias > 0) return { score: 90, matched: `/${names[alias]}` };
  if (words(skill.name).some((word) => word.startsWith(q))) return { score: 70, matched: skill.command };
  // One letter inside a word matches almost everything, so substrings need two.
  if (q.length < 2) return { score: 0, matched: skill.command };
  const inside = names.findIndex((name) => name.replace(/-/g, "").includes(q.replace(/-/g, "")));
  if (inside >= 0) return { score: 50, matched: `/${names[inside]}` };
  if (skill.name.toLowerCase().includes(q)) return { score: 40, matched: skill.command };
  if (q.length >= 3 && skill.summary.toLowerCase().includes(q)) return { score: 10, matched: skill.command };
  return { score: 0, matched: skill.command };
}

/**
 * Entries that match, grouped by category. With no query, groups follow the
 * order of the entries (conversation skills first); while typing, the group
 * holding the best match comes first.
 */
export function filterPalette(entries: readonly PaletteEntry[], query: string): PaletteGroup[] {
  const order = new Map(entries.map((entry, index) => [entry.skill.id, index]));
  const matches: PaletteMatch[] = entries
    .map((entry) => ({ ...entry, ...scoreEntry(entry.skill, query) }))
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || order.get(a.skill.id)! - order.get(b.skill.id)!);

  const groups = SKILL_CATEGORIES.map((category) => ({
    category: category.id,
    name: category.name,
    entries: matches.filter((match) => match.skill.category === category.id),
  })).filter((group) => group.entries.length > 0);

  if (query.trim().replace(/^\//, "")) groups.sort((a, b) => b.entries[0].score - a.entries[0].score);
  else groups.sort((a, b) => order.get(a.entries[0].skill.id)! - order.get(b.entries[0].skill.id)!);
  return groups;
}

/** The groups flattened in display order: what the arrow keys move through. */
export function flattenGroups(groups: readonly PaletteGroup[]): PaletteMatch[] {
  return groups.flatMap((group) => group.entries);
}

/** The query while the student is typing a command ("/soc" gives "soc"), or null when the palette should be shut. */
export function slashQuery(input: string): string | null {
  const match = /^\/([a-z-]*)$/i.exec(input);
  return match ? match[1].toLowerCase() : null;
}

/** "/socrates why is the sum negative?" gives the skill and the rest of the message. */
export function parseSlashCommand(input: string): { skill: SkillDefinition; rest: string } | null {
  const match = /^(\/[a-z-]+)(?:\s+([\s\S]*))?$/i.exec(input.trim());
  if (!match) return null;
  const skill = findSkillByCommand(match[1]);
  return skill ? { skill, rest: (match[2] ?? "").trim() } : null;
}

const PALETTE_TAGS: Partial<Record<SkillOffline, string>> = {
  full: "Offline",
  degraded: "Simpler offline",
  "online-only": "Needs internet",
};

export type PaletteTagTone = "offline" | "partial" | "online";

/** The small tag beside a palette row, when the skill's offline behaviour is worth knowing. */
export function paletteTag(entry: PaletteEntry): { label: string; tone: PaletteTagTone } | null {
  const offline = entry.action === "open" ? "full" : entry.skill.offline;
  const label = PALETTE_TAGS[offline];
  if (!label) return null;
  return { label, tone: offline === "full" ? "offline" : offline === "degraded" ? "partial" : "online" };
}
