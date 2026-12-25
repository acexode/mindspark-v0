"use client";

import Link from "next/link";
import { CloudArrowUp, WifiHigh, WifiSlash } from "@phosphor-icons/react";
import { useOffline } from "../device";

/**
 * What there is to say about the connection, if anything: gone, or back with work still to send. Nothing where topics
 * can't be saved (a school server, an installed laptop, a browser that keeps nothing).
 */
function useNews(): { word: string; more: string; Icon: typeof WifiHigh; /** Where the saved page can't open, a link would only lose their place. */ opens: boolean } | null {
  const { supported, online, waiting, saved } = useOffline();
  if (supported === false) return null;
  // The offline page is on this device only while something is saved.
  const opens = supported === true && (online || saved.length > 0);
  if (!online) return { word: "Offline", more: opens ? "Open what you saved" : "Your place is kept", Icon: WifiSlash, opens };
  if (waiting > 0) return { word: `${waiting} to send`, more: "See what is waiting", Icon: CloudArrowUp, opens };
  return null;
}

/** The phone's top bar. A student who is offline, or has work waiting, can tap it to see what they have. */
export function ConnectionWord() {
  const { online } = useOffline();
  const news = useNews();
  const Icon = news?.Icon ?? (online ? WifiHigh : WifiSlash);
  const inside = (
    <>
      <Icon size={16} aria-hidden />
      <span className="network-status__label">{news?.word ?? (online ? "Online" : "Offline")}</span>
    </>
  );
  return (
    <span role="status" className="network-status__box">
      {news?.opens ? (
        <Link className="network-status" data-news="" href="/saved">
          {inside}
        </Link>
      ) : (
        <span className="network-status" data-news={news ? "" : undefined}>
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
  const { word, more, Icon, opens } = news;
  const inside = (
    <>
      <Icon size={20} aria-hidden />
      <span className="ofl-side__text">
        <strong>{word}</strong>
        <small>{more}</small>
      </span>
    </>
  );
  return (
    <span role="status">
      {opens ? (
        <Link href="/saved" className="ofl-side" title={`${word}. ${more}`}>
          {inside}
        </Link>
      ) : (
        <span className="ofl-side" title={`${word}. ${more}`}>
          {inside}
        </span>
      )}
    </span>
  );
}
