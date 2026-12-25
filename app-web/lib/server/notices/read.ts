import "server-only";
import { getCountry } from "@/lib/content/countries";
import { isAdultRole } from "@/lib/domain/auth/validation";
import { parentSight } from "@/lib/domain/family/sight";
import { noticesFor, split, type Reader } from "@/lib/domain/notices/audience";
import type { Notice } from "@/lib/domain/notices/types";
import { momentIn } from "@/lib/domain/school-lists/when";
import type { School } from "@/lib/domain/schools/types";
import { childrenOf } from "@/lib/server/adults/guardians";
import type { AccountSummary } from "@/lib/server/auth/types";
import { readProfileById } from "@/lib/server/profile/store";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { forSchool, placesOf, workplacesOf } from "@/lib/server/schools/repo";

/**
 * The notices one person may read. Everything starts from where they are now: a student's own places on a class list, a
 * parent's linked children, somewhere an adult works. No school's id is taken from a browser and believed.
 *
 * A student who hasn't agreed to share their learning still gets notices: what the school tells them isn't learning data.
 */
export interface NoticeCard {
  id: string;
  schoolId: string;
  school: string;
  title: string;
  /** Plain text. Show it as text, with its line breaks. */
  body: string;
  by: string;
  at: string;
  when: string;
  isNew: boolean;
}
export interface NoticeCards {
  now: NoticeCard[];
  earlier: NoticeCard[];
}
type Seat = { school: School; readers: Reader[] };
export type Part = "student" | "parent" | "staff";

async function seatsOf(profileId: string, part: Part): Promise<Seat[]> {
  const seats = new Map<string, Seat>();
  const sit = (school: School, reader: Reader) => {
    if (school.status !== "approved") return;
    const seat = seats.get(school.id) ?? { school, readers: [] };
    seat.readers.push(reader);
    seats.set(school.id, seat);
  };
  if (part === "student") for (const { school, student } of await placesOf(profileId)) sit(school, { as: "student", classId: student.classId });
  if (part === "staff") for (const { school } of await workplacesOf(profileId)) sit(school, { as: "staff" });
  if (part === "parent") {
    for (const link of await childrenOf(profileId)) {
      const child = await readProfileById(link.childId);
      if (!child || !parentSight(child.educationLevel, link.shares).school) continue;
      for (const { school, student } of await placesOf(link.childId)) sit(school, { as: "parent", classIds: [student.classId] });
    }
  }
  return [...seats.values()];
}

const toCard = (school: School, n: Notice, isNew: boolean): NoticeCard => ({
  id: n.id,
  schoolId: school.id,
  school: school.name,
  title: n.title,
  body: n.body,
  by: n.byName,
  at: n.createdAt,
  when: momentIn(n.createdAt, getCountry(school.country).timeZone),
  isNew,
});

export async function noticesOf(profileId: string, part: Part, now = Date.now()): Promise<NoticeCards> {
  if (!schoolsAvailable()) return { now: [], earlier: [] };
  const cards = await Promise.all(
    (await seatsOf(profileId, part)).map(async ({ school, readers }) => {
      const repo = forSchool(school.id);
      const [notices, read] = await Promise.all([repo.notices(), repo.readBy(profileId)]);
      return noticesFor(notices, readers).map((n) => toCard(school, n, !read.has(n.id)));
    }),
  );
  return split(cards.flat().sort((a, b) => b.at.localeCompare(a.at)), now);
}

/** They opened it, so it stops being new. Only a notice that is theirs to read is marked; anything else is "not found". */
export async function openNotice(account: Pick<AccountSummary, "profileId" | "role">, schoolId: string, noticeId: string): Promise<boolean> {
  if (!schoolsAvailable()) return false;
  const parts: Part[] = isAdultRole(account.role) ? ["parent", "staff"] : ["student"];
  const readers = (await Promise.all(parts.map((p) => seatsOf(account.profileId, p)))).flat().flatMap((s) => (s.school.id === schoolId ? s.readers : []));
  if (readers.length === 0) return false;
  const repo = forSchool(schoolId);
  if (!noticesFor(await repo.notices(), readers).some((n) => n.id === noticeId)) return false;
  await repo.markRead(noticeId, account.profileId);
  return true;
}
