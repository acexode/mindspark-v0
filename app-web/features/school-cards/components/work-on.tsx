import Link from "next/link";
import type { Route } from "next";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import type { BehindMark } from "@/lib/domain/school-cards/topics";
import { figure, type Reader } from "@/lib/domain/school-cards/words";
import { SendTopics } from "./send-topics";

/**
 * The topics behind the low marks. A student opens the lessons from here. A parent can't open them (they are the student's
 * own pages), so they get the names, and one button that sends the links to their child.
 */
export function WorkOn({ behind, reader, site }: { behind: BehindMark[]; reader: Reader; site: string | null }) {
  const student = reader.kind === "student";
  const message = [
    "These are good lessons to start with on Mindspark:",
    ...behind.flatMap((b) => ["", b.subject, ...b.topics.map((t) => (site ? `${t.name}: ${site}${t.href}` : t.name))]),
  ].join("\n");
  return (
    <section className="rc-section rc-work" aria-labelledby="rc-work">
      <h2 id="rc-work">{student ? "Start with these lessons" : "Topics to help with"}</h2>
      <p>
        {student ? "You" : reader.name} got a low mark in {behind.length === 1 ? "this subject" : "these subjects"}, and {student ? "your" : "their"} answers on Mindspark show these topics are still hard. The school doesn&apos;t see this part.
      </p>
      <ul className="rc-behind">
        {behind.map((b) => (
          <li key={b.subjectKey}>
            <h3>
              {b.subject} <span>{figure(b.total)}</span>
            </h3>
            <ul>
              {b.topics.map((t) => (
                <li key={t.id}>
                  {student ? (
                    <Link href={t.href as Route}>
                      {t.name} <CaretRight size={14} weight="bold" aria-hidden />
                    </Link>
                  ) : (
                    t.name
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {!student && <SendTopics name={reader.name} message={message} />}
    </section>
  );
}
