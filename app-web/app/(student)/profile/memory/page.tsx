import Link from "next/link";
import { CaretLeft, Eye, ListChecks, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { getSubtopic } from "@/lib/content/loader";
import { learnHref } from "@/lib/content/navigation";
import { hasLearningFacts } from "@/lib/domain/learning-memory/derive";
import { factCount, factGroups } from "@/lib/domain/learning-memory/facts";
import { readLearningMemory } from "@/lib/server/learning-memory/service";
import { currentSessionId, readProfileOrDefault } from "@/lib/server/profile/store";
import { FactGroups, type FactGroupView } from "@/features/learning-memory/components/fact-groups";
import { ForgetEverything } from "@/features/learning-memory/components/forget-everything";
import { GoalsCard } from "@/features/learning-memory/components/goals-card";
import { PreferencesCard } from "@/features/learning-memory/components/preferences-card";

export const metadata = { title: "What Mindspark remembers — Mindspark" };

function lessonLink(subtopicId: string): string | undefined {
  const found = getSubtopic(subtopicId);
  return found ? learnHref(found.subject, found.topic, found.subtopic) : undefined;
}

const PROMISES = [
  { icon: ListChecks, title: "Learning facts only", text: "Goals, preferences and patterns in your study. Nothing about your life, family or health." },
  { icon: Eye, title: "Worked out, not guessed", text: "Each fact comes from your own answers and choices, and says why. The AI never writes here." },
  { icon: ShieldCheck, title: "Yours to remove", text: "Remove anything and it stays removed. Or start afresh at the bottom of the page." },
];

/** Every fact Mindspark keeps about how this student learns, in plain words, each one removable. */
export default async function MemoryPage() {
  const profile = await readProfileOrDefault();
  const memory = await readLearningMemory(profile, await currentSessionId());
  const groups: FactGroupView[] = factGroups(memory).map((group) => ({
    ...group,
    facts: group.facts.map((fact) => {
      const lesson = fact.href ? lessonLink(fact.href.subtopicId) : undefined;
      // Points left out in Teach Me Back are put right by explaining again, not by rereading.
      return group.id === "explain" && lesson ? { ...fact, link: `${lesson}/teach-back`, linkLabel: "Explain it again" } : { ...fact, link: lesson };
    }),
  }));
  const count = factCount(memory);
  const learned = hasLearningFacts(memory);

  return (
    <section className="page mem-page">
      <Link href="/profile" className="mem-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Profile
      </Link>
      <header className="mem-hero">
        <div className="mem-hero__main">
          <span className="eyebrow">Learning memory</span>
          <h1>What Mindspark remembers</h1>
          <p>
            So the tutor can pick up where you left off, Mindspark keeps a short note of how your learning is going. This is all of it.
          </p>
        </div>
        <p className="mem-hero__count" aria-label={`${count} things remembered`}>
          <b>{count}</b>
          <span>{count === 1 ? "thing" : "things"} remembered</span>
        </p>
      </header>

      <ul className="mem-promises">
        {PROMISES.map(({ icon: Icon, title, text }) => (
          <li key={title}>
            <Icon size={22} weight="duotone" aria-hidden />
            <span>
              <strong>{title}</strong>
              {text}
            </span>
          </li>
        ))}
      </ul>

      <div className="mem-layout">
        <div className="mem-column">
          <GoalsCard goals={memory.goals} />
          <PreferencesCard initial={memory.preferences} />
        </div>
        <div className="mem-column">
          {learned ? (
            <FactGroups groups={groups} />
          ) : (
            <section className="mem-card mem-empty" aria-labelledby="mem-empty-title">
              <h2 id="mem-empty-title">Nothing noted from your work yet</h2>
              <p>
                As you answer questions, explain lessons back and talk to the tutor, Mindspark notes what is going well and what is tricky. It will appear here, with the reason
                for each note, before the tutor uses it.
              </p>
            </section>
          )}
        </div>
      </div>

      <ForgetEverything count={count} />
    </section>
  );
}
