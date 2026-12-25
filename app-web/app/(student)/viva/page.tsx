import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { LimitNotice } from "@/components/ui/limit-notice";
import { curriculumOf } from "@/lib/domain/student/curriculum";
import { approxMinutes, kindsFor } from "@/lib/domain/viva/kinds";
import { PERSONAS } from "@/lib/domain/viva/personas";
import { vivaAccess } from "@/lib/server/viva/access";
import { vivaEngineNow } from "@/lib/server/viva/models";
import { listVivaSessions } from "@/lib/server/viva/store";
import { KIND_ICONS } from "@/features/viva/components/kind-icons";
import { ModelStatus } from "@/features/viva/components/model-status";
import { PanelMark } from "@/features/viva/components/panel-mark";
import { SessionList } from "@/features/viva/components/session-list";

export const metadata: Metadata = { title: "Viva and interviews — Mindspark" };

export default async function VivaPage() {
  const access = await vivaAccess();
  if (!access.ok) redirect("/onboarding");
  const university = access.profile.educationLevel === "undergraduate";
  const kinds = kindsFor(access.profile.educationLevel, curriculumOf(access.profile));
  const [sessions, { engine, limited }] = await Promise.all([listVivaSessions(access.profileId), vivaEngineNow()]);
  const heroPanel = kinds[0].panel;

  return (
    <section className="page viva-page">
      <header className="viva-hero">
        <div className="viva-hero__text">
          <span className="viva-hero__eyebrow">{university ? "Viva and interviews" : "Interview practice"}</span>
          <h1>{university ? "Face the panel here first, before the real one." : "Practise your interview with a friendly panel."}</h1>
          <p>
            {university
              ? "Bring your project report, proposal or CV, or pick a course. A panel of examiners reads it and questions you on it, presses on your answers, then tells you what to fix."
              : `Tell the panel about yourself${kinds.some((k) => k.source === "topic") ? ", bring your project, or speak on a topic" : " or bring your project"}. The examiners ask kind questions, follow up on what you say, then show you how to do even better.`}
          </p>
        </div>
        <div className="viva-hero__table" aria-hidden>
          {heroPanel.map((id, seat) => (
            <span key={id} className="viva-hero__seat">
              <PanelMark id={id} seat={seat} size="lg" />
              <small>{PERSONAS[id].role}</small>
            </span>
          ))}
        </div>
      </header>

      {limited ? <LimitNotice kind={limited} surface="viva" /> : <ModelStatus engine={engine} />}

      <section aria-labelledby="viva-kinds-title" className="viva-kinds-section">
        <div className="viva-section-head">
          <h2 id="viva-kinds-title" className="heading-3">
            Choose a session
          </h2>
          <p className="text-sm text-muted">{university ? "Typed answers. Turn on a timer per answer if you want the pressure." : "Typed answers, shorter sessions. Take your time."}</p>
        </div>
        <ul className="viva-kinds">
          {kinds.map((kind) => {
            const Icon = KIND_ICONS[kind.id];
            return (
              <li key={kind.id}>
                <Link className="viva-kind" href={`/viva/new/${kind.id}` as Route}>
                  <span className="viva-kind__icon" aria-hidden>
                    <Icon size={26} weight="duotone" />
                  </span>
                  <span className="viva-kind__title">{kind.title}</span>
                  <span className="viva-kind__blurb">{kind.blurb}</span>
                  <span className="viva-kind__foot">
                    <span className="viva-kind__panel" aria-label={`${kind.panel.length} examiners`}>
                      {kind.panel.map((id, seat) => (
                        <PanelMark key={id} id={id} seat={seat} size="sm" />
                      ))}
                    </span>
                    <span className="viva-kind__meta">About {approxMinutes(kind)} min</span>
                    <ArrowRight size={18} className="viva-kind__go" aria-hidden />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <SessionList sessions={sessions} />
    </section>
  );
}
