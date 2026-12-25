import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toPublicPaperQuestion } from "@/lib/content/paper-question-schema";
import { earnedOf, toggled } from "@/lib/domain/igcse/ticks";
import { sampleQuestion } from "@/tests/helpers/igcse-questions";
import { MarkedQuestion } from "./marked-question";
import { checkAnswers } from "./paper-check";
import { QuestionForm } from "./question-form";

const question = toPublicPaperQuestion(sampleQuestion("number.surds", "w01"));
const box = (label: string) => `${question.id}/${label}/0`;

afterEach(cleanup);

function Form() {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  return <QuestionForm question={question} answers={answers} onChange={(key, text) => setAnswers((cur) => ({ ...cur, [key]: text }))} />;
}

describe("answering a question", () => {
  it("reads typed maths back, and puts a sign in at the cursor", async () => {
    render(<Form />);
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Answer to part b, in cm²" });
    expect(screen.queryByRole("group", { name: "Maths signs" })).toBeNull();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "2" } });
    input.setSelectionRange(1, 1);
    fireEvent.click(screen.getByRole("button", { name: "Square root" }));
    expect(input.value).toBe("2√()");
    await vi.waitFor(() => expect(input.selectionStart).toBe(3));
    fireEvent.change(input, { target: { value: "2√(5)" } });
    expect(document.getElementById(`${box("b")}-read`)?.textContent).toContain("Reads as");
  });
  it("says a written part is done on paper", () => {
    render(<Form />);
    expect(screen.getByText(/Do this one on your paper/)).toBeInTheDocument();
  });
});

describe("before handing in", () => {
  it("counts empty and unreadable answers, never a part done by hand", () => {
    expect(checkAnswers([question], {})).toMatchObject({ blank: [0], unread: [] });
    const check = checkAnswers([question], { [box("a")]: "12", [box("b")]: "12,5" });
    expect(check).toMatchObject({ blank: [], unread: [{ index: 0, label: "b" }] });
    expect(check.started.has(question.id)).toBe(true);
  });
});

describe("after marking", () => {
  const scheme = { answer: "$20$", working: [{ code: "M" as const, marks: 1, text: "Square the side" }, { code: "A" as const, marks: 2, text: "20 cm²" }], tickable: [0] };
  const parts = question.parts.map(({ label }) => ({ key: `${question.id}/${label}`, label, mark: { verdict: label === "a" ? ("unreadable" as const) : ("wrong" as const), marks: 0 }, scheme: label === "a" ? null : scheme }));
  it("gives a box only to lines that stand without the right answer, and shows no working for an answer we could not read", () => {
    const onTick = vi.fn();
    render(<MarkedQuestion question={question} parts={parts} answers={{}} ticks={{}} onTick={onTick} onRetype={async () => null} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getAllByText("Square the side")).toHaveLength(2);
    expect(screen.getByText(/hasn't lost you anything/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    expect(onTick).toHaveBeenCalledWith(`${question.id}/b`, 0);
  });
  it("adds up ticks, but not one that is not allowed", () => {
    const ticks = toggled(toggled({}, parts[1]!.key, 0), parts[1]!.key, 1);
    expect(earnedOf(parts, ticks)).toEqual({ computer: 0, ticked: 1 });
    expect(toggled(ticks, parts[1]!.key, 0)).toEqual({ [parts[1]!.key]: [1] });
  });
});
