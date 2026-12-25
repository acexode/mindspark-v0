import type { ReactNode } from "react";
import type { School, Staff } from "@/lib/domain/schools/types";
import type { NavEntry } from "@/lib/domain/student/navigation";
import type { Area } from "@/lib/server/adults/landing";
import { AdultShell } from "./adult-shell";

/** An administrator's menu. Someone who only teaches there works from My classes and never sees it. */
function navOf(at: string, server: boolean): NavEntry[] {
  return [
    { href: at, label: "Home", icon: "House", exact: true },
    { href: `${at}/classes`, label: "Classes", icon: "ChalkboardTeacher" },
    { href: `${at}/students`, label: "Students", icon: "GraduationCap" },
    { href: `${at}/results`, label: "Results", icon: "Exam" },
    { href: `${at}/notices`, label: "Notices", icon: "Megaphone" },
    { href: `${at}/staff`, label: "Staff", icon: "UsersThree" },
    { href: `${at}/settings`, label: "School", icon: "Buildings" },
    ...(server ? [{ href: "/server", label: "Server", icon: "HardDrives" }] : []),
    { href: "/account", label: "Account", icon: "User" },
  ];
}

export function SchoolShell({ children, school, staff, areas, server = false }: { children: ReactNode; school: School; staff: Staff; areas: Area[]; /** On the school's own computer (lib/server/hub). */ server?: boolean }) {
  const at = `/school/${school.id}`;
  return (
    <AdultShell nav={navOf(at, server)} tabs={[at, `${at}/classes`, `${at}/students`, `${at}/staff`]} here="school" hereId={school.id} areas={areas} homeHref={at} accountHref="/account" name={staff.name} place={school.name}>
      {children}
    </AdultShell>
  );
}
