import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { PublicQuestion } from "@/lib/content/schema";
import { withoutKey } from "@/lib/domain/offline/study";
import { packQuestion } from "@/tests/helpers/offline-pack";
import { QuestionCardView, type CardResult } from "./question-card-view";

afterEach(cleanup);
const question: PublicQuestion = withoutKey(packQuestion("adding", 1));
const right: CardResult = { correct: true, pendingReview: false, correctAnswerLabel: "Right one", explanation: "Because it adds up." };

it("keeps the answer when the connection drops, and sends the same one again", async () => {
  const submit = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(right);
  const onAnswered = vi.fn();
  render(<QuestionCardView question={question} submit={submit} onAnswered={onAnswered} />);
  fireEvent.click(screen.getByText("Right one"));
  fireEvent.click(screen.getByRole("button", { name: "Check answer" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("No connection. Your answer is still here.");
  expect(onAnswered).not.toHaveBeenCalled();

  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Because it adds up.")).toBeVisible();
  expect(submit.mock.calls.map((call) => call[1])).toEqual([submit.mock.calls[0]![1], submit.mock.calls[0]![1]]);
  expect(submit.mock.calls[0]![1]).toMatchObject({ optionId: "a" });
  expect(screen.queryByRole("alert")).toBeNull();
});

it("lets the student change their mind after a failure", async () => {
  render(<QuestionCardView question={question} submit={vi.fn().mockRejectedValue(new Error("Server"))} />);
  fireEvent.click(screen.getByText("Right one"));
  fireEvent.click(screen.getByRole("button", { name: "Check answer" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("That didn't go through.");
  fireEvent.click(screen.getByText("Wrong one"));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("says nothing of mastery it was not told", async () => {
  const { container } = render(<QuestionCardView question={question} submit={async () => right} />);
  fireEvent.click(screen.getByText("Right one"));
  fireEvent.click(screen.getByRole("button", { name: "Check answer" }));
  await screen.findByText("Because it adds up.");
  expect(container.textContent).not.toMatch(/mastery|XP/i);
});
