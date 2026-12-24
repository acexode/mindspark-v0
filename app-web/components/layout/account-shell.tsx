import type { ReactNode } from "react";
import type { Area } from "@/lib/server/adults/landing";
import type { AccountSummary } from "@/lib/server/auth/types";
import type { Adult } from "@/lib/domain/adults/types";
import type { NavEntry } from "@/lib/domain/student/navigation";
import { teacherAccess } from "@/lib/server/classes/access";
import { classRepo } from "@/lib/server/classes/store";
import { schoolAccess } from "@/lib/server/schools/access";
import { AdultShell } from "./adult-shell";
import { OwnerShell } from "./owner-shell";
import { SchoolShell } from "./school-shell";
import { TeacherShell } from "./teacher-shell";

const ACCOUNT: NavEntry = { href: "/account", label: "Account", icon: "User" };
const FAMILY: NavEntry[] = [{ href: "/family", label: "Home", icon: "House", exact: true }, { href: "/family/add", label: "Add a child", icon: "Plus" }, ACCOUNT];

interface Props {
  children: ReactNode;
  areas: Area[];
  adult: Adult;
  account: AccountSummary;
  /** The area they came from (AREA_COOKIE), if they still belong to it. */
  last: string | undefined;
}

/** Round /account, which belongs to no area: the menu they came from, or their first. */
export async function AccountShell({ children, areas, adult, account, last }: Props) {
  const area = areas.find((a) => a.id === last) ?? areas[0];
  if (area?.kind === "school") {
    const access = await schoolAccess(area.id, "admin");
    if (access.ok) return <SchoolShell school={access.school} staff={access.staff} areas={areas}>{children}</SchoolShell>;
  }
  if (area?.kind === "teaching") {
    const access = await teacherAccess();
    const classes = (await classRepo().classesOf(account.profileId)).map(({ id, name }) => ({ id, name }));
    if (access.ok) return <TeacherShell name={adult.name} school={access.teacher.school} areas={areas} ownClasses={access.ownClasses} classes={classes}>{children}</TeacherShell>;
  }
  if (area?.kind === "owner") return <OwnerShell areas={areas} name={adult.name}>{children}</OwnerShell>;
  const [nav, home] = area ? [FAMILY, "/family"] : [[{ href: "/start", label: "Home", icon: "House", exact: true }, ACCOUNT] satisfies NavEntry[], "/start"];
  return (
    <AdultShell nav={nav} tabs={nav.map((n) => ("href" in n ? n.href : ""))} here="family" areas={areas} homeHref={home} accountHref="/account" name={adult.name} place={area ? "Family" : ""}>
      {children}
    </AdultShell>
  );
}
