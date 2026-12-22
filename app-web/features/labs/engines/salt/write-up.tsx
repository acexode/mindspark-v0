"use client";

import { useState } from "react";
import { NotePencil } from "@phosphor-icons/react";
import type { TestRecord } from "@/lib/domain/labs/types";
import type { StepId } from "@/lib/domain/simulations/salt-analysis/reactions";
import { INFERENCES, OBSERVATIONS, type Phrase } from "@/lib/domain/simulations/salt-analysis/words";

interface Props {
  step: StepId;
  saved: TestRecord | null;
  onWrite: (record: TestRecord) => void;
}

/** What the student saw and what it tells them, chosen from the phrases a marking scheme uses, then written in the notebook. */
export function WriteUp({ step, saved, onWrite }: Props) {
  const [observation, setObservation] = useState<string | null>(saved?.observation ?? null);
  const [inference, setInference] = useState<string | null>(saved?.inference ?? null);
  const written = saved !== null && saved.observation === observation && saved.inference === inference;
  return (
    <div className="salt-write">
      <Choices legend="Observation" ask="What did you see?" name={`obs-${step}`} list={OBSERVATIONS[step]} value={observation} onPick={setObservation} />
      <Choices legend="Inference" ask="What does it tell you?" name={`inf-${step}`} list={INFERENCES[step]} value={inference} onPick={setInference} />
      <button type="button" className="btn btn--primary" disabled={!observation || !inference || written} onClick={() => onWrite({ step, observation, inference })}>
        <NotePencil size={18} weight="fill" aria-hidden /> {written ? "In your notebook" : saved ? "Change it in my notebook" : "Write it in my notebook"}
      </button>
    </div>
  );
}

interface ChoicesProps {
  legend: string;
  ask: string;
  name: string;
  list: readonly Phrase[];
  value: string | null;
  onPick: (id: string) => void;
}

function Choices({ legend, ask, name, list, value, onPick }: ChoicesProps) {
  return (
    <fieldset className="salt-choices">
      <legend>
        <strong>{legend}</strong> <span>{ask}</span>
      </legend>
      {list.map((o) => (
        <label key={o.id} className="salt-choice" data-chosen={value === o.id || undefined}>
          <input type="radio" name={name} checked={value === o.id} onChange={() => onPick(o.id)} />
          <span>{o.text}</span>
        </label>
      ))}
    </fieldset>
  );
}
