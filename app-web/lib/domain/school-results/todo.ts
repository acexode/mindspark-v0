import { plural } from "@/lib/domain/classes/labels";
import type { Attention } from "@/lib/domain/schools/attention";
import { listWords } from "@/lib/domain/schools/staff-rules";
import type { Stage } from "./progress";

/** What a school's home says about results, in the list of things that need doing. */
interface Facts {
  /** The school has students, so results will be wanted. */
  students: number;
  schemes: number;
  /** Class levels with no way of marking, by name. */
  uncovered: string[];
  /** This term's name and last day, and today, as ISO dates. Null before the term has dates. */
  term: { name: string; endsOn: string } | null;
  today: string;
  classes: Array<{ name: string; stage: Stage; /** Subjects not handed in yet. */ out: number; sheetId: string }>;
}

/** Marks are chased only when the term is nearly over. Before that a class with none is where it should be. */
const CHASE_DAYS = 14;
const daysTo = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const some = (names: string[]) => (names.length <= 3 ? listWords(names) : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`);

export function resultsTodo(f: Facts): Attention[] {
  if (f.students === 0 || !f.term) return [];
  const setUp = "/settings?tab=results";
  if (f.schemes === 0) return [{ id: "scheme", title: "Say how the school marks", why: "Teachers can enter results once you've set the tests, the exam and the grades. The usual ones are filled in for you.", to: setUp, action: "Set it" }];
  const items: Attention[] = [];
  if (f.uncovered.length > 0) items.push({ id: "scheme", title: `No way of marking is set for ${some(f.uncovered)}`, why: "Their teachers can't enter results until it is.", to: setUp, action: "Set it" });
  const at = (stage: Stage) => f.classes.filter((c) => c.stage === stage);
  const line = (id: string, list: Facts["classes"], title: string, why: string, action: string) => {
    if (list.length > 0) items.push({ id, title, why, to: list.length === 1 ? `/results/${list[0]!.sheetId}` : "/results", action });
  };
  const ready = at("ready");
  line("results-ready", ready, ready.length === 1 ? `${ready[0]!.name}'s results are ready to approve` : `${plural(ready.length, "class", "classes")} have results ready to approve`, `Every subject is handed in${ready.length > 1 ? `: ${some(ready.map((c) => c.name))}` : ""}.`, "Look at them");
  const approved = at("approved");
  line("results-approved", approved, approved.length === 1 ? `${approved[0]!.name}'s results are approved but not published` : `${plural(approved.length, "class", "classes")} are approved but not published`, "Students and parents can't see them until you publish.", "Publish");
  const late = daysTo(f.today, f.term.endsOn) <= CHASE_DAYS ? f.classes.filter((c) => (c.stage === "empty" || c.stage === "marks") && c.out > 0) : [];
  const out = late.reduce((n, c) => n + c.out, 0);
  line("results-late", late, `${plural(out, "subject")} still to be handed in for ${f.term.name}`, `${some(late.map((c) => `${c.name} (${c.out})`))}.`, "See which");
  return items;
}
