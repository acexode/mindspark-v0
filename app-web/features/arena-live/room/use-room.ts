"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveAction } from "@/lib/domain/arena-live/act";
import type { LiveView } from "@/lib/domain/arena-live/live-view";

export interface Room {
  view: LiveView;
  /** The server's clock, a few times a second. */
  now: number;
  act: (action: LiveAction) => Promise<boolean>;
  notice: string | null;
  /** The stream has dropped and is being picked up again. */
  offline: boolean;
  gone: boolean;
}

const TICK_MS = 100;

/**
 * A live room in this browser: the stream keeps the view up to date, and every action answers with a fresh one. A big
 * screen follows a stream of its own and never acts.
 */
export function useRoom(first: LiveView, follow: "stream" | "screen" = "stream"): Room {
  const [view, setView] = useState(first);
  const [now, setNow] = useState(first.now);
  const [notice, setNotice] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [gone, setGone] = useState(false);
  const offset = useRef(first.now - Date.now());
  const url = `/api/v1/arena/rooms/${first.code}`;

  const take = useCallback((next: LiveView) => {
    // The stream and an action's reply can cross on the way; the older one is dropped.
    setView((was) => (next.version < was.version || (next.version === was.version && next.now < was.now) ? was : next));
    offset.current = Math.max(offset.current - 50, next.now - Date.now());
  }, []);

  useEffect(() => {
    offset.current = first.now - Date.now();
    const id = window.setInterval(() => setNow(Date.now() + offset.current), TICK_MS);
    return () => window.clearInterval(id);
  }, [first]);

  useEffect(() => {
    let source: EventSource | null = null;
    let retry = 0;
    let quiet = 0;
    let closed = false;
    const open = () => {
      source = new EventSource(`${url}/${follow}`);
      source.onopen = () => {
        window.clearTimeout(quiet);
        setOffline(false);
      };
      source.onmessage = (e: MessageEvent<string>) => take(JSON.parse(e.data) as LiveView);
      source.addEventListener("gone", () => {
        closed = true;
        source?.close();
        setGone(true);
      });
      source.onerror = () => {
        if (closed) return;
        window.clearTimeout(quiet);
        quiet = window.setTimeout(() => setOffline(true), 1_500);
        // The browser retries by itself unless it was refused; then it is up to us.
        if (source?.readyState === EventSource.CLOSED) retry = window.setTimeout(open, 2_500);
      };
    };
    open();
    return () => {
      closed = true;
      window.clearTimeout(retry);
      window.clearTimeout(quiet);
      source?.close();
    };
  }, [url, take, follow]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 3_500);
    return () => window.clearTimeout(id);
  }, [notice]);

  const act = useCallback(
    async (action: LiveAction) => {
      try {
        const reply = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action) });
        const body = (await reply.json()) as LiveView | { error: string };
        if ("error" in body) {
          setNotice(body.error);
          return false;
        }
        take(body);
        return true;
      } catch {
        setNotice("That did not reach the room. Check your connection.");
        return false;
      }
    },
    [url, take],
  );

  return { view, now, act, notice, offline, gone };
}
