import Link from "next/link";
import { Printer } from "@phosphor-icons/react/dist/ssr";
import { PublicFrame } from "@/features/privacy/components/public-frame";
import { Addresses } from "@/features/school-server/components/addresses";
import { Copies } from "@/features/school-server/components/copies";
import { ThisComputer } from "@/features/school-server/components/this-computer";
import { QrCode } from "@/components/ui/qr-code";
import { plural } from "@/lib/domain/classes/labels";
import { addressUrl, spoken } from "@/lib/domain/school-server/address";
import { usingWords } from "@/lib/domain/school-server/words";
import { requireServer } from "@/lib/server/hub/access";
import { copiesDir } from "@/lib/server/hub/copies/files";
import { otherDrives, serverFacts } from "@/lib/server/hub/facts";
import { serverPort } from "@/lib/server/hub/network";

export const metadata = { title: "The school's server — Mindspark" };

export default async function ServerPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { school, admin } = await requireServer();
  const [facts, port, isNew] = [await serverFacts(), await serverPort(), (await searchParams).new === "1"];
  const url = facts.address && addressUrl(facts.address.address, port);
  return (
    <div data-level="school" className="srv">
      <PublicFrame
        homeHref={admin ? `/school/${school.id}` : "/server"}
        action={
          <Link href={admin ? `/school/${school.id}` : "/login"} className="btn btn--ghost btn--sm">
            {admin ? "Go to the school" : "Log in"}
          </Link>
        }
      >
        <header className="srv-head">
          <h1>{school.name}&apos;s server</h1>
          {isNew ? (
            <p>
              The school is ready. Print the sheet below for the wall, then <Link href={`/school/${school.id}`}>add your classes, staff and students</Link>.
            </p>
          ) : (
            <p>Leave this computer on while the school is using Mindspark.</p>
          )}
        </header>

        <section className="srv-address" aria-labelledby="srv-address-title">
          {url ? (
            <>
              <div className="srv-address__say">
                <h2 id="srv-address-title">On the school&apos;s Wi-Fi, open</h2>
                <p className="srv-address__big" data-long={spoken(url).length > 13 || undefined}>
                  {spoken(url)}
                </p>
                <p className="srv-address__how">Type it at the top of the browser, where web addresses go, or point the phone&apos;s camera at the code.</p>
                <Link href="/server/poster" className="btn srv-address__print">
                  <Printer size={20} aria-hidden /> Print a sheet for the wall
                </Link>
              </div>
              <QrCode text={url} label={`QR code for ${url}`} className="srv-address__qr" />
            </>
          ) : (
            <div className="srv-address__say">
              <h2 id="srv-address-title">This computer isn&apos;t on a network</h2>
              <p className="srv-address__how">Plug it into the school&apos;s router with a cable, or connect it to the school&apos;s Wi-Fi. Then reload this page and the address will be here.</p>
            </div>
          )}
          <p className="srv-address__now" data-any={facts.using > 0 || undefined}>
            <b>{usingWords(facts.using)}</b>
            <span>
              {plural(facts.students, "student")} and {plural(facts.adults, "adult")} have an account here
            </span>
          </p>
        </section>

        {facts.addresses.length > 1 && facts.address && <Addresses addresses={facts.addresses} chosen={facts.address.address} port={port} admin={admin} />}

        <div className="srv-two">
          <Copies copies={facts.copies} admin={admin} folder={admin ? copiesDir() : null} drives={admin ? await otherDrives() : []} now={Date.now()} />
          <ThisComputer facts={facts} />
        </div>
        {!admin && <p className="srv-foot">To choose where copies go, or to put a password on them, log in as the school&apos;s administrator.</p>}
      </PublicFrame>
    </div>
  );
}
