import { markText, readMark } from "@/lib/domain/school-results/entry";
import type { Mark, Marks, ResultPart } from "@/lib/domain/school-results/types";
import { sameMark } from "@/lib/domain/school-results/work-out";
import type { SaveMarks, SentCell } from "@/lib/server/school-results/marks";
import { Outbox, type Answer } from "./outbox";

/**
 * One subject's marks while somebody types them: what the school has, what is typed on top of it, and what is still on its
 * way (outbox.ts). A cell's words stay exactly as typed until the school has that mark, so nothing on the screen is lost
 * or changed under anyone's hands. No React in here: use-marks-desk.ts shows it.
 */
export type CellId = string;
export const cellId = (studentId: string, partKey: string): CellId => `${studentId}|${partKey}`;
const split = (id: CellId) => id.split("|") as [studentId: string, partKey: string];

export interface Clash {
  id: CellId;
  mine: Mark;
  theirs: Mark;
}
export interface DeskState {
  /** What the school has. */
  saved: Record<string, Marks>;
  /** Student -> part -> words typed and not yet the school's. */
  typed: Record<string, Record<string, string>>;
  clashes: Clash[];
  /** Students who left the class list while the page was open. Their marks were not saved. */
  gone: string[];
}
/** Unsent marks as this computer keeps them, in case the page is closed before they go. */
export type Kept = Record<CellId, { was: Mark; now: Mark }>;

interface Options {
  parts: readonly ResultPart[];
  students: readonly string[];
  saved: Record<string, Marks>;
  kept: Kept;
  send: (cells: SentCell[]) => Promise<SaveMarks>;
  keep: (kept: Kept) => void;
  /** Nothing can be typed or sent: only look at what was kept. */
  closed?: boolean;
  quietMs?: number;
}

export class MarksDesk {
  readonly outbox: Outbox<Mark>;
  private state: DeskState;
  private readonly listeners = new Set<() => void>();
  /** Values sent without hearing back: if the school has one of these, it was ours that arrived. */
  private readonly tried = new Map<CellId, Mark[]>();

  constructor(private readonly options: Options) {
    this.state = { saved: options.saved, typed: {}, clashes: [], gone: [] };
    this.outbox = new Outbox<Mark>({ send: this.send, keep: () => this.keep(), quietMs: options.quietMs });
    if (!options.closed) this.restore(options.kept);
  }

  readonly get = (): DeskState => this.state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private set(patch: Partial<DeskState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  savedMark = (id: CellId): Mark => {
    const [student, part] = split(id);
    return this.state.saved[student]?.[part] ?? null;
  };
  textOf = (id: CellId): string => {
    const [student, part] = split(id);
    return this.state.typed[student]?.[part] ?? markText(this.savedMark(id));
  };
  private partOf = (id: CellId) => this.options.parts.find((p) => p.key === split(id)[1])!;

  type(id: CellId, text: string): void {
    const read = readMark(text, this.partOf(id).max);
    this.words(id, text);
    this.settleClash(id);
    if (!read.ok || (sameMark(read.mark, this.savedMark(id)) && !this.tried.has(id))) this.outbox.drop(id);
    else this.outbox.put(id, read.mark);
  }
  typeAll(cells: ReadonlyArray<{ studentId: string; partKey: string; text: string }>): void {
    for (const c of cells) this.type(cellId(c.studentId, c.partKey), c.text);
  }
  /** Leaving a cell: "abs" becomes "Abs" and "07" becomes "7". Words that can't be read stay, to be put right. */
  leave(id: CellId): void {
    const text = this.textOf(id);
    const read = readMark(text, this.partOf(id).max);
    if (read.ok && markText(read.mark) !== text) this.words(id, markText(read.mark));
    if (read.ok && !this.outbox.has(id) && sameMark(read.mark, this.savedMark(id))) this.words(id, null);
  }

  /** The other person's mark stays, or mine goes in over it. */
  settle(clash: Clash, use: "mine" | "theirs"): void {
    this.settleClash(clash.id);
    if (use === "theirs") this.words(clash.id, null);
    else this.type(clash.id, markText(clash.mine));
  }
  private settleClash(id: CellId): void {
    if (!this.state.clashes.some((c) => c.id === id)) return;
    this.set({ clashes: this.state.clashes.filter((c) => c.id !== id) });
    this.keep();
  }

  /** What others typed since: asked for when somebody comes back to the page. */
  async refresh(): Promise<void> {
    if (this.options.closed || this.outbox.state().status !== "idle") return;
    const answer = await this.options.send([]).catch(() => null);
    if (answer?.ok) this.take(answer.marks);
  }

  unread = (): CellId[] =>
    Object.entries(this.state.typed).flatMap(([student, parts]) => Object.entries(parts).flatMap(([part, text]) => (readMark(text, this.partOf(cellId(student, part)).max).ok ? [] : [cellId(student, part)])));

  private send = async (batch: ReadonlyMap<CellId, Mark>): Promise<Answer> => {
    const cells = [...batch].map(([id, now]): SentCell => ({ studentId: split(id)[0], partKey: split(id)[1], was: this.savedMark(id), now }));
    for (const [id, now] of batch) this.tried.set(id, [...(this.tried.get(id) ?? []), now]);
    const answer = await this.options.send(cells);
    if (!answer.ok) return { ok: false, stop: answer.closed, message: answer.message };
    const again = new Set<CellId>();
    const clashes: Clash[] = [];
    this.take(answer.marks);
    if (answer.gone.length > 0) this.set({ gone: [...new Set([...this.state.gone, ...answer.gone])] });
    for (const { studentId, partKey, theirs } of answer.clashes) {
      const id = cellId(studentId, partKey);
      // "Theirs" is one of ours whose answer was lost on the way back, so the newer one simply goes again.
      if (this.tried.get(id)?.some((m) => sameMark(m, theirs))) again.add(id);
      else clashes.push({ id, mine: batch.get(id) ?? null, theirs });
    }
    for (const id of batch.keys()) this.tried.delete(id);
    for (const [id] of batch) {
      const words = readMark(this.textOf(id), this.partOf(id).max);
      if (words.ok && sameMark(words.mark, this.savedMark(id))) this.words(id, null);
    }
    // Typed over since it was sent? Then the newer mark is on its way and settles it.
    const open = clashes.filter((c) => !this.outbox.has(c.id) || sameMark(this.outbox.entries().find(([id]) => id === c.id)?.[1], c.mine));
    if (open.length > 0) {
      this.set({ clashes: [...this.state.clashes.filter((c) => !open.some((o) => o.id === c.id)), ...open] });
      this.keep();
    }
    return { ok: true, again };
  };

  private take(saved: Record<string, Marks>): void {
    if (JSON.stringify(saved) !== JSON.stringify(this.state.saved)) this.set({ saved });
  }

  private words(id: CellId, text: string | null): void {
    const [student, part] = split(id);
    const { [part]: before, ...rest } = this.state.typed[student] ?? {};
    if (text === null ? before === undefined : before === text) return;
    this.set({ typed: { ...this.state.typed, [student]: text === null ? rest : { ...rest, [part]: text } } });
  }

  private keep(): void {
    const kept: Kept = Object.fromEntries(this.outbox.entries().map(([id, now]) => [id, { was: this.savedMark(id), now }]));
    for (const c of this.state.clashes) kept[c.id] ??= { was: null, now: c.mine };
    this.options.keep(kept);
  }

  private restore(kept: Kept): void {
    const clashes: Clash[] = [];
    for (const [id, { was, now }] of Object.entries(kept)) {
      const [student, part] = split(id);
      if (!this.options.students.includes(student) || !this.options.parts.some((p) => p.key === part)) continue;
      const theirs = this.savedMark(id);
      if (sameMark(theirs, now)) continue;
      this.words(id, markText(now));
      if (sameMark(theirs, was)) this.outbox.put(id, now);
      else clashes.push({ id, mine: now, theirs });
    }
    if (clashes.length > 0) this.set({ clashes });
  }
}
