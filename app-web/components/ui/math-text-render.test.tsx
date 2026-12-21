import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MathText, renderMathText } from "@/components/ui/math-text";

describe("MathText: emphasis and maths together, as tutor replies write them", () => {
  it("bolds text that contains a formula", () => {
    const { container } = render(<MathText text={"3. **Solve for $x$**: divide by 3."} />);
    expect(container.textContent).not.toContain("**");
    const strong = container.querySelector("strong");
    expect(strong?.querySelector(".katex")).not.toBeNull();
    expect(strong?.textContent).toContain("Solve for");
  });

  it("keeps data-tex on each formula for the selection menu", () => {
    const { container } = render(<MathText text={"Take $g = 10$ and $$x^2$$"} />);
    expect([...container.querySelectorAll("[data-tex]")].map((el) => el.getAttribute("data-tex"))).toEqual(["g = 10", "x^2"]);
  });

  it("adds no empty lines around a displayed formula", () => {
    const html = renderMathText("Align the equations:\n\n$$2x + y = 11$$\n\nThis simplifies to:");
    expect(html).not.toMatch(/<br \/>\s*<span class="math-block"/);
    expect(html).not.toMatch(/math-block"[\s\S]*?<\/span><\/span><br \/>/);
    expect(html).toContain("Align the equations:");
  });

  it("keeps ordinary line breaks and does not treat * inside maths as emphasis", () => {
    const html = renderMathText("Line one\nLine two with $a * b * c$");
    expect(html).toContain("<br />");
    expect(html).not.toContain("<em>");
  });

  it("escapes HTML in text and in data-tex", () => {
    const html = renderMathText('<script>x</script> $a<b$');
    expect(html).not.toContain("<script>");
    expect(html).toContain('data-tex="a&lt;b"');
  });
});
