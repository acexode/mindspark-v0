import { MathText } from "@/components/ui/math-text";
import type { NotesItem, NotesSheet as NotesSheetData } from "@/lib/content/skills-schema";
import { PenArrow, PenBox, PenLoop, PenUnderline } from "./pen-marks";

export type NotesVariant = "handwritten" | "cheatsheet";

interface NotesSheetProps {
  sheet: NotesSheetData;
  variant: NotesVariant;
  /** Small line at the top of the page, e.g. "SS2 Mathematics · Algebra". */
  context?: string;
}

/**
 * A notes sheet. The handwritten variant is a page from a top student's
 * notebook; the cheat sheet is the same content set tight and clean. Both are
 * real text (pen marks are decorative SVG), so screen readers, search and
 * print get the words, not a picture of them.
 */
export function NotesSheet({ sheet, variant, context }: NotesSheetProps) {
  return (
    <article className="ns-sheet" data-variant={variant} aria-labelledby="ns-title">
      <header className="ns-head">
        {context && <p className="ns-context">{context}</p>}
        <h2 className="ns-title" id="ns-title">
          <span className="ns-title__text">
            {sheet.title}
            {variant === "handwritten" && <PenUnderline double />}
          </span>
        </h2>
      </header>

      {sheet.sections.map((section, s) => (
        <section key={s} className="ns-section" aria-labelledby={`ns-s${s}`}>
          <h3 className="ns-heading" id={`ns-s${s}`}>
            <span className="ns-heading__text">
              <span className="ns-heading__num">{s + 1}.</span> {section.heading}
              {variant === "handwritten" && <PenUnderline />}
            </span>
          </h3>
          {groupWithMarginNotes(section.items).map((row, r) => (
            <div key={r} className="ns-row">
              <div className="ns-main">
                <NotesItemView item={row.item} />
              </div>
              {row.notes.length > 0 && (
                <aside className="ns-aside">
                  {row.notes.map((note, n) => (
                    <p key={n} className="ns-arrow" style={{ ["--tilt" as string]: `${n % 2 === 0 ? -2.5 : 1.8}deg` }}>
                      <PenArrow />
                      <span className="sr-only">Margin note: </span>
                      <MathText text={note} />
                    </p>
                  ))}
                </aside>
              )}
            </div>
          ))}
        </section>
      ))}
    </article>
  );
}

type MainItem = Exclude<NotesItem, { kind: "arrow-note" }>;

/** Margin notes sit beside the item they follow, so each row is an item plus its notes. */
function groupWithMarginNotes(items: NotesItem[]): Array<{ item: MainItem; notes: string[] }> {
  const rows: Array<{ item: MainItem; notes: string[] }> = [];
  for (const item of items) {
    if (item.kind === "arrow-note") {
      rows[rows.length - 1]?.notes.push(item.text);
    } else {
      rows.push({ item, notes: [] });
    }
  }
  return rows;
}

function NotesItemView({ item }: { item: MainItem }) {
  switch (item.kind) {
    case "definition":
      return (
        <p className="ns-def">
          <dfn className="ns-def__term">
            <MathText text={item.term} />
          </dfn>
          <span className="ns-def__eq" aria-hidden>
            {" "}
            ={" "}
          </span>
          <span className="sr-only">: </span>
          <MathText text={item.meaning} />
        </p>
      );

    case "point":
      return (
        <p className="ns-point" data-emphasis={item.emphasis}>
          <span className="ns-point__text">
            <MathText text={item.text} />
            {item.emphasis === "circle" && <PenLoop />}
          </span>
        </p>
      );

    case "math":
      return (
        <div className="ns-math">
          <div className="ns-box">
            {/* Inline maths in display style: KaTeX can then break a long chain after = or ⇒ on a phone. */}
            <MathText text={`$\\displaystyle ${item.latex}$`} />
            <PenBox />
          </div>
          {item.note && (
            <p className="ns-math__note">
              <MathText text={item.note} />
            </p>
          )}
        </div>
      );

    case "figure":
      return (
        <figure className="ns-figure">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.figureId} alt="" loading="lazy" />
          <figcaption>
            <MathText text={item.caption} />
          </figcaption>
        </figure>
      );
  }
}
