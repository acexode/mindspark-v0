import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { NotesSheet as NotesSheetData } from "@/lib/content/skills-schema";
import { NotesSheet } from "./notes-sheet";

const sheet: NotesSheetData = {
  title: "Quadratic equations",
  sections: [
    {
      heading: "The formula",
      items: [
        { kind: "math", latex: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}", note: "works for every quadratic" },
        { kind: "point", text: "Put in **a, b and c** with their signs.", emphasis: "circle" },
        { kind: "arrow-note", text: "careful when b is negative!" },
        { kind: "definition", term: "Discriminant", meaning: "$b^2 - 4ac$" },
      ],
    },
  ],
};

describe("NotesSheet", () => {
  it("renders the notes as real, structured text", () => {
    const { container } = render(<NotesSheet sheet={sheet} variant="handwritten" />);
    expect(screen.getByRole("heading", { level: 2, name: /Quadratic equations/ })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: /The formula/ })).toBeTruthy();
    expect(container.querySelector("dfn")?.textContent).toBe("Discriminant");
  });

  it("puts a margin note beside the item before it, labelled for screen readers", () => {
    const { container } = render(<NotesSheet sheet={sheet} variant="handwritten" />);
    const aside = container.querySelector(".ns-aside") as HTMLElement;
    expect(within(aside).getByText(/Margin note/)).toBeTruthy();
    expect(aside.closest(".ns-row")?.querySelector('.ns-point[data-emphasis="circle"]')).not.toBeNull();
  });

  it("keeps pen marks out of the accessibility tree", () => {
    const { container } = render(<NotesSheet sheet={sheet} variant="handwritten" />);
    // KaTeX draws its own SVGs (the root sign); only our pen marks are checked here.
    const marks = container.querySelectorAll('svg[class^="pen-"]');
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) expect(mark.getAttribute("aria-hidden")).toBe("true");
  });

  it("renders the same notes as a clean cheat sheet", () => {
    const { container } = render(<NotesSheet sheet={sheet} variant="cheatsheet" />);
    expect(container.querySelector('.ns-sheet[data-variant="cheatsheet"]')).not.toBeNull();
    expect(container.querySelector(".pen-underline")).toBeNull();
    expect(container.querySelector(".katex")).not.toBeNull();
  });
});
