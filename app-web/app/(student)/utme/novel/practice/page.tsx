import Link from "next/link";
import { redirect } from "next/navigation";
import { getUtmeContent } from "@/lib/content/utme";
import { NovelQuiz } from "@/features/utme/components/novel-quiz";
import { utmeAccess } from "@/lib/server/utme/access";
import { publicQuestions } from "@/lib/server/utme/bank";

export const metadata = { title: "Set novel practice — Mindspark" };

export default async function NovelPracticePage({ searchParams }: { searchParams: Promise<{ chapter?: string }> }) {
  const access = await utmeAccess();
  if (!access.ok) redirect("/utme");
  const novel = getUtmeContent().novel;
  if (!novel) redirect("/utme");

  const { chapter: raw } = await searchParams;
  const chapter = raw ? novel.chapters.find((c) => c.number === Number(raw)) : undefined;
  if (raw && !chapter) redirect("/utme/novel");

  const ids = chapter ? chapter.questionIds : novel.chapters.flatMap((c) => c.questionIds);
  const { questions } = publicQuestions(ids);
  const following = chapter ? novel.chapters.find((c) => c.number === chapter.number + 1) : undefined;
  const title = chapter ? `Chapter ${chapter.number}: ${chapter.title}` : `${novel.title}: every chapter`;

  return (
    <section className="page utme practice novel-practice">
      <header className="utme-head">
        <div>
          <span className="eyebrow">{novel.title} · practice</span>
          <h1>{title}</h1>
        </div>
        <Link className="utme-chip" href="/utme/novel">
          ← Back to the novel
        </Link>
      </header>
      {questions.length === 0 ? (
        <p>No questions for this chapter yet.</p>
      ) : (
        <NovelQuiz
          key={title}
          title={title}
          questions={questions}
          next={following ? { href: `/utme/novel/practice?chapter=${following.number}`, label: `Chapter ${following.number}: ${following.title}` } : null}
        />
      )}
    </section>
  );
}
