import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { withoutKey } from "@/lib/domain/offline/study";
import { packQuestion } from "@/tests/helpers/offline-pack";
import { QuizSession } from "./quiz-session";

const submitQuiz = vi.hoisted(() => vi.fn());
vi.mock("@/features/quiz/server/actions", () => ({ submitQuiz }));
vi.mock("./quiz-review", () => ({ QuizReview: () => <p>Your results</p> }));
vi.mock("@/features/calculator/components/question-tools", () => ({ QuestionTools: () => null }));
afterEach(cleanup);

it("keeps the paper when handing in does not go through, and hands in the same answers again", async () => {
  submitQuiz.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ items: [] });
  render(<QuizSession title="Quick quiz" subjectName="Maths" subjectSlug="maths" durationSeconds={600} questions={[withoutKey(packQuestion("adding", 1))]} />);
  fireEvent.click(await screen.findByText("Right one"));
  fireEvent.click(screen.getByRole("button", { name: "Submit quiz" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("No connection. Your answers are still here.");
  expect(screen.getByRole("radio", { checked: true })).toHaveTextContent("Right one");

  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Your results")).toBeInTheDocument();
  expect(submitQuiz).toHaveBeenCalledTimes(2);
  expect(submitQuiz.mock.calls[1]).toEqual(submitQuiz.mock.calls[0]);
});
