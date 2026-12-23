import { act as settle, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, closeCalculator, openCalculator, setDesk } from "../store";
import CalculatorPanel from "./calculator-panel";

beforeAll(() => vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} }));
beforeEach(() => {
  act({ do: "clear" });
  act({ do: "forget" });
  act({ do: "mode", mode: "deg" });
  setDesk({ mode: "scientific", data: [], fresh: true });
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

  const change = (name: string) => press("Change the mode", name);
  it("changes mode from the menu and keeps the sums", () => {
    render(<CalculatorPanel />);
    type("2+3=", document.body);
    change("Standard");
    expect(screen.getByRole("heading", { name: "Standard" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "sine" })).toBeNull();
    change("Speed");
    type("90", document.body);
    expect(said()).toBe("90 Kilometres per hour is 25 Metres per second");
    change("Scientific");
    expect(said()).toMatch(/equals 5$/);
  });
  it("draws a rule and names its points", () => {
    render(<CalculatorPanel />);
    change("Graphing");
    press("x", "squared", "minus", "4", "Draw and fit the window");
    expect(screen.getByRole("img", { name: /Crosses the x-axis at −2, 2.*Lowest point \(0, −4\)/ })).toBeDefined();
  });
  it("adds numbers to a list and summarises them", () => {
    render(<CalculatorPanel />);
    change("Statistics");
    for (const n of ["2", "4", "9"]) press(n, "Add to the list");
    expect(screen.getByText("Mean").nextSibling?.textContent).toBe("5");
  });
  it("offers only what the exam allows on an exam paper", () => {
    setDesk({ mode: "graph" });
    openCalculator({ exam: true });
    render(<CalculatorPanel />);
    expect(screen.getByRole("heading", { name: "Scientific" })).toBeDefined();
    press("Change the mode");
    const listed = [...document.querySelectorAll(".cal-menu button")].map((b) => b.textContent?.trim());
    expect(listed).toEqual(["Standard", "Scientific"]);
  });

  it("says in plain words what is wrong", () => {
    render(<CalculatorPanel />);
    type("5/0=", document.body);
    expect(said()).toBe("You can't divide by 0.");
  });
});
