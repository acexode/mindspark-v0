"use client";

import type { RefObject } from "react";
import { LockSimpleOpen } from "@phosphor-icons/react";
import { addressOf } from "@/lib/domain/offline/address";
import type { OfflinePack } from "@/lib/domain/offline/types";
import { useOffline } from "../device";
import { useDeviceWord } from "../use-device-word";
import { OfflineLink } from "./navigation";

interface Props {
  heading: RefObject<HTMLHeadingElement | null>;
  pack: OfflinePack;
  title: string;
  correct: number;
  marked: number;
  accuracy: number;
  /** The whole topic, not one lesson of it. */
  whole: boolean;
  /** Whether it reached the mark that opens the next topic; null when nothing depends on it. */
  passed: boolean | null;
  onAgain: () => void;
}

/** What is certain here: the score. What it adds to mastery and XP is worked out when it is sent, and said to be. */
export function PracticeSummary({ heading, pack, title, correct, marked, accuracy, whole, passed, onAgain }: Props) {
  const { saved } = useOffline();
  const device = useDeviceWord();
  const at = { subject: pack.subject.slug, topic: pack.topic.slug };
  const opens = saved.find((topic) => topic.lockedBy?.topicId === pack.id);

  return (
    <section className="practice-summary">
      <span className="eyebrow">Session complete</span>
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      <dl className="summary-stats">
        <div>
          <dt>Score</dt>
          <dd>
            {correct}/{marked}
          </dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>{accuracy}%</dd>
        </div>
      </dl>

      {whole && passed !== null && (
        <p className={`ofl-result ${passed ? "is-passed" : ""}`}>
          {passed && opens && <LockSimpleOpen size={20} weight="duotone" aria-hidden />}
          <span>
            {!passed
              ? `Score ${pack.passMark}% or more in the whole topic to clear it.`
              : opens
                ? `${opens.topic.name} is open now.`
                : `That is enough to clear ${pack.topic.name}. The next topic opens when you are back online.`}
          </span>
        </p>
      )}
      <p className="ofl-kept">Your answers are kept on this {device}. They are added to your progress when you are back online.</p>

      <div className="summary-actions">
        {passed && opens ? (
          <OfflineLink className="primary-action" href={addressOf({ kind: "topic", subject: opens.subject.slug, topic: opens.topic.slug })}>
            Start {opens.topic.name}
          </OfflineLink>
        ) : (
          <button type="button" className="primary-action" onClick={onAgain}>
            Practise again
          </button>
        )}
        <OfflineLink className="secondary-action" href={addressOf({ kind: "topic", ...at })}>
          Back to {pack.topic.name}
        </OfflineLink>
      </div>
    </section>
  );
}
