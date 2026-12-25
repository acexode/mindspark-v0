"use client";

import { useEffect, type ReactNode } from "react";
import { WifiHigh, WifiSlash } from "@phosphor-icons/react";
import { LogoMark } from "@/components/layout/logo-mark";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { CalculatorHost } from "@/features/calculator/components/calculator-host";
import { useOffline } from "../device";
import { SentLine } from "../components/sent-line";
import { OfflineLink } from "./navigation";

/** The frame round every offline screen: who we are, that there is no connection, and nothing that would lead nowhere. */
export function OfflineShell({ address, xp, children }: { address: string; xp: boolean; children: ReactNode }) {
  const { online } = useOffline();
  useEffect(() => {
    document.documentElement.dataset.offlineApp = "";
    return () => {
      delete document.documentElement.dataset.offlineApp;
    };
  }, []);

  return (
    <div className="app-shell ofl-shell">
      <a className="ofl-skip" href="#ofl-main">
        Skip to the page
      </a>
      <div className="app-main">
        <header className="ofl-top">
          <OfflineLink href="/offline" className="logo">
            <span className="logo__mark">
              <LogoMark />
            </span>
            <span className="logo__wordmark">Mindspark</span>
          </OfflineLink>
          <span className="ofl-top__state" data-online={online || undefined} role="status">
            {online ? <WifiHigh size={18} aria-hidden /> : <WifiSlash size={18} aria-hidden />}
            {online ? "Back online" : "No connection"}
          </span>
          <ThemeToggle />
        </header>
        {online && <BackOnline address={address} />}
        <main className="app-content" id="ofl-main">
          {children}
        </main>
      </div>
      <SentLine xp={xp} />
      <CalculatorHost />
    </div>
  );
}

/** Offered, never done for them: a student may be half way through a question. */
function BackOnline({ address }: { address: string }) {
  const { waiting } = useOffline();
  const home = address === "/offline" || address === "/";
  return (
    <div className="ofl-back">
      <p>{waiting > 0 ? "You are back online. What you did is being sent." : "You are back online."} Everything else in Mindspark works again.</p>
      {/* The same address, asked of the server this time. */}
      <a className="btn btn--secondary btn--sm" href={home ? "/home" : address}>
        {home ? "Open Mindspark" : "Open the full page"}
      </a>
    </div>
  );
}
