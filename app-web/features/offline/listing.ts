"use client";

import { useEffect, useState } from "react";
import type { PackListing } from "@/lib/domain/offline/types";

export type ListedTopic = PackListing["packs"][number];

/** One subject's answer is asked for once a visit: the topic page and the dialog share it. */
const asked = new Map<string, Promise<ListedTopic[] | null>>();

function ask(subjectSlug: string): Promise<ListedTopic[] | null> {
  const before = asked.get(subjectSlug);
  if (before) return before;
  const answer = fetch(`/api/v1/offline/packs?subject=${encodeURIComponent(subjectSlug)}`)
    .then(async (reply) => (reply.ok ? ((await reply.json()) as PackListing).packs : null))
    .catch(() => null)
    .then((packs) => {
      // A failure is asked again next time rather than remembered.
      if (!packs) asked.delete(subjectSlug);
      return packs;
    });
  asked.set(subjectSlug, answer);
  return answer;
}

/** What can be saved in a subject and how big each topic is: null while it is being found out, "unknown" when it could not be. */
export function useListing(subjectSlug: string, wanted: boolean): ListedTopic[] | "unknown" | null {
  const [found, setFound] = useState<ListedTopic[] | "unknown" | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    setFound((before) => (before === "unknown" ? null : before));
    void ask(subjectSlug).then((packs) => {
      if (live) setFound(packs ?? "unknown");
    });
    return () => {
      live = false;
    };
  }, [subjectSlug, wanted]);
  return found;
}
