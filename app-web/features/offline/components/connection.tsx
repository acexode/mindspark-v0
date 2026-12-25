"use client";

import Link from "next/link";
import { CloudArrowUp, WifiHigh, WifiSlash } from "@phosphor-icons/react";
import { useOffline } from "../device";

/** What there is to say about the connection, if anything: gone, or back with work still to send. */
function useNews(): { word: string; more: string; Icon: typeof WifiHigh } | null {
  const { online, waiting, saved } = useOffline();
  if (!online) return { word: "Offline", more: saved.length > 0 ? "Open what you saved" : "Your place is kept", Icon: WifiSlash };
  if (waiting > 0) return { word: `${waiting} to send`, more: "See what is waiting", Icon: CloudArrowUp };
  return null;
}

/** The phone's top bar. A student who is offline, or has work waiting, can tap it to see what they have. */
export function ConnectionWord() {
  const news = useNews();
  const Icon = news?.Icon ?? WifiHigh;
  const inside = (
    <>
      <Icon size={16} aria-hidden />
      <span className="network-status__label">{news?.word ?? "Online"}</span>
    </>
  );
  return (
    <span role="status" className="network-status__box">
      {news ? (
        <Link className="network-status" data-news href="/saved">
          {inside}
        </Link>
      ) : (
        <span className="network-status">
          {inside}
        </span>
      )}
    </span>
  );
}

/** The laptop's sidebar says nothing while all is well. */
export function SidebarConnection() {
  const news = useNews();
  if (!news) return <span role="status" className="sr-only" />;
  const { word, more, Icon } = news;
  return (
    <span role="status">
      <Link href="/saved" className="ofl-side" title={`${word}. ${more}`}>
        <Icon size={20} aria-hidden />
        <span className="ofl-side__text">
          <strong>{word}</strong>
          <small>{more}</small>
        </span>
      </Link>
    </span>
  );
}
