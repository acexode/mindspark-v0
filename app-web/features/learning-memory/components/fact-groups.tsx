"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState, useTransition } from "react";
import { ArrowRight, X } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { removeMemoryFact } from "@/features/learning-memory/server/actions";
import type { FactGroup, FactView } from "@/lib/domain/learning-memory/facts";
import { textToSpeech } from "@/lib/domain/read-aloud/text";
import { shortDate } from "./format";

export type FactGroupView = Omit<FactGroup, "facts"> & { facts: Array<FactView & { link?: string; linkLabel?: string }> };

/** Every fact worked out from the student's own work, in groups, each with a Remove that hides it for good. */
export function FactGroups({ groups }: { groups: FactGroupView[] }) {
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();

  function remove(fact: FactView) {
    setRemoved((prev) => new Set(prev).add(fact.key));
    setStatus("");
    startTransition(async () => {
      const result = await removeMemoryFact({ key: fact.key });
      if (result.ok) {
        setStatus("Removed. Mindspark will not bring it back.");
        return;
      }
      setRemoved((prev) => {
        const next = new Set(prev);
        next.delete(fact.key);
        return next;
      });
      setStatus(result.error || "That could not be removed. Try again.");
    });
  }

  const visible = groups.map((g) => ({ ...g, facts: g.facts.filter((f) => !removed.has(f.key)) })).filter((g) => g.facts.length > 0);

  return (
    <>
      {visible.map((group) => (
        <section key={group.id} className="mem-card" data-group={group.id} aria-labelledby={`mem-${group.id}`}>
          <header className="mem-card__head">
            <h2 id={`mem-${group.id}`}>{group.title}</h2>
            <p>{group.how}</p>
          </header>
          <ul className="mem-facts">
            {group.facts.map((fact) => (
              <li key={fact.key} className="mem-fact">
                <div className="mem-fact__body">
                  <p className="mem-fact__text">
                    <MathText text={fact.text} />
                  </p>
                  {fact.items && (
                    <ul className="mem-fact__items">
                      {fact.items.map((item) => (
                        <li key={item}>
                          <MathText text={item} />
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mem-fact__basis">
                    <MathText text={fact.basis} />
                    {fact.on && <span className="mem-fact__on"> · {shortDate(fact.on)}</span>}
                  </p>
                </div>
                <div className="mem-fact__actions">
                  {fact.link && (
                    <Link className="mem-link" href={fact.link as Route}>
                      {fact.linkLabel ?? "Open lesson"} <ArrowRight size={14} weight="bold" aria-hidden />
                    </Link>
                  )}
                  <button type="button" className="mem-remove" onClick={() => remove(fact)} disabled={pending} aria-label={`Remove: ${textToSpeech(fact.text)}`}>
                    <X size={14} weight="bold" aria-hidden /> Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mem-status" role="status">
        {status}
      </p>
    </>
  );
}
