"use client";

import { useEffect, useState } from "react";
import { ConfidenceProvider } from "@/features/learning/components/confidence-context";
import { nameFromSlug, type OfflinePlace } from "@/lib/domain/offline/address";
import { placeOfLesson } from "@/lib/domain/offline/study";
import { localDate } from "@/lib/domain/student/activity";
import { HomeScreen, SubjectScreen } from "../app/home-screen";
import { LessonScreen } from "../app/lesson-screen";
import { Navigation, useAddress } from "../app/navigation";
import { PracticeScreen } from "../app/practice-screen";
import { ReviseScreen } from "../app/revise-screen";
import { OfflineShell } from "../app/shell";
import { LockedScreen, TopicScreen } from "../app/topic-screen";
import { usePack } from "../app/use-pack";
import { useOffline } from "../device";
import { readLook, type Look } from "../look";

/**
 * Mindspark with no connection. The same page is shown at every address the server can't be reached at
 * (docs/offline-design.md §2), so it reads the address and fills itself from what is saved on the device.
 */
export function OfflineApp() {
  const { address, place, go } = useAddress();
  const { supported } = useOffline();
  const [look, setLook] = useState<Look>({});
  useEffect(() => setLook(readLook()), []);

  return (
    <Navigation go={go}>
      <ConfidenceProvider enabled={look.asks ?? false} today={localDate()}>
        <OfflineShell address={address ?? "/offline"} xp={look.level !== "undergraduate"}>
          {place && supported !== null ? <Screen key={address} place={place} /> : <div className="page" aria-busy="true" />}
        </OfflineShell>
      </ConfidenceProvider>
    </Navigation>
  );
}

function Screen({ place }: { place: OfflinePlace }) {
  if (place.kind === "home") return <HomeScreen needs={place.needs} />;
  if (place.kind === "subject") return <SubjectScreen subject={place.subject} />;
  return <TopicArea place={place} />;
}

function TopicArea({ place }: { place: Exclude<OfflinePlace, { kind: "home" | "subject" }> }) {
  const state = usePack(place.subject, place.topic);
  if (state.status === "loading") return <div className="page" aria-busy="true" />;
  const wanted = "lesson" in place && place.lesson ? place.lesson : place.topic;
  const missing = <HomeScreen notSaved={{ name: nameFromSlug(wanted), subject: place.subject }} />;
  if (state.status === "missing") return missing;
  if (state.status === "locked") return <LockedScreen pack={state.pack} />;

  const { pack } = state;
  switch (place.kind) {
    case "topic":
      return <TopicScreen pack={pack} />;
    case "practice":
      return <PracticeScreen pack={pack} lesson={place.lesson} />;
    case "revise":
      return pack.revision ? <ReviseScreen pack={pack} card={pack.revision} /> : missing;
    case "lesson": {
      const found = placeOfLesson(pack, place.lesson);
      return found?.lesson.lesson ? <LessonScreen pack={pack} place={found} lesson={found.lesson.lesson} /> : missing;
    }
  }
}
