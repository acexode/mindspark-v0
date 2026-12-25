import "server-only";
import { getCountry } from "@/lib/content/countries";
import { scopeSubjectForStudent } from "@/lib/content/courses";
import { getSubject } from "@/lib/content/loader";
import { learnHref } from "@/lib/content/navigation";
import { parentSight } from "@/lib/domain/family/sight";
import { getRecord } from "@/lib/domain/mastery/mastery";
import type { PublishedTerms } from "@/lib/domain/academic-planning/summary";
import { allCards, cardTerms } from "@/lib/domain/school-cards/kept";
import { behindMarks, type BehindMark, type TopicLesson } from "@/lib/domain/school-cards/topics";
import type { CardFace, MyCard } from "@/lib/domain/school-cards/types";
import type { ReportCard } from "@/lib/domain/school-results/types";
import type { Guardian } from "@/lib/domain/schools/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import type { Child } from "@/lib/server/adults/child";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { forSchool } from "@/lib/server/schools/repo";
import { publishedFor } from "./keep";

/**
 * A student's report cards, as they and their parents read them. Only published cards are ever loaded here, so one that
 * isn't published can't be reached by any address: the pages look for the id among these and nowhere else.
 */
export async function cardsOf(profileId: string, profile: Pick<StudentProfile, "termResults">): Promise<MyCard[]> {
  return allCards(await publishedFor(profileId), profile.termResults?.fromSchool ?? []);
}

/** The same for a parent, or null when this parent isn't shown what the school publishes. A card from a file isn't vouched for, so it is left out. */
export async function cardsForParent(child: Pick<Child, "id" | "profile">, link: Pick<Guardian, "shares">): Promise<MyCard[] | null> {
  if (!parentSight(child.profile.educationLevel, link.shares).school) return null;
  return (await cardsOf(child.id, child.profile)).filter((c) => !c.broughtIn);
}

/** For the progress report's line and the averages on the Results page. A card from a file says nothing in the school's name. */
export function publishedTerms(cards: readonly MyCard[]): PublishedTerms {
  const sure = cards.filter((c) => !c.broughtIn);
  return { terms: cardTerms(sure), schools: Object.fromEntries(sure.map((c) => [c.sheetId, c.card.school.name])) };
}

/** The logo and time zone of the school that made the card. A card from a file names a school we haven't checked, so it gets neither. */
export async function faceOf({ schoolId, broughtIn }: Pick<MyCard, "schoolId" | "broughtIn">): Promise<CardFace> {
  const school = broughtIn || !schoolsAvailable() ? null : await forSchool(schoolId).school();
  const { timeZone, terms } = getCountry(school?.country);
  return { logo: school?.logo ?? null, timeZone, termNames: terms };
}

/** Lessons the student's class can open in one subject, with how well they know each today. */
function lessonsIn(profile: StudentProfile, subjectId: string): TopicLesson[] {
  const found = getSubject(subjectId);
  if (!found) return [];
  const subject = scopeSubjectForStudent(found, profile.classLevel, profile.educationLevel);
  return subject.topics.flatMap((topic) =>
    topic.subtopics.flatMap((lesson) => {
      const { score, evidenceCount } = getRecord(profile.mastery, lesson.id);
      return evidenceCount > 0 ? [{ id: lesson.id, name: lesson.name, score, answers: evidenceCount, href: learnHref(subject, topic, lesson) }] : [];
    }),
  );
}

/** For the student and their parent only, and only beside the newest card: what is weak today says little about marks from long ago. */
export const topicsBehind = (card: ReportCard, profile: StudentProfile): BehindMark[] => behindMarks(card, (id) => lessonsIn(profile, id));
