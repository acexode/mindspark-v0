import { MathText } from "@/components/ui/math-text";

const PART_HEADING = /^Part \d+ of \d+$/;
const HEADING = /^#{1,3}\s+(.+)$/;
const BULLET = /^\s*[-*•]\s+/;

type Segment = { kind: "part"; text: string } | { kind: "heading"; text: string } | { kind: "list"; items: string[] } | { kind: "paragraph"; text: string };

/**
 * Reads the model's text line by line, so a sentence followed straight away by bullets still becomes a paragraph and a
 * list. "Part n of m" lines become headings. Anything unrecognised is plain text, because models drift.
 */
export function segmentExplanation(text: string): Segment[] {
  const segments: Segment[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) segments.push({ kind: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
  };

  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
    } else if (PART_HEADING.test(line)) {
      flush();
      segments.push({ kind: "part", text: line });
    } else if (HEADING.test(line)) {
      flush();
      segments.push({ kind: "heading", text: line.replace(HEADING, "$1").replace(/\*+/g, "").trim() });
    } else if (BULLET.test(line)) {
      flush();
      const item = line.replace(BULLET, "");
      const last = segments[segments.length - 1];
      if (last?.kind === "list") last.items.push(item);
      else segments.push({ kind: "list", items: [item] });
    } else {
      paragraph.push(line);
    }
  }
  flush();
  return segments;
}

/** Renders the explanation: headings, paragraphs and bullet lists, with $...$ typeset as maths. */
export function ExplanationView({ text }: { text: string }) {
  return (
    <div className="explanation">
      {segmentExplanation(text).map((segment, i) => {
        if (segment.kind === "part") {
          return (
            <h3 key={i} className="explanation__part">
              {segment.text}
            </h3>
          );
        }
        if (segment.kind === "heading") {
          return (
            <h3 key={i} className="explanation__heading">
              {segment.text}
            </h3>
          );
        }
        if (segment.kind === "list") {
          return (
            <ul key={i}>
              {segment.items.map((item, j) => (
                <li key={j}>
                  <MathText text={item} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            <MathText text={segment.text} />
          </p>
        );
      })}
    </div>
  );
}
