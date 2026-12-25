"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckCircle, X } from "@phosphor-icons/react";
import { dataCost, firstDataCost, sizeText } from "@/lib/domain/offline/sizes";
import { contentsLine, problemLine, type DeviceWord } from "@/lib/domain/offline/wording";
import { saveTopics, useOffline } from "../device";
import { useListing, type ListedTopic } from "../listing";
import { isSettingUp } from "../setting-up";

interface Props {
  open: boolean;
  onClose: () => void;
  subjectSlug: string;
  name: string;
  noun: "topic" | "module";
  device: DeviceWord;
}

/** Choose what to keep: everything is ticked to begin with, and the cost in data is always in view beside the button. */
export function SaveDialog({ open, onClose, subjectSlug, name, noun, device }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const { saved, busy, problem } = useOffline();
  const listing = useListing(subjectSlug, open);
  const topics = listing === "unknown" ? null : listing;
  /** Topics the student has unticked. Kept this way round so a list that arrives late is all ticked. */
  const [without, setWithout] = useState<ReadonlySet<string>>(new Set());
  const [started, setStarted] = useState(0);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setWithout(new Set());
      setStarted(0);
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const have = new Set(saved.map((topic) => topic.id));
  const coming = new Set(busy.map((topic) => topic.id));
  const left = (topics ?? []).filter((topic) => !have.has(topic.id) && !coming.has(topic.id));
  const chosen = left.filter((topic) => !without.has(topic.id));
  const cost = chosen.reduce((sum, topic) => sum + topic.bytes, 0);
  const saving = (topics ?? []).filter((topic) => coming.has(topic.id)).length;
  const settingUp = isSettingUp({ saved, busy });
  const plural = (n: number) => `${n} ${n === 1 ? noun : `${noun}s`}`;

  function toggle(id: string) {
    const next = new Set(without);
    if (!next.delete(id)) next.add(id);
    setWithout(next);
  }

  function save() {
    setStarted(chosen.length);
    void saveTopics(subjectSlug, chosen.map((topic) => topic.id));
  }

  return (
    <dialog ref={ref} className="data-dialog data-dialog--wide ofl-dialog" aria-labelledby="ofl-dialog-title" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <header className="ofl-dialog__head">
        <div>
          <h2 id="ofl-dialog-title" className="heading-3">
            Save {name} to this {device}
          </h2>
          <p>Lessons, practice and revision cards open without a connection. What you do is added to your progress when you are back online.</p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon btn--sm" onClick={onClose} aria-label="Close">
          <X size={20} aria-hidden />
        </button>
      </header>

      <div className="ofl-dialog__list">
        {topics === null ? (
          <p className="ofl-dialog__wait">{!open ? "" : listing === "unknown" ? "The list of topics could not be opened. Check your connection, then close this and try again." : "Finding out what can be saved\u2026"}</p>
        ) : topics.length === 0 ? (
          <p className="ofl-dialog__wait">Nothing in {name} can be saved yet.</p>
        ) : (
          <>
            {left.length > 1 && (
              <label className="ofl-choice ofl-choice--all">
                <AllBox all={chosen.length === left.length} some={chosen.length > 0} onChange={() => setWithout(chosen.length === left.length ? new Set(left.map((t) => t.id)) : new Set())} />
                <span className="ofl-choice__name">{have.size > 0 && left.length < topics.length ? "Everything else" : `Every ${noun}`}</span>
                <span className="ofl-choice__size">{sizeText(left.reduce((sum, topic) => sum + topic.bytes, 0))}</span>
              </label>
            )}
            <ul>
              {topics.map((topic) => (
                <li key={topic.id}>
                  <Choice topic={topic} state={have.has(topic.id) ? "saved" : coming.has(topic.id) ? "saving" : "open"} checked={!without.has(topic.id)} onToggle={() => toggle(topic.id)} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <footer className="ofl-dialog__foot">
        <p role="status">
          {saving > 0 ? (
            <>
              <strong>{settingUp ? `Getting this ${device} ready` : `Saving ${plural(saving)}`}</strong>
              <span>{settingUp ? "This part happens only once. You can close this." : "You can close this. It carries on."}</span>
            </>
          ) : problem === "full" || problem === "network" ? (
            <span className="is-problem">{problemLine(problem, device)}</span>
          ) : topics && left.length === 0 && topics.length > 0 ? (
            <>
              <strong>{started > 0 ? `${plural(started)} saved` : "All of it is saved"}</strong>
              <Link href="/saved">See everything on this {device}</Link>
            </>
          ) : topics && topics.length > 0 ? (
            <>
              <strong>{chosen.length === 0 ? "Nothing chosen" : plural(chosen.length)}</strong>
              <span>{chosen.length === 0 ? `Tick a ${noun} to save it.` : saved.length === 0 ? firstDataCost(cost) : dataCost(cost)}</span>
            </>
          ) : null}
        </p>
        {listing === "unknown" ? (
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Close
          </button>
        ) : topics !== null && left.length === 0 && saving === 0 ? (
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Done
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={save} disabled={chosen.length === 0 || saving > 0}>
            {saving > 0 ? "Saving\u2026" : "Save"}
          </button>
        )}
      </footer>
    </dialog>
  );
}

function Choice({ topic, state, checked, onToggle }: { topic: ListedTopic; state: "saved" | "saving" | "open"; checked: boolean; onToggle: () => void }) {
  const text = (
    <span className="ofl-choice__name">
      {topic.name}
      <small>{contentsLine(topic)}</small>
    </span>
  );
  if (state !== "open")
    return (
      <div className="ofl-choice" data-state={state}>
        {state === "saved" ? <CheckCircle size={20} weight="fill" className="ofl-ok" aria-hidden /> : <span className="ofl-spin" aria-hidden />}
        {text}
        <span className="ofl-choice__size">{state === "saved" ? "Saved" : "Saving"}</span>
      </div>
    );
  return (
    <label className="ofl-choice">
      <input type="checkbox" checked={checked} onChange={onToggle} />
      {text}
      <span className="ofl-choice__size">{sizeText(topic.bytes)}</span>
    </label>
  );
}

/** Ticked for all, a dash for some. */
function AllBox({ all, some, onChange }: { all: boolean; some: boolean; onChange: () => void }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = some && !all;
  }, [some, all]);
  return <input ref={box} type="checkbox" checked={all} onChange={onChange} />;
}
