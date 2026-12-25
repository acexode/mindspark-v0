"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRef, useState } from "react";
import { LockSimple } from "@phosphor-icons/react";
import { sizeText } from "@/lib/domain/offline/sizes";
import { contentsLine } from "@/lib/domain/offline/wording";
import { bySubject, type SavedSubject } from "../by-subject";
import { removeTopics, useOffline, type SavedTopic } from "../device";
import { useDeviceWord } from "../use-device-word";
import { WaitingNote } from "./waiting-note";
import { WhatWorks } from "./what-works";

/** Everything kept on this device, a subject at a time, and the way to clear it. */
export function SavedPage() {
  const { supported, saved, busy } = useOffline();
  const device = useDeviceWord();
  const title = useRef<HTMLHeadingElement>(null);
  const [said, setSaid] = useState("");
  const subjects = bySubject(saved);
  const size = saved.reduce((sum, topic) => sum + topic.bytes, 0);

  function remove(topics: SavedTopic[], name: string) {
    void removeTopics(topics.map((topic) => topic.id)).then(() => {
      setSaid(`${name} removed from this ${device}.`);
      title.current?.focus();
    });
  }

  return (
    <section className="page ofl-saved" aria-busy={supported === null}>
      <header className="page-header">
        <div>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/library">Library</Link>
            <span aria-hidden>/</span>
            <span>Saved</span>
          </nav>
          <h1 ref={title} tabIndex={-1}>
            Saved on this {device}
          </h1>
          <p>
            {supported === null
              ? "\u00a0"
              : supported === false
                ? "This browser can't keep topics for you."
                : saved.length > 0
                  ? `${saved.length} ${saved.length === 1 ? "topic" : "topics"}, ${sizeText(size)}. They open even when there is no connection.`
                  : "Nothing yet. Save the topics you are studying, and they open even when there is no connection."}
          </p>
        </div>
      </header>

      <p className="sr-only" role="status">
        {said}
      </p>

      {supported === false && <CannotSave />}
      {supported && (
        <>
          <WaitingNote />
          {busy.length > 0 && (
            <p className="ofl-saved__busy" role="status">
              <span className="ofl-spin" aria-hidden /> Saving {busy.length} more{"\u2026"}
            </p>
          )}
          {subjects.length === 0 ? (
            <div className="ofl-steps">
              <h2>How to save a topic</h2>
              <ol>
                <li>Open a subject in the library.</li>
                <li>Choose Save to this {device}, and tick the topics you want.</li>
                <li>Study them anywhere. What you do is added to your progress when you are back online.</li>
              </ol>
              <Link className="btn btn--primary" href="/library">
                Open the library
              </Link>
            </div>
          ) : (
            subjects.map((group) => <SubjectGroup key={group.subject.id} group={group} onRemove={remove} />)
          )}
          <WhatWorks />
          {saved.length > 1 && <RemoveAll count={saved.length} device={device} onRemove={() => remove(saved, "Everything")} />}
        </>
      )}
    </section>
  );
}

function SubjectGroup({ group, onRemove }: { group: SavedSubject; onRemove: (topics: SavedTopic[], name: string) => void }) {
  const { subject, topics, bytes } = group;
  return (
    <section className="ofl-group" style={{ ["--accent" as string]: subject.accentColor }} aria-labelledby={`saved-${subject.id}`}>
      <header>
        <h2 id={`saved-${subject.id}`}>{subject.name}</h2>
        <span>{sizeText(bytes)}</span>
        <Link href={`/library/${subject.slug}` as Route}>Save more</Link>
      </header>
      <ul>
        {topics.map((topic) => (
          <li key={topic.id} className="ofl-row">
            <Link className="ofl-row__main" href={`/library/${subject.slug}/${topic.topic.slug}` as Route}>
              <strong>{topic.topic.name}</strong>
              <small>
                {topic.lockedBy && (
                  <span className="ofl-row__lock">
                    <LockSimple size={13} weight="bold" aria-hidden /> Opens after {topic.lockedBy.name}
                  </span>
                )}
                {!topic.lockedBy && contentsLine(topic)}
              </small>
            </Link>
            <span className="ofl-row__size">{sizeText(topic.bytes)}</span>
            <button type="button" className="ofl-text-button" onClick={() => onRemove([topic], topic.topic.name)}>
              Remove<span className="sr-only"> {topic.topic.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RemoveAll({ count, device, onRemove }: { count: number; device: string; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure)
    return (
      <button type="button" className="ofl-text-button ofl-saved__all" onClick={() => setSure(true)}>
        Remove everything from this {device}
      </button>
    );
  return (
    <div className="ofl-sure" role="group" aria-label="Remove everything">
      <p>Remove all {count} topics from this {device}? Your progress is not touched, and you can save them again.</p>
      <div>
        <button type="button" className="btn btn--secondary btn--sm" autoFocus onClick={() => setSure(false)}>
          Keep them
        </button>
        <button type="button" className="btn btn--danger btn--sm" onClick={onRemove}>
          Remove all
        </button>
      </div>
    </div>
  );
}

function CannotSave() {
  return (
    <div className="ofl-steps">
      <h2>What you can do</h2>
      <ul>
        <li>If this is a private window, open Mindspark in an ordinary one.</li>
        <li>Otherwise use a recent version of Chrome, Edge, Firefox or Safari.</li>
      </ul>
    </div>
  );
}
