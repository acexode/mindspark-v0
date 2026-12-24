import type { ReactNode } from "react";
import type { NavEntry } from "@/lib/domain/student/navigation";
import type { Area } from "@/lib/server/adults/landing";
import { AdultShell } from "./adult-shell";

const NAV: NavEntry[] = [
  { href: "/owner", label: "Schools", icon: "Buildings", exact: true },
  { href: "/account", label: "Account", icon: "User" },
];

/** Whoever runs Mindspark. */
export function OwnerShell({ children, areas, name }: { children: ReactNode; areas: Area[]; name: string }) {
  return (
    <AdultShell nav={NAV} tabs={["/owner", "/account"]} here="owner" areas={areas} homeHref="/owner" accountHref="/account" name={name} place="Runs Mindspark">
      {children}
    </AdultShell>
  );
}
