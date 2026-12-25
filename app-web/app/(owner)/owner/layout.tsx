import { OwnerShell } from "@/components/layout/owner-shell";
import { requireAdult, requireOwner } from "@/lib/server/adults/access";
import { areasOf } from "@/lib/server/adults/landing";

export const dynamic = "force-dynamic";

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const owner = await requireOwner();
  const { account } = await requireAdult();
  return (
    <OwnerShell areas={await areasOf(account)} name={owner.name}>
      {children}
    </OwnerShell>
  );
}
