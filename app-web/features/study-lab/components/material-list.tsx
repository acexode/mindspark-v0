import Link from "next/link";
import type { Route } from "next";
import { FileDoc, FilePdf, FileText, NotePencil, Sparkle, Trash } from "@phosphor-icons/react/dist/ssr";
import { deleteMaterialAction } from "@/features/study-lab/server/actions";
import type { StoredMaterial } from "@/lib/server/materials/store";

const SOURCE: Record<StoredMaterial["source"], { label: string; Icon: typeof FileText; tone: string }> = {
  topic: { label: "Study guide", Icon: Sparkle, tone: "brand" },
  paste: { label: "Pasted notes", Icon: NotePencil, tone: "amber" },
  txt: { label: "Text file", Icon: FileText, tone: "slate" },
  md: { label: "Markdown", Icon: FileText, tone: "slate" },
  docx: { label: "Word", Icon: FileDoc, tone: "blue" },
  pdf: { label: "PDF", Icon: FilePdf, tone: "red" },
};

const added = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(new Date(iso));

function progressOf(material: StoredMaterial) {
  const total = material.questions.length;
  const results = Object.values(material.attempts);
  return { total, answered: results.length, correct: results.filter(Boolean).length };
}

/** Everything the student has added, newest first, with what has been made from each and how practice is going. */
export function MaterialList({ materials }: { materials: StoredMaterial[] }) {
  if (materials.length === 0) {
    return (
      <section className="lab-empty card" aria-labelledby="materials-title">
        <span className="lab-empty__icon" aria-hidden>
          <Sparkle size={30} weight="duotone" />
        </span>
        <h2 id="materials-title" className="heading-3">
          Your study shelf is empty
        </h2>
        <p className="text-secondary">Create a study guide from a topic, or add your own notes above. Everything you make is kept here so you can come back to it.</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="materials-title" className="material-list-section">
      <h2 id="materials-title" className="heading-3">
        Your materials <span className="text-sm text-muted">({materials.length})</span>
      </h2>
      <ul className="material-list">
        {materials.map((material) => {
          const { label, Icon, tone } = SOURCE[material.source];
          const { total, answered, correct } = progressOf(material);
          const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
          return (
            <li key={material.id} className="material-card card" data-tone={tone}>
              <Link href={`/study-lab/${material.id}` as Route} className="material-card__link">
                <span className="material-card__icon" aria-hidden>
                  <Icon size={24} weight="duotone" />
                </span>
                <span className="material-card__body">
                  <span className="material-card__kind text-xs">
                    {label} · added {added(material.createdAt)}
                  </span>
                  <strong className="material-card__title">{material.title}</strong>
                  <span className="material-card__badges">
                    {material.source === "topic" && !material.text && <span className="badge badge--warning">Not written yet</span>}
                    {(material.explanation || (material.source === "topic" && material.text)) && <span className="badge badge--brand">{material.source === "topic" ? "Guide ready" : "Explained"}</span>}
                    {total > 0 && <span className="badge badge--info">{total} questions</span>}
                    {material.source !== "topic" && !material.explanation && total === 0 && <span className="badge">Nothing made yet</span>}
                  </span>
                  {total > 0 && (
                    <span className="material-card__progress" role="img" aria-label={`${answered} of ${total} questions answered, ${correct} right`}>
                      <span className="material-card__bar">
                        <span style={{ width: `${pct}%` }} />
                      </span>
                      <span className="text-xs text-muted">
                        {answered === 0 ? "Not started" : `${correct} of ${answered} right`}
                      </span>
                    </span>
                  )}
                </span>
              </Link>
              <form action={deleteMaterialAction.bind(null, material.id)} className="material-card__delete">
                <button type="submit" className="btn btn--ghost btn--icon btn--sm" aria-label={`Delete ${material.title}`}>
                  <Trash size={18} aria-hidden />
                </button>
              </form>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
