"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { readAddress, type OfflinePlace } from "@/lib/domain/offline/address";

/**
 * Moving about without a server to ask. Next's own link would fetch the page; here the address changes, the back button
 * works as it always does, and the screen follows the address.
 */
const GoContext = createContext<(href: string) => void>(() => {});
export const useGo = () => useContext(GoContext);

export function useAddress() {
  /** Null until the browser says: this page is made once for every address. */
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setAddress(window.location.pathname + window.location.search);
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const go = useCallback((href: string) => {
    window.history.pushState(null, "", href);
    setAddress(href);
    window.scrollTo(0, 0);
  }, []);

  const place: OfflinePlace | null = address === null ? null : readAddress(...(address.split("?") as [string, string?]));
  return { address, place, go };
}

export function Navigation({ go, children }: { go: (href: string) => void; children: ReactNode }) {
  return <GoContext.Provider value={go}>{children}</GoContext.Provider>;
}

/** A real address, so it can be opened in another tab, that moves about in here when it is simply pressed. */
export function OfflineLink({ href, className, children }: { href: string; className?: string; children?: ReactNode }) {
  const go = useGo();
  function press(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(href);
  }
  return (
    <a href={href} className={className} onClick={press}>
      {children}
    </a>
  );
}

/** Names the browser tab after the screen, and starts whoever listens to the page at its heading. */
export function useScreen<T extends HTMLElement>(title: string) {
  const heading = useRef<T>(null);
  useEffect(() => {
    document.title = `${title} \u00b7 Mindspark`;
    heading.current?.focus({ preventScroll: true });
  }, [title]);
  return heading;
}
