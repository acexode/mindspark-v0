"use client";

import { useEffect, useRef } from "react";
import { CheckCircle, DownloadSimple } from "@phosphor-icons/react";
import { firstTopicCost, sizeText } from "@/lib/domain/offline/sizes";
import { problemLine } from "@/lib/domain/offline/wording";
import { removeTopics, saveTopics, useOffline } from "../device";
import { useListing } from "../listing";
import { isSettingUp } from "../setting-up";
import { useDeviceWord } from "../use-device-word";

/** One quiet line on the topic page: keep this topic on the phone, see that it is kept, or remove it. */
export function SaveTopic({ subjectSlug, topicId, name }: { subjectSlug: string; topicId: string; name: string }) {
  const { supported, saved, busy, problem } = useOffline();
  const device = useDeviceWord();
  const mine = saved.find((topic) => topic.id === topicId);
  const saving = busy.find((topic) => topic.id === topicId);
  const listing = useListing(subjectSlug, supported === true);
  const listed = listing === "unknown" ? undefined : listing?.find((topic) => topic.id === topicId);
  const settingUp = isSettingUp({ saved, busy });
  const line = useRef<HTMLDivElement>(null);
  const acted = useRef(false);
  const state = saving ? "saving" : mine ? "saved" : "ready";

  // The button that was pressed has gone: whoever is using the keyboard carries on from the one in its place.
  useEffect(() => {
    if (acted.current && state !== "saving" && document.activeElement === document.body) line.current?.querySelector("button")?.focus();
  }, [state]);

  if (supported === false) return null;
  const act = (what: Promise<void>) => {
    acted.current = true;
    void what;
  };
  const failed = acted.current && problem && problem !== "signed-out" && !mine && !saving;

  return (
    <div ref={line} className="ofl-save" data-state={state} data-hidden={supported === null || undefined}>
      {state === "saved" ? (
        <>
          <span className="ofl-save__done">
            <CheckCircle className="ofl-ok" size={18} weight="fill" aria-hidden /> Saved on this {device}
          </span>
          <span className="ofl-save__note">{sizeText(mine!.bytes)}</span>
          <button type="button" className="ofl-text-button" onClick={() => act(removeTopics([topicId]))}>
            Remove<span className="sr-only"> {name} from this {device}</span>
          </button>
        </>
      ) : (
        <>
          <button type="button" className="ofl-pill" aria-disabled={state === "saving" || undefined} onClick={() => state === "ready" && act(saveTopics(subjectSlug, [topicId]))}>
            <DownloadSimple size={18} aria-hidden />
            {state === "saving" ? "Saving\u2026" : failed ? "Try again" : `Save to this ${device}`}
          </button>
          {saving ? (
            <>
              <span className="ofl-save__bar" data-waiting={settingUp || undefined} aria-hidden>
                <span style={settingUp ? undefined : { transform: `scaleX(${Math.max(0.06, saving.of > 0 ? saving.done / saving.of : 0)})` }} />
              </span>
              {settingUp && <span className="ofl-save__note">Getting this {device} ready. This part happens only once.</span>}
            </>
          ) : failed ? (
            <span className="ofl-save__note is-problem">{problemLine(problem, device)}</span>
          ) : (
            <span className="ofl-save__note">
              {!listed ? "Opens without a connection." : saved.length === 0 ? firstTopicCost(listed.bytes, device) : `${sizeText(listed.bytes)}. Opens without a connection.`}
            </span>
          )}
        </>
      )}
      <span className="sr-only" role="status">
        {acted.current ? (saving ? (settingUp ? `Getting this ${device} ready` : `Saving ${name}`) : mine ? `${name} is saved on this ${device}` : failed ? problemLine(problem, device) : "") : ""}
      </span>
    </div>
  );
}
