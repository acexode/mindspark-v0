import { BookOpenText, CalendarBlank, CheckSquareOffset, Exam, Notebook } from "@phosphor-icons/react";
import { classLevelName } from "@/lib/domain/classes/labels";
import type { PreviewView } from "@/lib/domain/portable/restore-plan";

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });

/** A yyyy-mm-dd day or an ISO time, as "3 December 2026". */
export function formatDay(value: string): string {
  const date = new Date(value.length === 10 ? `${value}T12:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? value : DAY.format(date);
}

const word = (n: number, one: string, many: string) => (n === 1 ? one : many);

function studied(preview: PreviewView): string {
  if (!preview.firstDay || !preview.lastDay) return "No study days recorded yet";
  if (preview.firstDay === preview.lastDay) return `Studied on ${formatDay(preview.firstDay)}`;
  return `Studied from ${formatDay(preview.firstDay)} to ${formatDay(preview.lastDay)}`;
}

/** What will come in: who, at what level, and how much, so the student recognises their own record before saying yes. */
export function ImportPreview({ preview }: { preview: PreviewView }) {
  const level = preview.educationLevel === "undergraduate" ? `University · ${classLevelName(preview.classLevel)}` : `Secondary school · ${classLevelName(preview.classLevel)}`;
  const stats = [
    { icon: CheckSquareOffset, value: preview.answers, label: word(preview.answers, "answer", "answers") },
    { icon: BookOpenText, value: preview.lessons, label: word(preview.lessons, "lesson opened", "lessons opened") },
    { icon: Exam, value: preview.exams, label: word(preview.exams, "practice paper", "practice papers") },
    { icon: Notebook, value: preview.materials, label: word(preview.materials, "study lab note", "study lab notes") },
  ];

  return (
    <div className="import-preview">
      <div className="import-preview__who">
        <span className="avatar import-preview__avatar" aria-hidden>
          {(preview.name.trim()[0] ?? "S").toUpperCase()}
        </span>
        <div>
          <p className="import-preview__name">{preview.name || "Student"}</p>
          <p className="text-sm text-muted">{level}</p>
        </div>
      </div>
      {preview.subjects.length > 0 && (
        <ul className="import-preview__subjects" aria-label="Subjects">
          {preview.subjects.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      )}
      <dl className="import-preview__stats">
        {stats.map(({ icon: Icon, value, label }) => (
          <div key={label}>
            <Icon size={20} aria-hidden />
            <dt>{label}</dt>
            <dd className="text-num">{value.toLocaleString("en-GB")}</dd>
          </div>
        ))}
      </dl>
      <p className="import-preview__dates text-sm">
        <CalendarBlank size={16} aria-hidden /> {studied(preview)}. File made on {formatDay(preview.exportedAt)}.
      </p>
    </div>
  );
}
