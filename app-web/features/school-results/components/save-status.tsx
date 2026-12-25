"use client";

import { CheckCircle, CircleNotch, WarningCircle, WifiSlash } from "@phosphor-icons/react";
import { plural } from "@/lib/domain/classes/labels";
import type { OutboxState } from "../lib/outbox";

interface Props {
  outbox: OutboxState;
  /** What is being saved: "mark". */
  thing: string;
  /** Things typed that can't be saved as they are. */
  wrong?: number;
  /** In place of "Everything is saved" when that isn't so. */
  saved?: string;
  onRetry: () => void;
}

/** Says "saved" only when there is nothing the school hasn't got. */
export function SaveStatus({ outbox, thing, wrong = 0, saved = "Everything is saved", onRetry }: Props) {
  const n = plural(outbox.pending, thing);
  const are = outbox.pending === 1 ? "is" : "are";
  const [kind, words] = ((): [string, string] => {
    if (outbox.pending > 0 && outbox.status === "stopped") return ["bad", `${n} not saved`];
    if (outbox.pending > 0 && outbox.status === "refused") return ["bad", `${n} not saved. ${outbox.message ?? ""}`];
    if (outbox.pending > 0 && outbox.status === "lost") return ["lost", `No connection. ${n} ${are} kept on this computer and will be sent when it's back.`];
    if (wrong > 0) return ["bad", `${plural(wrong, thing)} to put right before ${wrong === 1 ? "it" : "they"} can be saved`];
    if (outbox.pending > 0) return ["busy", "Saving…"];
    return ["ok", saved];
  })();
  const Icon = { ok: CheckCircle, busy: CircleNotch, lost: WifiSlash, bad: WarningCircle }[kind] ?? CheckCircle;
  return (
    <p className="res-status" data-kind={kind}>
      <Icon size={18} weight={kind === "ok" ? "fill" : "bold"} aria-hidden />
      <span role="status">{words}</span>
      {(kind === "lost" || (kind === "bad" && outbox.pending > 0)) && (
        <button type="button" className="res-link" onClick={onRetry}>
          Try now
        </button>
      )}
    </p>
  );
}
