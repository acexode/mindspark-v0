"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CloudCheck, Cpu, MagnifyingGlass, Sparkle } from "@phosphor-icons/react";
import {
  DEPTHS,
  DEPTH_LABEL,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  MAX_TOPIC_CHARS,
  MIN_TOPIC_CHARS,
  QUESTION_COUNTS,
  type Depth,
  type Difficulty,
} from "@/lib/domain/materials/topic";
import { OnlineModelDialog } from "./online-model-dialog";

interface Props {
  /** True when an online model is set up, so the guide is written by it first. */
  online: boolean;
  audience?: string;
  suggestions: string[];
}

/** Choose a topic and a few settings; the guide and its questions are written on the next page while the student watches. */
export function TopicForm({ online, audience, suggestions }: Props) {
  const router = useRouter();
  const id = useId();
  const [topic, setTopic] = useState("");
  const [depth, setDepth] = useState<Depth>("standard");
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<Difficulty>("mixed");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  async function create() {
    setAsking(false);
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/materials/topic", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic, depth, difficulty, questionCount }),
      });
      const data = (await response.json().catch(() => null)) as { id?: string; error?: string } | null;
      if (!response.ok || !data?.id) throw new Error(data?.error ?? "That did not work. Try again.");
      router.push(`/study-lab/${data.id}?run=topic`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work. Try again.");
      setBusy(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (topic.trim().length < MIN_TOPIC_CHARS) return setError("Type the topic you want to study.");
    setError(null);
    // With no online model, say what that costs before the student waits for a weaker guide.
    if (online) void create();
    else setAsking(true);
  }

  return (
    <form className="topic-form" onSubmit={submit} noValidate>
      <div className="field">
        <label className="field__label" htmlFor={`${id}-topic`}>
          What do you want to learn?
        </label>
        <div className="topic-form__search">
          <MagnifyingGlass size={22} aria-hidden />
          <input
            id={`${id}-topic`}
            className="input topic-form__input"
            value={topic}
            maxLength={MAX_TOPIC_CHARS}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. How the kidney filters blood"
            autoComplete="off"
          />
        </div>
        {suggestions.length > 0 && (
          <div className="chip-row topic-form__suggestions" aria-label="Topic ideas from your courses">
            {suggestions.map((s) => (
              <button key={s} type="button" className="chip" onClick={() => setTopic(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      <fieldset className="wizard-fieldset">
        <legend className="field__label">How deep should it go?</legend>
        <div className="topic-form__depths" role="radiogroup" aria-label="Depth">
          {DEPTHS.map((value) => (
            <button key={value} type="button" role="radio" aria-checked={depth === value} className={depth === value ? "option-card is-on" : "option-card"} onClick={() => setDepth(value)}>
              <span>
                <strong>{DEPTH_LABEL[value].title}</strong>
                <small>{DEPTH_LABEL[value].hint}</small>
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="topic-form__row">
        <div className="field">
          <span className="field__label" id={`${id}-count`}>
            Practice questions
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby={`${id}-count`}>
            {QUESTION_COUNTS.map((n) => (
              <button key={n} type="button" role="radio" className="segmented__btn" aria-checked={questionCount === n} onClick={() => setQuestionCount(n)}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field__label" id={`${id}-difficulty`}>
            Difficulty
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby={`${id}-difficulty`}>
            {DIFFICULTIES.map((d) => (
              <button key={d} type="button" role="radio" className="segmented__btn" aria-checked={difficulty === d} onClick={() => setDifficulty(d)}>
                {DIFFICULTY_LABEL[d]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className={online ? "model-note model-note--online" : "model-note"}>
        {online ? <CloudCheck size={18} aria-hidden /> : <Cpu size={18} aria-hidden />}
        <span>
          {online
            ? "The online model writes this first for the best result. With no internet, the model on this laptop takes over."
            : "Only the model on this laptop is available, so the guide may be simpler. The online model gives better results."}
          {audience ? ` Written for ${audience}.` : ""}
        </span>
      </p>

      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn--primary btn--lg topic-form__go" disabled={busy}>
        <Sparkle size={20} weight="fill" aria-hidden /> {busy ? "Creating…" : "Create my study guide"}
      </button>
      <p className="text-xs text-muted">AI-written guides are not checked against a textbook. Confirm anything important with your course notes.</p>

      <OnlineModelDialog open={asking} onContinue={() => void create()} onClose={() => setAsking(false)} />
    </form>
  );
}
