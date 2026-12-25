import { getContentIndex } from "../../lib/content/loader";
import { getPrivacyNotice } from "../../lib/content/legal";
import { DEFAULT_STUDENT_PROFILE } from "../../lib/domain/student/types";
import { createAccountFor } from "../../lib/server/auth";
import { subjectChoices, testSubject } from "../../lib/server/classes/bank";
import { joinClass } from "../../lib/server/classes/membership";
import { classRepo } from "../../lib/server/classes/store";
import { createClass, createTest, setTest } from "../../lib/server/classes/teacher";
import { writeProfileById } from "../../lib/server/profile/store";
import { decideSchool, insertSchool } from "../../lib/server/schools/repo";

export const PASSWORD = "harmattan mornings";
const LEVEL = "SS2";

const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error(`Refused: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
};

export interface Plan {
  names: string[];
  lesson: string;
  practice: string;
  /** Ten questions of the lesson's. */
  questions: string[];
  test: string;
}

/** A class with a test waiting, in an empty folder made for this. */
export async function makePeople(count: number): Promise<Plan> {
  const consent = { at: new Date().toISOString(), noticeVersion: getPrivacyNotice().version };
  const school = await insertSchool({ name: "Load Test College", country: "NG", region: "Kano", town: "Kano", phone: "08031234567" });
  await decideSchool(school.id, "approved", "load");
  const teacher = crypto.randomUUID();
  await classRepo().putTeacher({ id: teacher, name: "Mr Bello", school: "Load Test College", country: "NG", consent, createdAt: consent.at });

  const index = getContentIndex();
  const choosing = (subtopicId: string) => (index.questionsBySubtopicId.get(subtopicId) ?? []).filter((q) => "correctOptionId" in q && !q.passageId);
  const [found] = subjectChoices("secondary", LEVEL).flatMap(({ id }) => {
    const { subject, subject: { topics } } = testSubject(id, LEVEL)!;
    return topics.flatMap((topic) => topic.subtopics.map((subtopic) => ({ subject, topic, subtopic }))).filter(({ subtopic }) => index.lessonBySubtopicId.has(subtopic.id) && choosing(subtopic.id).length >= 10);
  });
  if (!found) throw new Error(`No ${LEVEL} lesson has ten questions.`);
  const { subject, topic, subtopic } = found;
  const questions = choosing(subtopic.id).slice(0, 10).map((q) => q.id);
  const slug = (id: string) => id.split(".").at(-1)!;

  const { id: classId } = ok(await createClass(teacher, { name: `${LEVEL} Gold`, level: "secondary", classLevel: LEVEL, subjectIds: [subject.id] }));
  const { code } = (await classRepo().getClass(classId))!;
  const names = Array.from({ length: count }, (_, i) => `student${i + 1}`);
  for (const name of names) {
    const id = crypto.randomUUID();
    await writeProfileById(id, { ...DEFAULT_STUDENT_PROFILE, onboarded: true, educationLevel: "secondary", classLevel: LEVEL, preferredName: name, selectedSubjectIds: [subject.id], consent: { ...consent, guardianAware: true, via: "signup" } });
    await createAccountFor({ kind: "username", identifier: name, name, password: PASSWORD, profileId: id, temporary: false });
    ok(await joinClass(id, code, name, true));
  }
  const { id: test } = ok(await createTest(teacher, classId, { title: "Load test", subjectId: subject.id, subtopicIds: subject.topics.flatMap((t) => t.subtopics.map((s) => s.id)).slice(0, 6), count: 10 }));
  ok(await setTest(teacher, test, { minutes: 20, opensAt: null, closesAt: Date.now() + 3_600_000 }));
  const at = `${slug(subject.id)}/${slug(topic.id)}`;
  return { names, lesson: `/learn/${at}/${slug(subtopic.id)}`, practice: `/practice/${at}`, questions, test };
}
