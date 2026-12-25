"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { List, WifiHigh, WifiSlash, X } from "@phosphor-icons/react";
import { activeGroupId, flatNav, isCurrentItem, type NavEntry, type NavItem } from "@/lib/domain/student/navigation";
import { LogoMark } from "./logo-mark";
import { navIcon } from "./nav-icons";
import { NavList } from "./nav-list";
import { ThemeToggle } from "./theme-toggle";

function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "MS";
}

function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

function NetworkWord() {
  const online = useOnline();
  return (
    <span className="network-status" role="status">
      {online ? <WifiHigh size={16} aria-hidden /> : <WifiSlash size={16} aria-hidden />}
      <span className="network-status__label">{online ? "Online" : "Offline"}</span>
    </span>
  );
}

interface Props {
  nav: NavEntry[];
  name: string;
  homeHref: string;
  profileHref: string;
  /** The pages in the tab bar, by address. */
  tabs: readonly string[];
  /** What the top bar says about the connection. The student shell has more to say than this bar knows. */
  status?: ReactNode;
}

/** Phone layout (< 760px): sticky top bar, a menu sheet for the full nav, and a fixed bottom tab bar. */
export function MobileNav({ nav, name, homeHref, profileHref, tabs: tabHrefs, status }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const activeGroup = activeGroupId(nav, pathname);
  const [openGroup, setOpenGroup] = useState<string | null>(activeGroup);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => setOpenGroup(activeGroup), [activeGroup]);

  const pages = flatNav(nav);
  const tabs = tabHrefs.map((href) => pages.find((item) => item.href === href)).filter((item): item is NavItem => Boolean(item));

  return (
    <>
      <header className="topbar">
        <button type="button" className="btn btn--ghost btn--icon" onClick={() => setOpen(true)} aria-label="Open menu" aria-haspopup="dialog">
          <List size={24} aria-hidden />
        </button>
        <Link href={homeHref} className="logo" aria-label="Mindspark home">
          <span className="logo__mark">
            <LogoMark />
          </span>
          <span className="logo__wordmark">Mindspark</span>
        </Link>
        {status ?? <NetworkWord />}
        <ThemeToggle className="btn btn--ghost btn--icon btn--sm" />
        <Link href={profileHref} className="avatar" aria-label="Your profile">
          {initials(name)}
        </Link>
      </header>

      <div className="menu-sheet" data-open={open} onClick={() => setOpen(false)}>
        <nav className="menu-sheet__panel" aria-label="All pages" onClick={(event) => event.stopPropagation()}>
          <button type="button" className="btn btn--ghost btn--icon btn--sm" onClick={() => setOpen(false)} aria-label="Close menu" style={{ alignSelf: "flex-end", color: "var(--sb-muted)" }}>
            <X size={20} aria-hidden />
          </button>
          <NavList entries={nav} pathname={pathname} openGroup={openGroup} onToggle={(id) => setOpenGroup((now) => (now === id ? null : id))} idPrefix="menu" />
        </nav>
      </div>

      <nav className="tab-bar" aria-label="Main">
        {tabs.map((item) => {
          const { href, label, icon } = item;
          const Icon = navIcon(icon);
          return (
            <Link key={href} href={href} aria-current={isCurrentItem(pathname, item) ? "page" : undefined}>
              <span className="tab-bar__pill">
                <Icon size={22} aria-hidden />
              </span>
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
