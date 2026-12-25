"use client";

import { useState } from "react";
import { CheckCircle, DownloadSimple } from "@phosphor-icons/react";
import { sizeText } from "@/lib/domain/offline/sizes";
import { useOffline } from "../device";
import { isSettingUp } from "../setting-up";
import { useDeviceWord } from "../use-device-word";
import { SaveDialog } from "./save-dialog";

/** On the subject page: how much of the subject is on this device, and the way to choose. */
export function SaveSubject({ subjectSlug, subjectId, name, noun = "topic" }: { subjectSlug: string; subjectId: string; name: string; noun?: "topic" | "module" }) {
  const { supported, saved, busy } = useOffline();
  const device = useDeviceWord();
  const [open, setOpen] = useState(false);
  if (supported === false) return null;

  const mine = saved.filter((topic) => topic.subject.id === subjectId);
  const saving = busy.filter((topic) => topic.id.startsWith(`${subjectId}.`)).length;
  const size = mine.reduce((sum, topic) => sum + topic.bytes, 0);

  return (
    <div className="ofl-save" data-hidden={supported === null || undefined}>
      <button type="button" className="ofl-pill" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {mine.length > 0 ? <CheckCircle size={18} weight="fill" className="ofl-ok" aria-hidden /> : <DownloadSimple size={18} aria-hidden />}
        {mine.length > 0 ? `Saved on this ${device}` : `Save to this ${device}`}
      </button>
      <span className="ofl-save__note">
        {saving > 0 && isSettingUp({ saved, busy })
          ? `Getting this ${device} ready\u2026`
          : saving > 0
            ? `Saving ${saving} more ${saving === 1 ? noun : `${noun}s`}\u2026`
            : mine.length > 0
              ? `${mine.length} ${mine.length === 1 ? noun : `${noun}s`}, ${sizeText(size)}`
              : `Study ${name} without a connection.`}
      </span>
      <SaveDialog open={open} onClose={() => setOpen(false)} subjectSlug={subjectSlug} name={name} noun={noun} device={device} />
    </div>
  );
}
