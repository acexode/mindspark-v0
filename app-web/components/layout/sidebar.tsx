"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Fire, GraduationCap, Lightning, SidebarSimple, Sparkle } from "@phosphor-icons/react";
import { activeGroupId, type NavEntry } from "@/lib/domain/student/navigation";
import { levelProgress } from "@/lib/domain/student/level";
import { NavList } from "./nav-list";
import { ThemeToggle } from "./theme-toggle";

export interface AcademicSummary {
  programmeShortName: string;
  year: string;
  semester: 1 | 2;
  enrolledCount: number;
  totalUnits: number;
}

interface SidebarProps {
  nav: NavEntry[];
  xp: number;
  streak: number;
  /** Present only for undergraduates — replaces the XP/streak footer. */
  summary?: AcademicSummary;
}

const PIN_KEY = "ms.sidebar.pinned";
/** Reading and chatting need the width, so these routes always start with the slim rail. */
const COLLAPSED_ROUTES = ["/learn", "/tutor"];
const OPEN_DELAY_MS = 300;
const CLOSE_DELAY_MS = 150;

export function LogoMark({ size = 20 }: { size?: number }) {
  return <Sparkle size={size} weight="fill" aria-hidden />;
}

export function Sidebar({ nav, xp, streak, summary }: SidebarProps) {
  const pathname = usePathname();
  const forceCollapsed = COLLAPSED_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
  const [pinned, setPinned] = useState<boolean | null>(null);
  const [overlay, setOverlay] = useState(false);
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const asideRef = useRef<HTMLElement>(null);
  const activeGroup = activeGroupId(nav, pathname);
  const [openGroup, setOpenGroup] = useState<string | null>(activeGroup);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(PIN_KEY);
      if (stored === "true" || stored === "false") setPinned(stored === "true");
    } catch {
      // Storage blocked: fall back to the automatic width.
    }
  }, []);

  // Navigating always puts the overlay away.
  useEffect(() => setOverlay(false), [pathname]);
  // The group holding the current page is the one that opens.
  useEffect(() => setOpenGroup(activeGroup), [activeGroup]);

  const state = forceCollapsed ? "collapsed" : pinned === true ? "expanded" : pinned === false ? "collapsed" : "auto";
  const openInFlow = useCallback(
    () => !forceCollapsed && (pinned ?? window.matchMedia("(min-width: 1440px)").matches),
    [forceCollapsed, pinned],
  );
  const canHover = () => window.matchMedia("(min-width: 1024px)").matches;

  function clearTimers() {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
  }

  function onPointerEnter(event: React.PointerEvent) {
    if (event.pointerType !== "mouse") return;
    clearTimers();
    if (openInFlow() || !canHover()) return;
    openTimer.current = setTimeout(() => setOverlay(true), OPEN_DELAY_MS);
  }

  function onPointerLeave() {
    clearTimers();
    closeTimer.current = setTimeout(() => setOverlay(false), CLOSE_DELAY_MS);
  }

  function onFocus(event: React.FocusEvent) {
    // Keyboard focus opens the overlay at once; a mouse click does not.
    if (!openInFlow() && (event.target as HTMLElement).matches(":focus-visible")) {
      clearTimers();
      setOverlay(true);
    }
  }

  function onBlur(event: React.FocusEvent) {
    if (!asideRef.current?.contains(event.relatedTarget as Node | null)) setOverlay(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && overlay) {
      setOverlay(false);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const links = Array.from(asideRef.current?.querySelectorAll<HTMLElement>("nav a, nav button") ?? []);
    const index = links.indexOf(document.activeElement as HTMLElement);
    if (index === -1) return;
    event.preventDefault();
    links[(index + (event.key === "ArrowDown" ? 1 : -1) + links.length) % links.length]?.focus();
  }

  /** On the slim rail a group has no room for its pages, so choosing one opens the sidebar with that group showing. */
  function toggleGroup(id: string) {
    clearTimers();
    if (!overlay && !openInFlow()) {
      setOverlay(true);
      setOpenGroup(id);
      return;
    }
    setOpenGroup((open) => (open === id ? null : id));
  }

  function togglePin() {
    clearTimers();
    if (forceCollapsed) {
      setOverlay((open) => !open);
      return;
    }
    const next = !openInFlow();
    setPinned(next);
    setOverlay(false);
    try {
      localStorage.setItem(PIN_KEY, String(next));
    } catch {
      // The choice just won't persist.
    }
  }

  const progress = levelProgress(xp);
  const expanded = state === "expanded";

  return (
    <div className="sidebar-slot" data-state={state}>
      <aside
        ref={asideRef}
        className={overlay ? "sidebar is-overlay" : "sidebar"}
        aria-label="Sidebar"
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
      >
        <Link href="/home" className="logo" aria-label="Mindspark home">
          <span className="logo__mark">
            <LogoMark />
          </span>
          <span className="logo__wordmark">Mindspark</span>
        </Link>

        <nav className="nav" aria-label="Main">
          <NavList entries={nav} pathname={pathname} openGroup={openGroup} onToggle={toggleGroup} idPrefix="side" />
        </nav>

        <div className="sidebar__footer">
          {summary ? (
            <>
              <div className="sidebar__full">
                <strong className="sidebar__programme">{summary.programmeShortName}</strong>
                <span className="sidebar__meta">
                  {summary.year} · Semester {summary.semester}
                  <br />
                  {summary.enrolledCount} course{summary.enrolledCount === 1 ? "" : "s"} · {summary.totalUnits} unit
                  {summary.totalUnits === 1 ? "" : "s"}
                </span>
              </div>
              <div className="sidebar__mini" title={`${summary.programmeShortName} · ${summary.year}`}>
                <GraduationCap size={22} aria-hidden />
              </div>
            </>
          ) : (
            <>
              <div className="sidebar__full">
                <div className="sidebar__row">
                  <span className="sidebar__streak">
                    <Fire size={18} weight="fill" aria-hidden /> {streak} day{streak === 1 ? "" : "s"}
                  </span>
                  <span className="sidebar__xp">
                    <Lightning size={13} weight="fill" aria-hidden /> {xp.toLocaleString("en")} XP
                  </span>
                </div>
                <div className="sidebar__level">
                  Level {progress.level} <span>· {progress.toNext} XP to level {progress.level + 1}</span>
                </div>
                <div className="sidebar__progress" role="img" aria-label={`${progress.percent}% of the way to level ${progress.level + 1}`}>
                  <span className="sidebar__progress-fill" style={{ ["--p" as string]: progress.percent }} />
                </div>
              </div>
              <div className="sidebar__mini" title={`${streak} day streak · ${xp} XP`}>
                <Fire size={20} weight="fill" aria-hidden />
                {streak}
              </div>
            </>
          )}
          <div className="sidebar__tools">
            <ThemeToggle />
            <button
              type="button"
              className="btn btn--ghost btn--icon btn--sm"
              onClick={togglePin}
              aria-label={overlay || expanded ? "Collapse sidebar" : "Expand sidebar"}
              title={overlay || expanded ? "Collapse sidebar" : "Expand sidebar"}
            >
              <SidebarSimple size={20} aria-hidden />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
