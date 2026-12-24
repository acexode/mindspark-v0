import { cookies } from "next/headers";
import { AccountShell } from "@/components/layout/account-shell";
import { AREA_COOKIE } from "@/lib/domain/adults/area";
import { requireAdult } from "@/lib/server/adults/access";
import { areasOf } from "@/lib/server/adults/landing";

export const dynamic = "force-dynamic";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const { adult, account } = await requireAdult();
  const last = (await cookies()).get(AREA_COOKIE)?.value;
  return (
    <AccountShell areas={await areasOf(account)} adult={adult} account={account} last={last}>
      {children}
    </AccountShell>
  );
}
