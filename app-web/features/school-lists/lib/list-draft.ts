import type { Role } from "@/lib/domain/school-lists/columns";
import type { Grid } from "@/lib/domain/school-lists/grid";
import type { NamedClass } from "@/lib/domain/school-lists/match-class";
import { checkRows, doubles, readList, stops, type ListRow, type Note, type OnList } from "@/lib/domain/school-lists/read-list";

/** A list being looked over: what was read, and everything the person has put right since. */
export interface Draft {
  grid: Grid;
  roles?: Role[];
  surnameFirst: boolean;
  /** For a list that names no class. */
  classForAll: string | null;
  edits: ReadonlyMap<number, Partial<Pick<ListRow, "name" | "classId" | "admissionNo">>>;
  /** Rows ticked or unticked by hand. */
  ticks: ReadonlyMap<number, boolean>;
}

export interface DraftRow extends ListRow {
  notes: Note[];
  /** Will be added. */
  on: boolean;
  /** Can't be, until something is put right. */
  stopped: boolean;
}

export const newDraft = (grid: Grid): Draft => ({ grid, surnameFirst: true, classForAll: null, edits: new Map(), ticks: new Map() });

export function rowsOf(draft: Draft, classes: readonly NamedClass[], already: readonly OnList[], className: (id: string) => string) {
  const { columns, rows: read } = readList(draft.grid, classes, { roles: draft.roles, surnameFirst: draft.surnameFirst });
  const saysClass = read.some((r) => r.classId || r.classSaid);
  const rows = read.map((r) => ({ ...r, classId: r.classId ?? (r.classSaid ? null : draft.classForAll), ...draft.edits.get(r.key) }));
  // A row left out by hand is nobody's twin.
  const live = rows.filter((r) => draft.ticks.get(r.key) !== false);
  const notes = checkRows(live, already, className);
  const done = rows.map((r): DraftRow => {
    const mine = notes.get(r.key) ?? [];
    const stopped = stops(mine);
    return { ...r, notes: mine, stopped, on: !stopped && (draft.ticks.get(r.key) ?? !doubles(mine)) };
  });
  return { columns, rows: done, saysClass };
}
