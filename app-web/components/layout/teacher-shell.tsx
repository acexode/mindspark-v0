import type { ReactNode } from "react";
import type { NavEntry } from "@/lib/domain/student/navigation";
import type { Area } from "@/lib/server/adults/landing";
import { AdultShell } from "./adult-shell";

const TAB_HREFS = ["/teach", "/teach/results", "/teach/classes/new", "/account"];

interface Props {
  children: ReactNode;
  classes: Array<{ id: string; name: string }>;
  /** Classes at a school they are the class teacher of. */
  own?: Array<{ id: string; name: string }>;
  areas: Area[];
  name: string;
  school?: string;
  /** They work at a school, which has its own results. */
  results?: boolean;
  /** They make classes of their own. Otherwise their school does. */
  ownClasses: boolean;
}

/** A teacher's rail: their classes by name, and nothing of a student's. */
function navOf(classes: Props["classes"], own: NonNullable<Props["own"]>, ownClasses: boolean, results: boolean): NavEntry[] {
  const add = ownClasses ? [{ href: "/teach/classes/new", label: "New class", icon: "Plus" }] : [];
  return [
    { href: "/teach", label: "Home", icon: "House", exact: true },
    ...own.map((c) => ({ href: `/teach/school/${c.id}`, label: `Class teacher, ${c.name}`, icon: "GraduationCap" })),
    ...(classes.length > 0
      ? [{ id: "classes", label: "My classes", icon: "ChalkboardTeacher", items: [...classes.map((c) => ({ href: `/teach/classes/${c.id}`, label: c.name, icon: "UsersThree" })), ...add] }]
      : add),
    ...(results ? [{ href: "/teach/results", label: "Results", icon: "Exam" }] : []),
    { href: "/account", label: "Account", icon: "User" },
  ];
}

export function TeacherShell({ children, classes, own = [], results = false, areas, name, school, ownClasses }: Props) {
  return (
    <AdultShell nav={navOf(classes, own, ownClasses, results)} tabs={TAB_HREFS} here="teaching" areas={areas} homeHref="/teach" accountHref="/account" name={name} place={school ?? "Teacher account"}>
      {children}
    </AdultShell>
  );
}
