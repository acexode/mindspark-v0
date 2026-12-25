import "server-only";
import { getCountry } from "@/lib/content/countries";
import { audienceWords, openedWords } from "@/lib/domain/notices/audience";
import type { NoticeAudience } from "@/lib/domain/notices/types";
import { tidyBody, tidyTitle, wordErrors, type NoticeErrors } from "@/lib/domain/notices/words";
import { momentIn } from "@/lib/domain/school-lists/when";
import type { SchoolPass } from "@/lib/server/schools/access";
import { record } from "@/lib/server/schools/log";
import { allOrNothing, lockSchool, Refused, type Outcome } from "@/lib/server/schools/outcome";
import { namedClasses } from "@/lib/server/schools/view";
import { reachCounter, type Reach } from "./reach";

/** Writing, sending and taking back. The caller has checked for an administrator of an approved school. */
export interface NoticeDraft {
  title: string;
  body: string;
  who: NoticeAudience["who"];
  /** Everyone at the school, or only `classIds`. */
  whole: boolean;
  classIds: string[];
}
export type Checked = { ok: true; title: string; body: string; audience: NoticeAudience; to: string; reach: Reach } | { ok: false; errors: NoticeErrors };

const TWICE_MS = 10 * 60_000;

/** Puts the words in order, finds the classes at this school, and works out who it would reach. */
export async function checkNotice({ school, repo }: Pick<SchoolPass, "school" | "repo">, draft: NoticeDraft): Promise<Checked> {
  const [title, body] = [tidyTitle(draft.title), tidyBody(draft.body)];
  const errors = wordErrors({ title, body });
  const classes = await namedClasses(school, repo);
  const wanted = draft.who === "staff" || draft.whole ? [] : classes.filter((c) => draft.classIds.includes(c.id)).map((c) => c.id);
  if (draft.who !== "staff" && !draft.whole) {
    if (draft.classIds.length === 0) errors.classes = "Choose at least one class.";
    else if (wanted.length !== new Set(draft.classIds).size) errors.classes = "One of those classes is no longer there. Open this page again.";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const audience: NoticeAudience = { who: draft.who, classIds: wanted };
  return { ok: true, title, body, audience, to: audienceWords(audience, new Map(classes.map((c) => [c.id, c.name]))), reach: (await reachCounter(repo))(audience) };
}

export async function sendNotice(pass: SchoolPass, draft: NoticeDraft): Promise<Outcome<{ id: string }>> {
  const { school, repo, staff, adult } = pass;
  const checked = await checkNotice(pass, draft);
  if (!checked.ok) return { ok: false, message: Object.values(checked.errors)[0]! };
  const { title, body, audience, to } = checked;
  return allOrNothing(async () => {
    await lockSchool(school.id);
    // The button pressed again after a lost connection: it went the first time.
    const same = (await repo.notices({ limit: 5 })).find((n) => n.title === title && n.body === body && JSON.stringify(n.audience) === JSON.stringify(audience) && Date.now() - Date.parse(n.createdAt) < TWICE_MS);
    if (same) return { id: same.id };
    const { id } = await repo.addNotice({ title, body, audience, byName: staff.name });
    await record({ action: "notice-sent", said: `Sent the notice “${title}”. To: ${to}.`, actor: { id: adult.id, name: staff.name }, schoolId: school.id });
    return { id };
  });
}

export async function takeBack({ school, repo, staff, adult }: SchoolPass, noticeId: string): Promise<Outcome> {
  return allOrNothing(async () => {
    const notice = (await repo.notices({ withdrawn: true, limit: 1000 })).find((n) => n.id === noticeId);
    if (!notice) throw new Refused("That notice can't be found.");
    if (await repo.withdrawNotice(noticeId)) await record({ action: "notice-withdrawn", said: `Took back the notice “${notice.title}”.`, actor: { id: adult.id, name: staff.name }, schoolId: school.id });
    return {};
  });
}

export interface SentNotice {
  id: string;
  title: string;
  body: string;
  to: string;
  by: string;
  when: string;
  opened: string;
  takenBack: string | null;
}

/** For administrators: everything sent, newest first, with those taken back. */
export async function sentNotices({ school, repo }: Pick<SchoolPass, "school" | "repo">): Promise<SentNotice[]> {
  const notices = await repo.notices({ withdrawn: true });
  if (notices.length === 0) return [];
  const [classes, reads, reach] = await Promise.all([namedClasses(school, repo), repo.noticeReads(), reachCounter(repo)]);
  const names = new Map(classes.map((c) => [c.id, c.name]));
  const { timeZone } = getCountry(school.country);
  return notices.map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    to: audienceWords(n.audience, names),
    by: n.byName,
    when: momentIn(n.createdAt, timeZone),
    opened: openedWords(reads.get(n.id) ?? 0, reach(n.audience).canOpen),
    takenBack: n.withdrawnAt ? momentIn(n.withdrawnAt, timeZone) : null,
  }));
}
