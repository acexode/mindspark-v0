import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { LimitNotice } from "@/components/ui/limit-notice";
import { curriculumOf } from "@/lib/domain/student/curriculum";
import { approxMinutes, kindsFor, vivaKind } from "@/lib/domain/viva/kinds";
import { personaView } from "@/lib/domain/viva/view";
import { textMayLeaveThisLaptop } from "@/lib/server/materials/access";
import { vivaAccess } from "@/lib/server/viva/access";
import { vivaEngineNow } from "@/lib/server/viva/models";
import { courseOptions } from "@/lib/server/viva/source";
import { KIND_ICONS } from "@/features/viva/components/kind-icons";
import { PanelMark } from "@/features/viva/components/panel-mark";
import { SetupForm } from "@/features/viva/components/setup-form";

export const metadata: Metadata = { title: "Set up your session — Mindspark" };

export default async function NewVivaPage({ params }: { params: Promise<{ kind: string }> }) {
  const access = await vivaAccess();
  if (!access.ok) redirect("/onboarding");
  const kind = vivaKind((await params).kind);
  if (!kind || !kindsFor(access.profile.educationLevel, curriculumOf(access.profile)).includes(kind)) notFound();
  const [{ engine, limited }, online] = await Promise.all([vivaEngineNow(), textMayLeaveThisLaptop()]);
  const Icon = KIND_ICONS[kind.id];

  return (
    <section className="page viva-page viva-setup">
      <Link href="/viva" className="viva-back">
        <ArrowLeft size={16} aria-hidden /> All sessions
      </Link>
      <header className="viva-setup__head">
        <span className="viva-setup__icon" aria-hidden>
          <Icon size={30} weight="duotone" />
        </span>
        <div>
          <span className="eyebrow">Set up · about {approxMinutes(kind)} minutes</span>
          <h1>{kind.title}</h1>
          <p>{kind.blurb}</p>
        </div>
      </header>

      <div className="viva-setup__layout">
        <SetupForm
          kind={{ id: kind.id, source: kind.source, sourceLabel: kind.sourceLabel, level: kind.level, questions: kind.questions }}
          engine={engine}
          sendsOnline={online}
          courses={kind.source === "course" ? courseOptions(access.profile) : []}
        />
        <aside className="viva-setup__panel" aria-labelledby="viva-panel-title">
          <h2 id="viva-panel-title" className="viva-setup__panel-title">
            Your panel
          </h2>
          <ul className="viva-panel-list">
            {kind.panel.map((id, seat) => {
              const p = personaView(id);
              return (
                <li key={id} className="viva-panel-list__item">
                  <PanelMark id={id} seat={seat} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p.role}</small>
                    <span className="viva-listens">Listens for {p.listensFor.join(", ").toLowerCase()}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          {limited && <LimitNotice kind={limited} surface="viva" />}
        </aside>
      </div>
    </section>
  );
}
