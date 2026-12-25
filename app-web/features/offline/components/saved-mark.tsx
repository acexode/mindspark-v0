"use client";

import { ArrowCircleDown } from "@phosphor-icons/react";
import { useOffline } from "../device";
import { useDeviceWord } from "../use-device-word";

/** The small sign beside a topic that is on this device. */
export function SavedMark({ topicId }: { topicId: string }) {
  const { saved } = useOffline();
  const device = useDeviceWord();
  if (!saved.some((topic) => topic.id === topicId)) return null;
  return (
    <span className="ofl-mark" title={`Saved on this ${device}`}>
      <ArrowCircleDown size={18} weight="fill" aria-hidden />
      <span className="sr-only">Saved on this {device}</span>
    </span>
  );
}
