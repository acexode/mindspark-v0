"use client";

import { useEffect, useState } from "react";
import type { OfflinePack } from "@/lib/domain/offline/types";
import { findTopic, isOpen, useOffline } from "../device";

export type PackState = { status: "loading" } | { status: "missing" } | { status: "locked"; pack: OfflinePack } | { status: "ready"; pack: OfflinePack };

/** One saved topic, by its address. Read again if it is removed, saved again or opened while it is on screen. */
export function usePack(subject: string, topic: string): PackState {
  const { supported, saved } = useOffline();
  const version = saved.find((entry) => entry.subject.slug === subject && entry.topic.slug === topic)?.version;
  const [state, setState] = useState<PackState>({ status: "loading" });

  useEffect(() => {
    if (supported === null) return;
    let live = true;
    const show = (next: PackState) => {
      if (live) setState(next);
    };
    findTopic(subject, topic)
      .then(async (pack) => show(pack ? { status: (await isOpen(pack)) ? "ready" : "locked", pack } : { status: "missing" }))
      .catch(() => show({ status: "missing" }));
    return () => {
      live = false;
    };
  }, [subject, topic, supported, version]);

  return state;
}
