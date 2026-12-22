"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { Warning } from "@phosphor-icons/react";
import { createTest, type FormState } from "@/features/classes/server/teacher-actions";
import { MAX_QUESTIONS, MIN_QUESTIONS, suggestedMinutes } from "@/lib/domain/classes/build";
import { plural } from "@/lib/domain/classes/labels";
import { LIMITS } from "@/lib/domain/classes/words";
import { TopicPicker, type PickTopic } from "./topic-picker";

export interface PickSubject {
  id: string;
  name: string;
  topics: PickTopic[];
}

const INITIAL: FormState = {};
const COUNTS = [5, 10, 15, 20, 30];

export function NewTestForm({ classId, subjects }: { classId: string; subjects: PickSubject[] }) {
  const [state, action, pending] = useActionState(createTest.bind(null, classId), INITIAL);
  const [subjectId, setSubjectId] = useState(subjects[0]!.id);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [count, setCount] = useState("10");
  const [title, setTitle] = useState<string | null>(null);

  const subject = subjects.find((s) => s.id === subjectId) ?? subjects[0]!;
  const picked = useMemo(() => subject.topics.flatMap((t) => t.subtopics.filter((s) => chosen.has(s.id)).map((s) => ({ ...s, topic: t.name }))), [subject, chosen]);
  const available = picked.reduce((n, s) => n + s.count, 0);
  const wanted = Number(count);
  // Named after what was picked until the teacher types a name of their own.
  const topicNames = [...new Set(picked.map((s) => s.topic))];
  const suggested = (picked.length === 1 ? picked[0]!.name : topicNames.length <= 2 ? topicNames.join(" and ") : `${subject.name} test`).slice(0, LIMITS.testTitle);
  const short = picked.length > 0 && wanted > available;

  return (
    <form action={action} className="tch-form tch-form--wide">
      <div className="tch-form__cols">
        <div className="tch-form__main">
          {subjects.length > 1 ? (
            <fieldset className="tch-form__set">
              <legend className="field__label">Subject</legend>
              <div className="tch-picks">
                {subjects.map((s) => (
                  <label key={s.id} className="tch-pick">
                    <input
                      type="radio"
                      name="subject-choice"
                      checked={s.id === subjectId}
                      onChange={() => {
                        setSubjectId(s.id);
                        setChosen(new Set());
                      }}
                    />
                    <span>{s.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          <input type="hidden" name="subject" value={subject.id} />
          {picked.map((s) => (
            <input key={s.id} type="hidden" name="subtopic" value={s.id} />
          ))}
          <TopicPicker key={subject.id} legend={subjects.length > 1 ? "What to test" : `What to test in ${subject.name}`} topics={subject.topics} chosen={chosen} onChange={setChosen} />
        </div>

        <aside className="tch-side" aria-label="Test details">
          <fieldset className="tch-form__set">
            <legend className="field__label">Questions</legend>
            <div className="tch-picks">
              {COUNTS.map((n) => (
                <label key={n} className="tch-pick">
                  <input type="radio" name="count-choice" checked={wanted === n} onChange={() => setCount(String(n))} />
                  <span className="num">{n}</span>
                </label>
              ))}
              <span className="tch-side__or" aria-hidden>
                or
              </span>
              <input className="input tch-side__count" type="number" name="count" min={MIN_QUESTIONS} max={MAX_QUESTIONS} value={count} onChange={(e) => setCount(e.target.value)} aria-label="Number of questions" />
            </div>
            <p className="field__hint" role="status" data-short={short || undefined}>
              {picked.length === 0
                ? "Choose what to test first."
                : short
                  ? `Only ${plural(available, "question")} on what you chose. Ask for fewer, or add a topic.`
                  : `${plural(available, "question")} to choose from. About ${suggestedMinutes(wanted || MIN_QUESTIONS)} minutes; you set the time next.`}
            </p>
          </fieldset>
          <div className="field">
            <label className="field__label" htmlFor="test-title">
              Title
            </label>
            <input id="test-title" name="title" className="input" value={title ?? suggested} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.testTitle} autoComplete="off" />
            <p className="field__hint">Students see this.</p>
          </div>
          {state.error && (
            <p className="banner banner--error" role="alert">
              <Warning size={18} aria-hidden /> {state.error}
            </p>
          )}
          <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending || picked.length === 0 || short}>
            {pending ? "Choosing questions…" : "Choose the questions"}
          </button>
          <p className="field__hint">You see every question with its answer next. Nothing goes to students until you set it.</p>
          <Link href={`/teach/classes/${classId}`} className="btn btn--ghost btn--block">
            Cancel
          </Link>
        </aside>
      </div>
    </form>
  );
}
