import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { Poster } from "@/features/school-server/components/poster";
import { addressUrl } from "@/lib/domain/school-server/address";
import { requireServer } from "@/lib/server/hub/access";
import { serverFacts } from "@/lib/server/hub/facts";
import { serverPort } from "@/lib/server/hub/network";

export const metadata = { title: "A sheet for the wall — Mindspark" };

export default async function PosterPage() {
  const { school } = await requireServer();
  const { address } = await serverFacts();
  if (!address) redirect("/server");
  return (
    <div data-level="school" className="srv">
      <PublicFrame
        homeHref="/server"
        action={
          <Link href="/server" className="btn btn--ghost btn--sm">
            Back to the server
          </Link>
        }
      >
        <Poster school={school.name} logo={school.logo} url={addressUrl(address.address, await serverPort())} />
      </PublicFrame>
    </div>
  );
}
