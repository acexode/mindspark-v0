import { describe, expect, it } from "vitest";
import { dueMistakes, EMPTY_NOTEBOOK, nextDueDate, recordInNotebook, type MistakeNotebook } from "./notebook";

const record = (nb: MistakeNotebook | undefined, id: string, correct: boolean, day: string) =>
  recordInNotebook(nb, id, correct, day).notebook;

describe("recordInNotebook", () => {
  it("adds a wrong answer, due tomorrow", () => {
    const { notebook, outcome } = recordInNotebook(undefined, "q1", false, "2027-01-01");
    expect(outcome).toBe("added");
    expect(notebook.items).toEqual([{ questionId: "q1", addedOn: "2027-01-01", dueOn: "2027-01-02", rightInARow: 0, misses: 1 }]);
  });

  it("ignores a right answer to a question that was never missed", () => {
    const { notebook, outcome } = recordInNotebook(EMPTY_NOTEBOOK, "q1", true, "2027-01-01");
    expect(outcome).toBe("unchanged");
    expect(notebook).toBe(EMPTY_NOTEBOOK);
  });

  it("clears after two right answers on separate days and counts it", () => {
    let nb = record(undefined, "q1", false, "2027-01-01");
    const first = recordInNotebook(nb, "q1", true, "2027-01-02");
    expect(first.outcome).toBe("progressed");
    expect(first.notebook.items[0]).toMatchObject({ rightInARow: 1, lastRightOn: "2027-01-02", dueOn: "2027-01-05" });
    nb = first.notebook;
    const second = recordInNotebook(nb, "q1", true, "2027-01-05");
    expect(second.outcome).toBe("cleared");
    expect(second.notebook).toEqual({ items: [], cleared: 1 });
  });

  it("does not count two right answers on the same day", () => {
    let nb = record(undefined, "q1", false, "2027-01-01");
    nb = record(nb, "q1", true, "2027-01-02");
    const again = recordInNotebook(nb, "q1", true, "2027-01-02");
    expect(again.outcome).toBe("unchanged");
    expect(again.notebook.items).toHaveLength(1);
  });

  it("starts over when missed again, keeping when it was first added", () => {
    let nb = record(undefined, "q1", false, "2027-01-01");
    nb = record(nb, "q1", true, "2027-01-02");
    const { notebook, outcome } = recordInNotebook(nb, "q1", false, "2027-01-05");
    expect(outcome).toBe("missed-again");
    expect(notebook.items[0]).toEqual({ questionId: "q1", addedOn: "2027-01-01", dueOn: "2027-01-06", rightInARow: 0, misses: 2 });
    // The right answer before the miss no longer counts toward clearing.
    expect(recordInNotebook(notebook, "q1", true, "2027-01-06").outcome).toBe("progressed");
  });

  it("leaves other questions and the cleared count alone", () => {
    let nb: MistakeNotebook = { items: [], cleared: 4 };
    nb = record(nb, "q1", false, "2027-01-01");
    nb = record(nb, "q2", false, "2027-01-01");
    nb = record(nb, "q2", true, "2027-01-02");
    expect(nb.cleared).toBe(4);
    expect(nb.items.map((i) => i.questionId).sort()).toEqual(["q1", "q2"]);
  });
});

describe("dueMistakes", () => {
  it("returns due and overdue items, oldest due first, then the most missed", () => {
    let nb = record(undefined, "late", false, "2027-01-03");
    nb = record(nb, "old", false, "2027-01-01");
    nb = record(nb, "often", false, "2026-12-31");
    nb = record(nb, "often", false, "2027-01-01");
    nb = record(nb, "future", false, "2027-01-09");
    expect(dueMistakes(nb, "2027-01-04").map((i) => i.questionId)).toEqual(["often", "old", "late"]);
    expect(dueMistakes(undefined, "2027-01-04")).toEqual([]);
  });

  it("is empty the day a mistake is made", () => {
    expect(dueMistakes(record(undefined, "q1", false, "2027-01-01"), "2027-01-01")).toEqual([]);
  });
});

describe("nextDueDate", () => {
  it("names the earliest future day, or null", () => {
    let nb = record(undefined, "a", false, "2027-01-05");
    nb = record(nb, "b", false, "2027-01-02");
    expect(nextDueDate(nb, "2027-01-02")).toBe("2027-01-03");
    expect(nextDueDate(nb, "2027-01-06")).toBeNull();
  });
});

describe("recordInNotebook with confidence", () => {
  it("a right guess on a notebook question does not count toward clearing", () => {
    let nb = recordInNotebook(undefined, "q1", false, "2027-01-01").notebook;
    const guess = recordInNotebook(nb, "q1", true, "2027-01-02", 1);
    expect(guess.outcome).toBe("guessed");
    expect(guess.notebook.items[0]).toMatchObject({ rightInARow: 0, dueOn: "2027-01-05", misses: 1 });
    // A second guess on a later day still does not clear it.
    nb = recordInNotebook(guess.notebook, "q1", true, "2027-01-05", 1).notebook;
    expect(nb.items).toHaveLength(1);
    expect(nb.cleared).toBe(0);
  });

  it("a right guess halfway does not finish the job", () => {
    let nb = recordInNotebook(undefined, "q1", false, "2027-01-01").notebook;
    nb = recordInNotebook(nb, "q1", true, "2027-01-02", 2).notebook;
    const guess = recordInNotebook(nb, "q1", true, "2027-01-05", 1);
    expect(guess.outcome).toBe("guessed");
    expect(guess.notebook.items[0]).toMatchObject({ rightInARow: 1 });
    expect(guess.notebook.cleared).toBe(0);
  });

  it("a right guess on a new question brings it back in a few days, with no misses counted", () => {
    const { notebook, outcome } = recordInNotebook(EMPTY_NOTEBOOK, "q9", true, "2027-01-01", 1);
    expect(outcome).toBe("guessed");
    expect(notebook.items).toEqual([{ questionId: "q9", addedOn: "2027-01-01", dueOn: "2027-01-04", rightInARow: 0, misses: 0 }]);
  });

  it("fairly sure and very sure count as before", () => {
    let nb = recordInNotebook(undefined, "q1", false, "2027-01-01").notebook;
    nb = recordInNotebook(nb, "q1", true, "2027-01-02", 2).notebook;
    const second = recordInNotebook(nb, "q1", true, "2027-01-05", 3);
    expect(second.outcome).toBe("cleared");
    expect(recordInNotebook(EMPTY_NOTEBOOK, "q2", true, "2027-01-01", 3).outcome).toBe("unchanged");
  });
});
