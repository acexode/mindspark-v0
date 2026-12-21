import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TutorReply } from "./tutor-reply";

describe("TutorReply", () => {
  it("renders lists and headings with maths and escapes any HTML from the model", () => {
    const html = renderToStaticMarkup(createElement(TutorReply, { text: "## Why\n- <script>alert(1)</script>\n- **Area** is $\\pi r^2$\n\n3. last" }));
    expect(html).toContain('<h4 class="tutor-md__h is-h2">');
    expect(html).toContain("<ul><li>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("<strong>Area</strong>");
    expect(html).toContain('data-tex="\\pi r^2"');
    expect(html).toContain('<ol start="3">');
  });

  it("renders a plain reply exactly as MathText did", () => {
    expect(renderToStaticMarkup(createElement(TutorReply, { text: "Hi\nthere" }))).toBe("<span>Hi<br />there</span>");
  });
});
