import Link from "next/link";
import type { Route } from "next";
import { FileText, Trash } from "@phosphor-icons/react/dist/ssr";
import { deleteMaterialAction } from "@/features/study-lab/server/actions";
import type { StoredMaterial } from "@/lib/server/materials/store";

const SOURCE_LABEL: Record<StoredMaterial["source"], string> = { paste: "Pasted", txt: "Text file", md: "Markdown", docx: "Word", pdf: "PDF" };

const added = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(new Date(iso));

/** Everything the student has added, newest first, with what has been made from each. */
export function MaterialList({ materials }: { materials: StoredMaterial[] }) {
  if (materials.length === 0) return null;
  return (
    <section aria-labelledby="materials-title" className="material-list-section">
      <h2 id="materials-title" className="heading-3">
        Your materials <span className="text-sm text-muted">({materials.length})</span>
      </h2>
      <ul className="material-list">
        {materials.map((material) => (
          <li key={material.id} className="card material-card">
            <Link href={`/study-lab/${material.id}` as Route} className="material-card__link">
              <span className="material-card__icon" aria-hidden>
                <FileText size={22} />
              </span>
              <span className="material-card__body">
                <strong>{material.title}</strong>
                <span className="text-xs text-muted">
                  {SOURCE_LABEL[material.source]} · {material.totalChars.toLocaleString("en")} characters · added {added(material.createdAt)}
                </span>
                <span className="material-card__badges">
                  {material.explanation && <span className="badge badge--brand">Explained</span>}
                  {material.questions.length > 0 && <span className="badge badge--info">{material.questions.length} questions</span>}
                  {!material.explanation && material.questions.length === 0 && <span className="badge">Nothing made yet</span>}
                </span>
              </span>
            </Link>
            <form action={deleteMaterialAction.bind(null, material.id)}>
              <button type="submit" className="btn btn--ghost btn--icon btn--sm" aria-label={`Delete ${material.title}`}>
                <Trash size={18} aria-hidden />
              </button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
