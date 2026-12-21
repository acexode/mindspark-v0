import { MathText } from "@/components/ui/math-text";
import { hasBlocks, replyBlocks } from "@/lib/domain/tutor/reply-blocks";

/**
 * A tutor reply with the model's headings and lists shown as such. Every piece of text still goes through MathText,
 * which escapes it and renders bold, italics, code and maths (with `data-tex`); no HTML from the model is used.
 * Lesson content does not use this: lessons have their own blocks.
 */
export function TutorReply({ text }: { text: string }) {
  const blocks = replyBlocks(text);
  if (!hasBlocks(blocks)) return <MathText text={text} />;
  return (
    <div className="tutor-md">
      {blocks.map((block, i) => {
        if (block.kind === "heading") {
          const Tag = block.level === 3 ? "h5" : "h4";
          return (
            <Tag key={i} className={`tutor-md__h is-h${block.level}`}>
              <MathText text={block.text} />
            </Tag>
          );
        }
        if (block.kind === "list") {
          const items = block.items.map((item, j) => (
            <li key={j}>
              <MathText text={item} />
            </li>
          ));
          return block.ordered ? (
            <ol key={i} start={block.start === 1 ? undefined : block.start}>
              {items}
            </ol>
          ) : (
            <ul key={i}>{items}</ul>
          );
        }
        return (
          <p key={i}>
            <MathText text={block.text} />
          </p>
        );
      })}
    </div>
  );
}
