"use client";

import { useEffect } from "react";
import { arrive } from "@/features/offline/device/session";
import { wake } from "@/features/offline/device/wake";

interface Props {
  /** The one-way code for the student (lib/server/offline/owner.ts). */
  owner: string;
  /** False on a school server or a laptop, where there is nothing to save. */
  offered: boolean;
}

/** On every page of a signed-in student or a guest: says whose device this is, and starts sending and refreshing. */
export function OfflineOwner({ owner, offered }: Props) {
  useEffect(() => {
    arrive();
    void wake(true);
  }, [owner, offered]);
  return <span hidden data-offline-owner={owner} data-offline-offered={offered ? "yes" : "no"} />;
}
