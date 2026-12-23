import { act as settle, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, closeCalculator, openCalculator } from "../store";
import CalculatorPanel from "./calculator-panel";

beforeAll(() => vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} }));
beforeEach(() => {
  act({ do: "clear" });
  act({ do: "forget" });
  act({ do: "mode", mode: "deg" });
  openCalculator();
});
afterEach(() => {
  cleanup();
  settle(closeCalculator);
});
const press = (...names: string[]) => names.forEach((name) => fireEvent.click(screen.getByRole("button", { name })));
const type = (keys: string, on: Element) => [...keys].forEach((key) => fireEvent.keyDown(on, { key }));
const said = () => screen.getByRole("status").textContent;

describe("the calculator panel", () => {
  it("works out a sum from its keys and says the answer", () => {
    render(<CalculatorPanel />);
    press("sine", "3", "0", "Equals");
    expect(said()).toMatch(/equals 0\.5$/);
  });

  it("offers degrees when an angle looks like degrees, and puts the answer right in one tap", () => {
    render(<CalculatorPanel />);
    press("Angles in radians", "sine", "3", "0");
    press("Use degrees");
    press("Equals");
    expect(said()).toMatch(/equals 0\.5$/);
  });

  it("uses the second function once, then goes back", () => {
    render(<CalculatorPanel />);
    press("Second functions", "inverse sine");
    expect(screen.getByRole("button", { name: "sine" })).toBeDefined();
  });

  it("takes numbers typed on the page, but not in a box the student is writing in", () => {
    render(
      <>
        <input aria-label="answer" />
        <CalculatorPanel />
      </>,
    );
    const page = vi.fn();
    window.addEventListener("keydown", page);
    type("7", screen.getByLabelText("answer"));
    expect(page).toHaveBeenCalledTimes(1);
    type("2+3=", document.body);
    expect(page).toHaveBeenCalledTimes(1);
    expect(said()).toMatch(/equals 5$/);
    // Letters answer a question when the calculator is not in use.
    type("b", document.body);
    expect(page).toHaveBeenCalledTimes(2);
    window.removeEventListener("keydown", page);
  });

  it("says in plain words what is wrong", () => {
    render(<CalculatorPanel />);
    type("5/0=", document.body);
    expect(said()).toBe("You can't divide by 0.");
  });
});
