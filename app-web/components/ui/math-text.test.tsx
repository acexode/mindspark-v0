import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MathText } from "@/components/ui/math-text";
import { ContentBlockView } from "@/features/lesson/components/content-block";
import { buildContentIndex } from "@/lib/content/loader";

/**
 * Regression guard: a lesson must never show raw LaTeX or raw markdown.
 * Every block type that can carry `$...$` has to route through MathText.
 */
describe("content blocks render maths rather than leaking LaTeX", () => {
  it("renders maths in a hook block", () => {
    const { container } = render(
      <ContentBlockView block={{ type: "hook", text: "A physicist would write $30\\,\\text{m}$ instead." }} />,
    );
    expect(container.textContent).not.toContain("$30");
    expect(container.querySelector(".katex")).not.toBeNull();
  });

  it("renders maths in worked example step text", () => {
    const { container } = render(
      <ContentBlockView
        block={{
          type: "worked_example",
          title: "Example",
          prompt: "Solve $2x = 8$",
          steps: [{ text: "Divide both sides by $2$" }, { text: "Read off the value of $x$" }],
          answer: "$x = 4$",
        }}
      />,
    );
    expect(container.textContent).not.toMatch(/\$\d/);
    expect(container.querySelectorAll(".katex").length).toBeGreaterThan(2);
  });

  it("renders maths in a callout title and body", () => {
    const { container } = render(
      <ContentBlockView
        block={{ type: "callout", variant: "definition", title: "Value of $g$", text: "Take $g = 10$ m/s²." }} />,
    );
    expect(container.textContent).not.toContain("$g$");
  });

  it("formats markdown emphasis rather than showing the asterisks", () => {
    const { container } = render(
      <ContentBlockView block={{ type: "text", markdown: "A **linear equation** has one unknown." }} />,
    );
    expect(container.textContent).not.toContain("**");
    expect(container.querySelector("strong")?.textContent).toBe("linear equation");
  });

  it("renders markdown headings as real heading elements", () => {
    render(<ContentBlockView block={{ type: "text", markdown: "### Collecting like terms" }} />);
    expect(screen.getByRole("heading", { name: "Collecting like terms" })).toBeInTheDocument();
  });
});

describe("every seeded lesson is free of raw notation leaks", () => {
  const index = buildContentIndex();

  it("has lessons to check", () => {
    expect(index.lessonBySubtopicId.size).toBeGreaterThan(0);
  });

  it("never leaves an unpaired dollar sign in block text", () => {
    const offenders: string[] = [];

    for (const lesson of index.lessonBySubtopicId.values()) {
      for (const block of lesson.blocks) {
        const strings: string[] = [];
        if (block.type === "hook") strings.push(block.text);
        if (block.type === "text") strings.push(block.markdown);
        if (block.type === "callout") strings.push(block.title, block.text);
        if (block.type === "summary") strings.push(...block.points);
        if (block.type === "worked_example") {
          strings.push(block.title, block.prompt, block.answer, ...block.steps.map((s) => s.text));
        }

        for (const value of strings) {
          const dollars = (value.match(/\$/g) ?? []).length;
          if (dollars % 2 !== 0) offenders.push(`${lesson.id}: ${value.slice(0, 60)}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});

describe("MathText delimiters", () => {
  it("renders bracket and paren delimiters as maths, not raw LaTeX", () => {
    const { container } = render(
      <MathText text={String.raw`Use \[\text{Translation} = \frac{a}{b} \times 100\] where \(a\) is in mm.`} />,
    );
    expect(container.querySelectorAll(".katex").length).toBe(2);
    expect(container.textContent).not.toContain(String.raw`\frac`);
  });
  it("leaves an unclosed delimiter as plain text while streaming", () => {
    const { container } = render(<MathText text={String.raw`so \[\frac{a}`} />);
    expect(container.querySelector(".katex")).toBeNull();
  });
});

describe("MathText code blocks", () => {
  it("keeps the lines and indentation of a fenced block, and reads nothing in it as maths or emphasis", () => {
    const { container } = render(
      <MathText text={"What does it print?\n```python\nfor i in range(3):\n    print(i * 2 * $x)\n```\nThe cost is $n^2$."} />,
    );
    expect(container.querySelector(".code-block code")!.textContent).toBe("for i in range(3):\n    print(i * 2 * $x)");
    expect(container.querySelectorAll(".katex").length).toBe(1);
    expect(container.querySelector("em")).toBeNull();
    expect(container.textContent).not.toContain("```");
  });
  it("leaves an unclosed fence as plain text while streaming", () => {
    const { container } = render(<MathText text={"Look:\n```python\nprint(1)"} />);
    expect(container.querySelector(".code-block")).toBeNull();
  });
});

describe("money written with a dollar sign", () => {
  it("is not read as the start and end of a formula", () => {
    const { container } = render(<MathText text={"The price rises from $60 to $90 a barrel, so $x = 1.5 \\times 30$ million."} />);
    expect(container.textContent).toContain("from $60 to $90 a barrel");
    expect(container.querySelectorAll(".katex")).toHaveLength(1);
  });
});
