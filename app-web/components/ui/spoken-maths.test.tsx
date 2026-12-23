import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SpokenMaths } from "./spoken-maths";

describe("SpokenMaths", () => {
  it("gives an option that is only maths a name in words", () => {
    render(<button type="button"><SpokenMaths text="$x^2 + 1$" /></button>);
    expect(screen.getByRole("button", { name: /x squared plus 1/i })).toBeTruthy();
  });

  it("leaves plain text alone", () => {
    const { container } = render(<SpokenMaths text="A living cell" />);
    expect(container.textContent).toBe("A living cell");
    expect(container.querySelector(".sr-only")).toBeNull();
  });
});
