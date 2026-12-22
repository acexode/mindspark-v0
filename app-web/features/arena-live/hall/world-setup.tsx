"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Desktop, UsersThree } from "@phosphor-icons/react";
import { SoundButton } from "@/features/arena-sound/sound-button";
import { useWorldSound } from "@/features/arena-sound/use-world-sound";
import type { WorldId } from "@/lib/domain/arena-live/types";
import { WORLDS } from "../worlds/meta";
import type { Chosen } from "./chosen";
import { Poster } from "./poster";

export interface LiveSubject {
  id: string;
  name: string;
  mine: boolean;
  topics: Array<{ id: string; name: string; questions: number }>;
}

/** One world: its story, how it is played, what the questions will be about, and the two ways in. */
export function WorldSetup({ world, subjects, record, about }: { world: WorldId; subjects: LiveSubject[]; record?: string; about?: Chosen }) {
  const meta = WORLDS[world];
  useWorldSound(world);
  const router = useRouter();
  const mine = subjects.filter((s) => s.mine);
  const [showAll, setShowAll] = useState(mine.length === 0 || (about !== undefined && !mine.some((s) => s.id === about.subjectId)));
  const [subjectId, setSubject] = useState(about?.subjectId ?? (mine[0] ?? subjects[0])?.id ?? "");
  const [topicId, setTopic] = useState(about?.topicId ?? "");
  const [busy, setBusy] = useState<"room" | "solo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const subject = subjects.find((s) => s.id === subjectId);

  async function open(solo: boolean) {
    setBusy(solo ? "solo" : "room");
    setError(null);
    try {
      const reply = await fetch("/api/v1/arena/rooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ world, subjectId, topicId: topicId || undefined, solo }) });
      const out = (await reply.json()) as { code: string } | { error: string };
      if ("code" in out) return router.push(`/arena/live/${out.code}`);
      setError(out.error);
    } catch {
      setError("That did not reach Mindspark. Check your connection and try again.");
    }
    setBusy(null);
  }

  return (
    <section className="aw lv-theme" data-world={world}>
      <div className="aw-stage">
        <Poster world={world} className="ah-canvas" />
        <Link className="lv-btn lv-btn--quiet lv-btn--sm" href={`/arena${about?.query ?? ""}` as Route}>
          <ArrowLeft size={16} weight="bold" aria-hidden="true" /> All worlds
        </Link>
        <SoundButton className="lv-btn lv-btn--quiet lv-btn--sm aw-sound" />
        <h1>{meta.name}</h1>
      </div>
      <div className="aw-body">
        <div className="aw-story">
          <p className="aw-story__lead">{meta.story}</p>
          <h2>How it is played</h2>
          <ol>
            {meta.how.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <p className="aw-facts num">
            {meta.length}. 2 to 40 players in two to four teams.{record && <b> {record}</b>}
          </p>
        </div>
        <div className="aw-pick">
          <h2 id="about">What should the questions be about?</h2>
          <div className="aw-chips" role="group" aria-labelledby="about">
            {(showAll ? subjects : mine).map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === subjectId}
                onClick={() => {
                  setSubject(s.id);
                  setTopic("");
                }}
              >
                {s.name}
              </button>
            ))}
            {!showAll && subjects.length > mine.length && (
              <button type="button" data-more onClick={() => setShowAll(true)}>
                More subjects
              </button>
            )}
          </div>
          <label className="aw-topic">
            Topic
            <select value={topicId} onChange={(e) => setTopic(e.target.value)}>
              <option value="">All topics, mixed</option>
              {subject?.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <div className="aw-ways">
            <button type="button" className="lv-btn lv-btn--lg" disabled={!subject || busy !== null} onClick={() => void open(false)}>
              <UsersThree size={22} weight="fill" aria-hidden="true" />
              {busy === "room" ? "Opening…" : "Open a room"}
            </button>
            <p>You get a code to share. Others join from their own phones and laptops, and you make the teams.</p>
            <button type="button" className="lv-btn lv-btn--quiet lv-btn--lg" disabled={!subject || busy !== null} onClick={() => void open(true)}>
              <Desktop size={20} weight="bold" aria-hidden="true" />
              {busy === "solo" ? "Starting…" : "Play the computers"}
            </button>
            <p>Starts now: you and a computer against two more. Friends can still join with the code.</p>
          </div>
          {error && (
            <p className="aw-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
