import { describe, expect, it } from "vitest";
import { bestStreak, greeting, localDate, localHour, previousWeekAnswered, recordActivity, studyStreak, weekDays, weekTotals } from "./activity";

describe("localDate", () => {
  it("uses the Nigerian date, not the server's", () => {
    // 23:30 UTC is already the next day in Lagos (UTC+1).
    expect(localDate(new Date("2026-11-20T23:30:00Z"))).toBe("2026-11-21");
  });
});

describe("recordActivity", () => {
  it("counts answers, correct answers and lessons separately for the day", () => {
    let log = recordActivity({}, "2026-11-21", { answered: { correct: true } });
    log = recordActivity(log, "2026-11-21", { answered: { correct: false } });
    log = recordActivity(log, "2026-11-21", { lesson: true });
    expect(log["2026-11-21"]).toEqual({ answered: 2, correct: 1, lessons: 1 });
  });

  it("forgets days older than about a year", () => {
    const log = recordActivity({ "2025-10-01": { answered: 5, correct: 5, lessons: 0 } }, "2026-11-21", { lesson: true });
    expect(log["2025-10-01"]).toBeUndefined();
  });
});

describe("weekDays", () => {
  it("runs Monday to Sunday around today and flags today and the future", () => {
    // 21 Nov 2026 is a Saturday.
    const days = weekDays({ "2026-11-16": { answered: 4, correct: 3, lessons: 0 } }, "2026-11-21");
    expect(days.map((d) => d.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(days[0]).toMatchObject({ date: "2026-11-16", answered: 4 });
    expect(days[5]).toMatchObject({ date: "2026-11-21", isToday: true, future: false });
    expect(days[6]).toMatchObject({ date: "2026-11-22", future: true });
  });

  it("starts a Sunday's week on the Monday before it", () => {
    expect(weekDays({}, "2026-11-22")[0].date).toBe("2026-11-16");
  });
});

describe("weekTotals and previousWeekAnswered", () => {
  const log = {
    "2026-11-16": { answered: 4, correct: 3, lessons: 1 },
    "2026-11-18": { answered: 6, correct: 6, lessons: 0 },
    "2026-11-10": { answered: 5, correct: 1, lessons: 0 },
  };

  it("adds the week up and works out accuracy", () => {
    expect(weekTotals(weekDays(log, "2026-11-21"))).toEqual({ answered: 10, correct: 9, lessons: 1, accuracy: 90 });
  });

  it("has no accuracy when nothing was answered", () => {
    expect(weekTotals(weekDays({}, "2026-11-21")).accuracy).toBeNull();
  });

  it("totals the week before for comparison", () => {
    expect(previousWeekAnswered(log, "2026-11-21")).toBe(5);
  });
});

describe("the streak", () => {
  const day = { answered: 3, correct: 2, lessons: 0 };
  const log = { "2026-11-02": day, "2026-11-03": day, "2026-11-04": day, "2026-11-05": day, "2026-11-19": day, "2026-11-20": { answered: 0, correct: 0, lessons: 1 }, "2026-11-21": day };

  it("counts days in a row up to today, and a lesson alone counts", () => {
    expect(studyStreak(log, "2026-11-21")).toBe(3);
  });
  it("stands until the end of a day not studied yet, then starts again", () => {
    expect(studyStreak(log, "2026-11-22")).toBe(3);
    expect(studyStreak(log, "2026-11-23")).toBe(0);
  });
  it("crosses the end of a month, and is 0 for a new student", () => {
    expect(studyStreak({ "2026-10-31": day, "2026-11-01": day }, "2026-11-01")).toBe(2);
    expect(studyStreak(undefined, "2026-11-01")).toBe(0);
  });
  it("remembers the longest run", () => {
    expect(bestStreak(log)).toBe(4);
    expect(bestStreak({})).toBe(0);
  });
});

describe("greeting", () => {
  it("changes at midday and at five", () => {
    expect([greeting(6), greeting(12), greeting(16), greeting(17), greeting(23)]).toEqual([
      "Good morning",
      "Good afternoon",
      "Good afternoon",
      "Good evening",
      "Good evening",
    ]);
  });

  it("reads the hour in Lagos", () => {
    expect(localHour(new Date("2026-11-21T23:30:00Z"))).toBe(0);
  });
});
