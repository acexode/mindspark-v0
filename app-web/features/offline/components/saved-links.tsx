"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle, DownloadSimple } from "@phosphor-icons/react";
import { sizeText } from "@/lib/domain/offline/sizes";
import { useOffline } from "../device";
import { useDeviceWord } from "../use-device-word";

/** The way in from Profile: what is on this device, and room to clear it. */
export function SavedLinkCard() {
  const { saved } = useOffline();
  const device = useDeviceWord();
  const size = saved.reduce((sum, topic) => sum + topic.bytes, 0);
  return (
    <Link href="/saved" className="card card--interactive mem-entry">
      <span className="mem-entry__icon" aria-hidden>
        <DownloadSimple size={24} weight="duotone" />
      </span>
      <span className="mem-entry__text">
        <strong>Study without a connection</strong>
        <small>
          {saved.length === 0
            ? `Keep topics on this ${device}, and they open with no data and no Wi-Fi.`
            : `${saved.length} ${saved.length === 1 ? "topic" : "topics"} on this ${device}, ${sizeText(size)}. See or remove them.`}
        </small>
      </span>
      <ArrowRight size={18} weight="bold" className="mem-entry__go" aria-hidden />
    </Link>
  );
}

/** In the library's heading, only once something is saved. */
export function SavedShortcut() {
  const { saved } = useOffline();
  const device = useDeviceWord();
  if (saved.length === 0) return null;
  return (
    <Link href="/saved" className="ofl-pill">
      <CheckCircle size={18} weight="fill" className="ofl-ok" aria-hidden /> {saved.length} saved on this {device}
    </Link>
  );
}
