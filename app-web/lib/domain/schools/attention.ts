import { plural } from "@/lib/domain/classes/labels";
import { dateWords } from "./calendar";
import { listWords } from "./staff-rules";
import type { InviteCode, SchoolCalendar, SchoolClass, Teaching } from "./types";

/** One thing at a school that somebody should do, most pressing first. `to` is a page under the school. */
export interface Attention {
  id: string;
  title: string;
  why: string;
  to: string;
  action: string;
}

interface Facts {
  /** Waiting for our call: nobody can be given a class yet, so those gaps are not theirs to fill. */
  waiting?: boolean;
  /** In school order, with the names people read. */
  classes: ReadonlyArray<Pick<SchoolClass, "id" | "classTeacherId"> & { name: string }>;
  teaching: ReadonlyArray<Pick<Teaching, "classId" | "subjectKey" | "staffId">>;
  subjects: ReadonlyMap<string, string>;
  /** Students on a list who have no account yet. */
  withoutLogIn: number;
  invites: ReadonlyArray<Pick<InviteCode, "kind" | "grant" | "expiresAt" | "usedAt">>;
  calendar: SchoolCalendar | null;
  /** The name of the term in `calendar`. */
  termName: string;
  today: string;
  now: number;
}

const SOON_MS = 2 * 24 * 60 * 60 * 1000;
/** A few by name, the rest as a number. */
const some = (names: readonly string[], most = 3) => (names.length <= most ? listWords(names) : `${names.slice(0, most).join(", ")} and ${names.length - most} more`);

export function attention(f: Facts): Attention[] {
  const items: Attention[] = [];
  if (f.classes.length === 0) items.push({ id: "classes", title: "There are no classes yet", why: "Students, teachers and tests all hang on them. Adding every class takes about a minute.", to: "/classes/new", action: "Add classes" });
  else if (f.subjects.size === 0) items.push({ id: "subjects", title: "No subjects have been chosen", why: "Choose what the school teaches, then who teaches it.", to: "/settings?tab=subjects", action: "Choose subjects" });

  const invites = f.invites.flatMap((i) => (i.kind === "staff" && i.grant.kind === "staff" && !i.usedAt ? [{ name: i.grant.name, left: Date.parse(i.expiresAt) - f.now }] : []));
  const soon = invites.filter((i) => i.left > 0 && i.left < SOON_MS).map((i) => i.name);
  const over = invites.filter((i) => i.left <= 0).map((i) => i.name);
  if (soon.length + over.length > 0) {
    const said = [over.length > 0 ? `${some(over)} didn't use ${over.length === 1 ? "theirs" : "them"} in time.` : "", soon.length > 0 ? `${some(soon)}: less than two days left.` : ""];
    items.push({ id: "invites", title: over.length > 0 ? `${plural(over.length, "invitation")} ran out` : `${plural(soon.length, "invitation")} about to run out`, why: said.filter(Boolean).join(" "), to: "/staff", action: "See invitations" });
  }

  if (f.waiting) return [...items, ...calendarItems(f)];

  const gaps = f.classes.flatMap((c) => {
    const missing = f.teaching.filter((t) => t.classId === c.id && !t.staffId).map((t) => f.subjects.get(t.subjectKey) ?? "").filter(Boolean);
    return missing.length > 0 ? [{ ...c, missing }] : [];
  });
  if (gaps.length === 1) items.push({ id: "teachers", title: `${gaps[0]!.name} has no teacher for ${some(gaps[0]!.missing)}`, why: "Nobody can set it tests or see how it is doing in these.", to: `/classes/${gaps[0]!.id}`, action: "Choose teachers" });
  if (gaps.length > 1) {
    const count = gaps.reduce((n, g) => n + g.missing.length, 0);
    items.push({ id: "teachers", title: `${plural(gaps.length, "class", "classes")} have subjects nobody teaches`, why: `${count} in all: ${some(gaps.map((g) => `${g.name} (${g.missing.length})`))}.`, to: "/classes", action: "See classes" });
  }

  const without = f.classes.filter((c) => !c.classTeacherId);
  if (without.length > 0) items.push({ id: "class-teachers", title: without.length === 1 ? `${without[0]!.name} has no class teacher` : `${without.length} classes have no class teacher`, why: "A class teacher helps students who can't log in, and sees how the whole class is doing.", to: without.length === 1 ? `/classes/${without[0]!.id}` : "/classes", action: without.length === 1 ? "Choose one" : "See classes" });

  if (f.withoutLogIn > 0) items.push({ id: "log-ins", title: `${plural(f.withoutLogIn, "student")} can't log in yet`, why: "They are on a class list but have no Mindspark account.", to: "/students", action: "Give them log-ins" });

  return [...items, ...calendarItems(f)];
}

function calendarItems(f: Facts): Attention[] {
  if (!f.calendar) return [{ id: "calendar", title: "The term has no dates", why: "Set the first and last day.", to: "/settings?tab=calendar", action: "Set the dates" }];
  if (f.calendar && f.calendar.endsOn < f.today) return [{ id: "calendar", title: `${f.termName} has ended`, why: `It ended on ${dateWords(f.calendar.endsOn)}. Set the next term's dates.`, to: "/settings?tab=calendar", action: "Set the dates" }];
  return [];
}
