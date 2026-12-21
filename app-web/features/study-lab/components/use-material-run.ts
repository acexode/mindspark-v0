"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import type { PublicMaterialQuestion } from "@/lib/domain/materials/questions";
import type { MaterialEvent, MaterialTask } from "@/lib/server/ai/materials";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";

export interface RunState {
  status: "idle" | "running" | "done" | "error";
  explanation: string;
  /** The study guide of a topic material, written part by part. */
  guide: string;
  questions: PublicMaterialQuestion[];
  notes: string[];
  infos: string[];
  error?: string;
  /** Today's allowance left the online model out (said once, instead of an error). */
  limited?: LimitKind;
  /** Which part of the material is being worked on. */
  part?: { index: number; total: number };
  /** Set when the material is longer than one run reads. */
  readInfo?: { truncated: boolean; usedChars: number; totalChars: number };
}

interface Initial {
  explanation: string;
  guide: string;
  questions: PublicMaterialQuestion[];
}

/** Starts a run and folds its newline-delimited events into state. Saved work arrives as `initial`; a run replaces it. */
export function useMaterialRun(materialId: string, initial: Initial) {
  const router = useRouter();
  const [state, setState] = useState<RunState>({ status: "idle", explanation: initial.explanation, guide: initial.guide, questions: initial.questions, notes: [], infos: [] });
  const abort = useRef<AbortController | null>(null);

  const apply = useCallback((event: MaterialEvent) => {
    setState((s) => {
      switch (event.type) {
        case "start":
          return { ...s, readInfo: { truncated: event.truncated, usedChars: event.usedChars, totalChars: event.totalChars } };
        case "part":
          return { ...s, part: { index: event.index, total: event.total }, explanation: event.total > 1 ? `${s.explanation}${event.index > 1 ? "\n\n" : ""}Part ${event.index} of ${event.total}\n` : s.explanation };
        case "guide_part":
          // Progress only: it must not touch the explanation, which is a separate card.
          return { ...s, part: { index: event.index, total: event.total } };
        case "text":
          return { ...s, explanation: s.explanation + event.text };
        case "guide":
          return { ...s, guide: s.guide + event.text };
        case "questions":
          return { ...s, questions: [...s.questions, ...event.items] };
        case "info":
          return { ...s, infos: s.infos.includes(event.text) ? s.infos : [...s.infos, event.text] };
        case "note":
          return { ...s, notes: s.notes.includes(event.text) ? s.notes : [...s.notes, event.text] };
        case "error":
          // After a limit, the run only tried the laptop model; its failure is not news. The limit notice says enough.
          return s.limited ? { ...s, status: "done", notes: [] } : { ...s, status: "error", error: event.message };
        case "limit":
          return { ...s, limited: event.kind };
        case "done":
          return { ...s, status: s.status === "error" ? "error" : "done", part: undefined, notes: s.limited ? [] : s.notes };
      }
    });
  }, []);

  const run = useCallback(
    async (task: MaterialTask) => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      setState((s) => ({
        status: "running",
        // A run replaces what it makes; the other output is left alone.
        explanation: task === "questions" || task === "topic" ? s.explanation : "",
        guide: task === "topic" ? "" : s.guide,
        questions: task === "explain" ? s.questions : [],
        notes: [],
        infos: [],
      }));

      try {
        const response = await fetch(`/api/v1/materials/${materialId}/generate`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ task }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? "That did not work. Try again.");
        }
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) if (line.trim()) apply(JSON.parse(line) as MaterialEvent);
        }
        setState((s) => (s.status === "running" ? { ...s, status: "done", part: undefined } : s));
        router.refresh();
      } catch (error) {
        if (controller.signal.aborted) {
          setState((s) => ({ ...s, status: "idle", part: undefined }));
          return;
        }
        setState((s) => ({ ...s, status: "error", error: error instanceof Error ? error.message : "That did not work. Try again." }));
      }
    },
    [materialId, apply, router],
  );

  const stop = useCallback(() => abort.current?.abort(), []);
  return { state, run, stop };
}
