import type { ReactNode } from "react";
import type { NavEntry } from "@/lib/domain/student/navigation";
import { MobileNav } from "./mobile-nav";
import { Sidebar } from "./sidebar";

const TAB_HREFS = ["/teach", "/teach/classes/new", "/teach/account"];

interface Props {
  children: ReactNode;
  classes: Array<{ id: string; name: string }>;
  name: string;
  school?: string;
}

/** A teacher's rail: their classes by name, and nothing of a student's. */
function navOf(classes: Props["classes"]): NavEntry[] {
  const add = { href: "/teach/classes/new", label: "New class", icon: "Plus" };
  return [
    { href: "/teach", label: "Home", icon: "House", exact: true },
    ...(classes.length > 0
      ? [{ id: "classes", label: "My classes", icon: "ChalkboardTeacher", items: [...classes.map((c) => ({ href: `/teach/classes/${c.id}`, label: c.name, icon: "UsersThree" })), add] }]
      : [add]),
    { href: "/teach/account", label: "Account", icon: "User" },
  ];
}

export function TeacherShell({ children, classes, name, school }: Props) {
  const nav = navOf(classes);
  const footer = (
    <>
      <div className="sidebar__full">
        <strong className="sidebar__programme">{name}</strong>
        <span className="sidebar__meta">{school ?? "Teacher account"}</span>
      </div>
    </>
  );
  return (
    <div className="app-shell" data-level="teacher">
      <Sidebar nav={nav} homeHref="/teach" footer={footer} />
      <div className="app-main">
        <MobileNav nav={nav} name={name} homeHref="/teach" profileHref="/teach/account" tabs={TAB_HREFS} />
        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
