import { Buildings, ChalkboardTeacher, ChatsCircle, ClockCounterClockwise, DownloadSimple, EnvelopeSimple, Eye, Heart, IdentificationCard, LinkSimple, LockSimple, MapPin, Prohibit, ShieldCheck, Tray, UsersThree, ArrowsClockwise } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { FilledNotice } from "@/lib/domain/privacy/notice";

/** An icon per section id; a section the notice adds later simply gets the default. */
const ICONS: Record<string, Icon> = {
  "what-we-keep": Tray,
  why: Heart,
  never: Prohibit,
  classes: ChalkboardTeacher,
  "classes-private": LockSimple,
  schools: Buildings,
  "parents-linked": LinkSimple,
  adults: IdentificationCard,
  ai: ChatsCircle,
  where: MapPin,
  "how-long": ClockCounterClockwise,
  "your-choices": DownloadSimple,
  parents: UsersThree,
  changes: ArrowsClockwise,
};
const SUMMARY_ICONS: Icon[] = [Eye, ShieldCheck, DownloadSimple];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatVersion(version: string): string {
  return new Date(`${version}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** The privacy notice, filled for this deployment. Words come from content/legal/privacy-notice.json. */
export function NoticeView({ notice }: { notice: FilledNotice }) {
  return (
    <article className="pv-notice" aria-labelledby="pv-title">
      <header className="pv-notice__head">
        <p className="eyebrow">Privacy notice</p>
        <h1 id="pv-title">{notice.title}</h1>
        <p className="pv-notice__lede">{notice.lede}</p>
        <p className="pv-notice__version text-sm text-muted">Last changed {formatVersion(notice.version)}</p>
      </header>

      <section className="pv-summary" aria-labelledby="pv-summary-title">
        <h2 id="pv-summary-title" className="pv-summary__title">
          In short
        </h2>
        <ul>
          {notice.summary.map((line, i) => {
            const SummaryIcon = SUMMARY_ICONS[i] ?? ShieldCheck;
            return (
              <li key={line}>
                <span className="pv-summary__icon" aria-hidden>
                  <SummaryIcon size={20} weight="duotone" />
                </span>
                <MathText text={line} />
              </li>
            );
          })}
        </ul>
      </section>

      <div className="pv-layout">
        <nav className="pv-toc" aria-label="On this page">
          <p className="pv-toc__title">On this page</p>
          <ol>
            {notice.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.heading}</a>
              </li>
            ))}
            <li>
              <a href="#contact">{notice.contactHeading}</a>
            </li>
          </ol>
        </nav>

        <div className="pv-sections">
          {notice.sections.map((section) => {
            const SectionIcon = ICONS[section.id] ?? ShieldCheck;
            return (
              <section key={section.id} id={section.id} className={`pv-section${section.id === "parents" ? " pv-section--parents" : ""}`} aria-labelledby={`${section.id}-title`}>
                <h2 id={`${section.id}-title`}>
                  <span className="pv-section__icon" aria-hidden>
                    <SectionIcon size={20} weight="duotone" />
                  </span>
                  {section.heading}
                </h2>
                {section.body?.map((paragraph) => (
                  <p key={paragraph}>
                    <MathText text={paragraph} />
                  </p>
                ))}
                {section.items && (
                  <ul>
                    {section.items.map((item) => (
                      <li key={item}>
                        <MathText text={item} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}

          <section id="contact" className="pv-section pv-contact" aria-labelledby="contact-title">
            <h2 id="contact-title">
              <span className="pv-section__icon" aria-hidden>
                <EnvelopeSimple size={20} weight="duotone" />
              </span>
              {notice.contactHeading}
            </h2>
            <p>
              {notice.contactParts && EMAIL.test(notice.contactParts.contact) ? (
                <>
                  {notice.contactParts.before}
                  <a href={`mailto:${notice.contactParts.contact}`}>{notice.contactParts.contact}</a>
                  {notice.contactParts.after}
                </>
              ) : (
                notice.contactLine
              )}
            </p>
          </section>
        </div>
      </div>
    </article>
  );
}
