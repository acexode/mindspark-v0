import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ClassBoard, ClassTabs, readTab } from "@/features/classes/components/teacher/class-board";
import { OverviewTab } from "@/features/classes/components/teacher/overview-tab";
import { SettingsTab } from "@/features/classes/components/teacher/settings-tab";
import { StudentsTab } from "@/features/classes/components/teacher/students-tab";
import { EmptyClass, TestsTab } from "@/features/classes/components/teacher/tests-tab";
import { TopicsTab } from "@/features/school-lists/components/topics-tab";
import { subjectView } from "@/lib/server/school-lists/learning";
import { dayWords } from "@/lib/domain/classes/schedule";
import { schoolOf } from "@/lib/server/classes/access";
import { subjectNames } from "@/lib/server/classes/home";
import { requireTeacher } from "@/lib/server/classes/require-teacher";
import { classOverview, topicName } from "@/lib/server/classes/results";
import { classRepo } from "@/lib/server/classes/store";
import { inviteLink } from "@/lib/server/invites/address";
import { classFor } from "@/lib/server/classes/teacher";

export const metadata = { title: "Class — Mindspark" };

interface Props {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ tab?: string }>;
}

export default async function ClassPage({ params, searchParams }: Props) {
  const teacher = await requireTeacher();
  const { classId } = await params;
  const room = await classFor(teacher.id, classId);
  if (!room) notFound();
  // What an old-style class agreed to is test results only, so it has no Topics.
  const topics = room.schoolId ? await subjectView(room) : null;
  const asked = readTab((await searchParams).tab, room);
  const tab = asked === "topics" && !topics ? "tests" : asked;
  const now = Date.now();
  const [members, tests] = await Promise.all([classRepo().membersOf([room.id]), classRepo().testsOf([room.id])]);
  const overview = tab === "tests" || tab === "overview" ? await classOverview(room, now) : null;
  const byName = [...members].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

  return (
    <section className="page tch">
      <ClassBoard room={room} subjects={subjectNames(room.subjectIds)} students={members.length} link={room.schoolId ? undefined : inviteLink(await headers(), { kind: "class", code: room.code })} />
      <ClassTabs room={room} tab={tab} topics={Boolean(topics)} />
      {tab === "tests" && <TestsTab room={room} tests={tests} students={members.length} averages={Object.fromEntries(overview!.tests.map((t) => [t.id, t.average]))} now={now} />}
      {tab === "students" && (members.length === 0 ? <EmptyClass room={room} /> : <StudentsTab classId={room.id} bySchool={Boolean(room.schoolId)} members={byName.map((m) => ({ id: m.id, name: m.name, joined: dayWords(m.joinedAt) }))} />)}
      {tab === "overview" && (
        <OverviewTab classId={room.id} className={room.name} school={await schoolOf(room, teacher)} overview={overview!} topicNames={Object.fromEntries(overview!.weakTopics.map((t) => [t.subtopicId, topicName(t.subtopicId)]))} today={dayWords(new Date(now).toISOString())} />
      )}
      {tab === "topics" && topics && <TopicsTab view={topics} />}
      {tab === "settings" && <SettingsTab key={room.name} classId={room.id} name={room.name} code={room.code} joining={room.joining} students={members.length} tests={tests.length} />}
    </section>
  );
}
