import { AdultShell } from "@/components/layout/adult-shell";
import type { NavEntry } from "@/lib/domain/student/navigation";
import { requireAdult } from "@/lib/server/adults/access";
import { areasOf } from "@/lib/server/adults/landing";

export const dynamic = "force-dynamic";

const NAV: NavEntry[] = [
  { href: "/family", label: "Home", icon: "House", exact: true },
  { href: "/family/add", label: "Add a child", icon: "Plus" },
  { href: "/account", label: "Account", icon: "User" },
];

/** The frame only. A child's page asks `requireParentOf` itself. */
export default async function FamilyLayout({ children }: { children: React.ReactNode }) {
  const { adult, account } = await requireAdult();
  return (
    <AdultShell nav={NAV} tabs={["/family", "/family/add", "/account"]} here="family" areas={await areasOf(account)} homeHref="/family" accountHref="/account" name={adult.name} place="Family">
      {children}
    </AdultShell>
  );
}
