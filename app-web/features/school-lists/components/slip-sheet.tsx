import { memo } from "react";
import { QrCode } from "@/components/ui/qr-code";
import { invitePath } from "@/lib/domain/invites/invite";
import { showInviteCode } from "@/lib/domain/schools/codes";
import type { Slip } from "@/lib/server/school-lists/slips";

interface Props {
  slips: readonly Slip[];
  school: string;
  site: string | null;
}

const EACH = 8;
/** Read out and typed by hand, so without the part a browser adds itself. */
const shortSite = (site: string) => site.replace(/^https?:\/\//, "");

/** Eight to an A4 page, to cut along the lines. Plain ink on white in every theme: it is a picture of the paper. */
export function SlipSheet({ slips, school, site }: Props) {
  const pages = Array.from({ length: Math.ceil(slips.length / EACH) }, (_, i) => slips.slice(i * EACH, i * EACH + EACH));
  return (
    <div className="slips">
      {pages.map((page, i) => (
        <div className="slips__page" key={page[0]!.studentId} role="group" aria-label={`Page ${i + 1} of ${pages.length}`}>
          {page.map((slip) => (
            <OneSlip key={slip.studentId} slip={slip} school={school} site={site} />
          ))}
        </div>
      ))}
    </div>
  );
}

const OneSlip = memo(function OneSlip({ slip, school, site }: { slip: Slip; school: string; site: string | null }) {
  const link = (kind: "school" | "family", code: string) => (site ? `${site}${invitePath({ kind, code })}` : null);
  const own = link("school", slip.linkCode);
  const parent = link("family", slip.parentCode);
  return (
    <article className="slip" aria-label={slip.name}>
      <div className="slip__student">
        <header>
          <h3>{slip.name}</h3>
          <p>
            {slip.className}, {school}
          </p>
        </header>
        <dl>
          <div>
            <dt>Go to</dt>
            <dd>{site ? shortSite(site) : "the address your teacher gives you"}</dd>
          </div>
          <div>
            <dt>Username</dt>
            <dd className="slip__key" data-long={slip.username.length > 20 || undefined}>
              {slip.username}
            </dd>
          </div>
          <div>
            <dt>Password</dt>
            <dd className="slip__key">{slip.password}</dd>
          </div>
        </dl>
        <p className="slip__note">Works once. Then you choose your own.</p>
        <div className="slip__own">
          {own && <QrCode text={own} label="Code for a student who already uses Mindspark" />}
          <p>
            <b>Already use Mindspark?</b> Keep your own account. Log in to it, then scan this or enter the code under Classes.
            <span>{showInviteCode(slip.linkCode)}</span>
          </p>
        </div>
      </div>
      <div className="slip__parent">
        <p>
          <b>For a parent or guardian of {slip.name}</b>
        </p>
        {parent && <QrCode text={parent} label="Code for a parent" />}
        <span>{showInviteCode(slip.parentCode)}</span>
        <p>
          Scan this to follow how they are doing
          {site && (
            <>
              , or go to {shortSite(site)}
              <wbr />
              /invited/family
            </>
          )}
          .
        </p>
      </div>
    </article>
  );
});
