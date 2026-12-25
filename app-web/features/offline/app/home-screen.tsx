"use client";

import { nameFromSlug } from "@/lib/domain/offline/address";
import { WaitingNote } from "../components/waiting-note";
import { WhatWorks } from "../components/what-works";
import { bySubject } from "../by-subject";
import { useOffline } from "../device";
import { useDeviceWord } from "../use-device-word";
import { OfflineLink, useScreen } from "./navigation";
import { TopicRows } from "./topic-rows";

interface Props {
  /** The page that was asked for, when it needs a connection: "The tutor". */
  needs?: string | null;
  /** A topic or lesson that was asked for and is not on this device. */
  notSaved?: { name: string; subject: string } | null;
}

/** Where a student lands with no connection: what they have, and what they asked for if it isn't here. */
export function HomeScreen({ needs, notSaved }: Props) {
  const { saved, online } = useOffline();
  const device = useDeviceWord();
  const groups = bySubject(saved);
  const nothing = groups.length === 0;
  const title = notSaved ? `${notSaved.name} isn't on this ${device}` : needs ? `${needs} needs a connection` : nothing ? (online ? `Nothing is saved on this ${device}` : "You have no connection") : `Saved on this ${device}`;
  const heading = useScreen<HTMLHeadingElement>(title);
  // What is closest to what they wanted comes first.
  const ordered = notSaved ? [...groups].sort((a, b) => Number(b.subject.slug === notSaved.subject) - Number(a.subject.slug === notSaved.subject)) : groups;

  return (
    <section className="page ofl-page">
      <header className="ofl-head">
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        <p>{opening({ nothing, asked: Boolean(notSaved || needs), device, online })}</p>
      </header>
      <WaitingNote />
      {nothing ? (
        <div className="ofl-steps">
          <h2>For next time</h2>
          <ol>
            <li>When you are back online, open a topic.</li>
            <li>Choose Save to this {device}. Most topics cost less data than one photo.</li>
            <li>It opens here whenever the connection goes.</li>
          </ol>
        </div>
      ) : (
        ordered.map((group) => <TopicRows key={group.subject.id} group={group} />)
      )}
      <WhatWorks />
    </section>
  );
}

function opening({ nothing, asked, device, online }: { nothing: boolean; asked: boolean; device: string; online: boolean }): string {
  if (online) return nothing ? "Save the topics you are studying, and they open here whenever the connection goes." : "These open here with a connection or without one.";
  if (nothing) return `Nothing is saved on this ${device} yet, so there is little to open here. Mindspark carries on as soon as you are connected.`;
  if (asked) return "It opens again when you are connected. Until then, this is what you have here.";
  return "No connection, and that is fine. These open without one, and what you do is added to your progress when you are back online.";
}

/** One subject's saved topics. */
export function SubjectScreen({ subject }: { subject: string }) {
  const { saved } = useOffline();
  const group = bySubject(saved).find((entry) => entry.subject.slug === subject);
  return group ? <Subject group={group} /> : <HomeScreen notSaved={{ name: nameFromSlug(subject), subject }} />;
}

function Subject({ group }: { group: ReturnType<typeof bySubject>[number] }) {
  const heading = useScreen<HTMLHeadingElement>(group.subject.name);
  const device = useDeviceWord();
  return (
    <section className="page ofl-page">
      <header className="ofl-head">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <OfflineLink href="/offline">Saved</OfflineLink>
          <span aria-hidden>/</span>
          <span>{group.subject.name}</span>
        </nav>
        <h1 ref={heading} tabIndex={-1}>
          {group.subject.name}
        </h1>
        <p>
          {group.topics.length} {group.topics.length === 1 ? "topic is" : "topics are"} saved on this {device}. The rest open when you are connected.
        </p>
      </header>
      <TopicRows group={group} heading={false} />
    </section>
  );
}
