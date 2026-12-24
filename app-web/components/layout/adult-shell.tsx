import type { ReactNode } from "react";
import type { NavEntry } from "@/lib/domain/student/navigation";
import type { Area } from "@/lib/server/adults/landing";
import { AREA_COOKIE } from "@/lib/domain/adults/area";
import { MobileNav } from "./mobile-nav";
import { RememberArea } from "./remember-area";
import { Sidebar } from "./sidebar";

interface Props {
  children: ReactNode;
  nav: NavEntry[];
  /** Pages in the phone's tab bar, by address. At most four. */
  tabs: readonly string[];
  /** The area being shown: its tone, and what the switch leaves out. */
  here: Area["kind"];
  hereId?: string;
  /** Everywhere this person belongs (lib/server/adults/landing.ts). */
  areas: Area[];
  homeHref: string;
  accountHref: string;
  name: string;
  /** Under the name: the school, or what they are here. */
  place: string;
}

const ICONS: Record<Area["kind"], string> = { school: "Buildings", teaching: "ChalkboardTeacher", family: "UsersThree", owner: "ListChecks" };
/** The owner's list of schools wears the school's colours. */
const TONES: Record<Area["kind"], string> = { school: "school", teaching: "teacher", family: "family", owner: "school" };

/** The other places someone can be, last in the menu. One person may run a school, teach, and have a child in it. */
function switchTo(areas: Area[], here: Props["here"], hereId?: string): NavEntry[] {
  const others = areas.filter((a) => (hereId ? a.id !== hereId : a.kind !== here)).map((a) => ({ href: a.href, label: a.label, icon: ICONS[a.kind], exact: true }));
  if (others.length < 2) return others;
  return [{ id: "areas", label: "Switch to", icon: "ArrowsLeftRight", items: others }];
}

/** The frame round every adult's pages: the school's, a teacher's and a parent's differ in colour and menu only. */
export function AdultShell({ children, nav, tabs, here, hereId, areas, homeHref, accountHref, name, place }: Props) {
  const entries = [...nav, ...switchTo(areas, here, hereId)];
  const footer = (
    <div className="sidebar__full">
      <strong className="sidebar__programme">{name}</strong>
      <span className="sidebar__meta">{place}</span>
    </div>
  );
  return (
    <div className="app-shell" data-level={TONES[here]}>
      <RememberArea cookie={AREA_COOKIE} id={hereId ?? here} />
      <Sidebar nav={entries} homeHref={homeHref} footer={footer} />
      <div className="app-main">
        <MobileNav nav={entries} name={name} homeHref={homeHref} profileHref={accountHref} tabs={tabs} />
        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
