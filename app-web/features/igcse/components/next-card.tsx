import type { Route } from "next";
import Link from "next/link";
import type { IgcseSubject } from "@/lib/content/igcse-schema";
import type { NextStep } from "@/lib/domain/igcse/next-step";
import { StartPaper } from "./start-paper";

/** The one thing to do next, with the reason. The only button in colour on the page. */
export function NextCard({ next, subject }: { next: NextStep; subject: IgcseSubject }) {
  const nameOf = (id: string) => subject.papers.find((p) => p.id === id)?.name ?? "your paper";
  const link = (href: string, label: string) => (
    <Link className="btn btn--primary btn--lg" href={href as Route}>
      {label}
    </Link>
  );
  const say = (() => {
    switch (next.kind) {
      case "resume":
        return { title: `${nameOf(next.paperId)} is running`, reason: "Its clock keeps going while you are away. Your answers so far are saved.", act: link(`/igcse/paper/${next.sessionId}`, "Go back to it") };
      case "finish-marking":
        return { title: `Finish marking ${nameOf(next.paperId)}`, reason: "Some of your working may have earned marks. Get your paper out and tick the lines you have.", act: link(`/igcse/paper/${next.sessionId}/review`, "Finish marking") };
      case "finish-question":
        return { title: "Finish marking your last question", reason: "Tick the lines of working you have on your page, and it is saved.", act: link("/igcse/practice", "Finish marking") };
      case "practise":
        return { title: next.title, reason: next.reason, act: link(`/igcse/practice?section=${next.sectionId}`, "Start") };
      case "paper":
        return { title: next.title, reason: next.reason, act: <StartPaper subjectId={subject.subjectId} paperId={next.paperId} kind="timed" label="Start the clock" variant="primary" /> };
      case "nothing":
        return { title: "The questions are on their way", reason: "We are still writing the questions for this subject. The lessons are ready to use now.", act: null };
    }
  })();
  return (
    <section className="ig-next" aria-labelledby="ig-next-title">
      <div>
        <h2 id="ig-next-title">{say.title}</h2>
        <p>{say.reason}</p>
      </div>
      {say.act && <div className="ig-next__act">{say.act}</div>}
    </section>
  );
}
