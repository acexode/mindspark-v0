import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { vivaKind } from "@/lib/domain/viva/kinds";
import { personaView, toSessionView } from "@/lib/domain/viva/view";
import { vivaAccess } from "@/lib/server/viva/access";
import { vivaEngineNow } from "@/lib/server/viva/models";
import { getVivaSession } from "@/lib/server/viva/store";
import { VivaRoom } from "@/features/viva/components/viva-room";

export const metadata: Metadata = { title: "Viva — Mindspark" };

export default async function VivaSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await vivaAccess();
  if (!access.ok) redirect("/onboarding");
  const session = await getVivaSession(access.profileId, (await params).id);
  const kind = session && vivaKind(session.kind);
  if (!session || !kind) notFound();
  // Only a session waiting to start needs to know which model is available now.
  const now = session.status === "ready" || (session.status === "finished" && !session.report) ? await vivaEngineNow() : { engine: session.engine ?? null, limited: null };

  return (
    <section className="page viva-page viva-session" data-status={session.status}>
      <Link href="/viva" className="viva-back viva-noprint">
        <ArrowLeft size={16} aria-hidden /> All sessions
      </Link>
      <VivaRoom
        initial={toSessionView(session)}
        panel={kind.panel.map(personaView)}
        level={kind.level}
        source={{ kind: session.source.kind, fileName: session.source.fileName, truncated: session.source.truncated, sectionCount: session.sections.filter((s) => s.askable).length }}
        engineNow={now.engine}
        limitedNow={now.limited}
        lengthLabel={kind.source === "topic" ? "A talk, then questions on it" : `${kind.questions[session.settings.length]} main questions, with follow-ups`}
      />
    </section>
  );
}
