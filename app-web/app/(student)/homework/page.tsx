import { redirect } from "next/navigation";
import { HomeworkComposer } from "@/features/homework/components/homework-composer";
import { PromisePanel } from "@/features/homework/components/promise-panel";
import { SessionList } from "@/features/homework/components/session-list";
import { homeworkAccess, homeworkMayLeaveThisLaptop, photoReadiness } from "@/lib/server/homework/access";
import { listHomework } from "@/lib/server/homework/store";

export const metadata = { title: "Homework help — Mindspark" };

export default async function HomeworkPage() {
  const access = await homeworkAccess();
  if (!access.ok) redirect("/onboarding");

  const [sessions, photo, online] = await Promise.all([listHomework(access.profileId), photoReadiness(), homeworkMayLeaveThisLaptop()]);
  const university = access.profile.educationLevel === "undergraduate";

  return (
    <section className="page hw-page">
      <header className="hw-head">
        <p className="hw-head__eyebrow">Homework help</p>
        <h1>{university ? "Stuck on an assignment? Work it out with Mindspark." : "Stuck on your homework? Let's work it out together."}</h1>
        <p className="hw-head__lead">
          Bring the questions: type them, upload the sheet, or take a photo. Mindspark shows you which lesson each one belongs to, then helps you get there
          yourself, one step at a time.
        </p>
      </header>

      <div className="hw-start">
        <HomeworkComposer photo={photo} online={online} />
        <PromisePanel />
      </div>

      <SessionList
        sessions={sessions.map((s) => ({
          id: s.id,
          title: s.title,
          createdAt: s.createdAt,
          source: s.source,
          stage: s.stage,
          count: s.items.length,
          helped: s.items.filter((i) => i.turns.length > 0 || i.attempt).length,
        }))}
      />
    </section>
  );
}
