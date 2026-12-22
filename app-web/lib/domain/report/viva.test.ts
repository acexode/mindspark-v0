import { describe, expect, it } from "vitest";
import { vivaLine } from "./viva";

const s = (status: string, day: string) => ({ status, updatedAt: `2026-12-${day}T12:00:00.000Z` });

describe("the report's line about vivas", () => {
  it.each([
    [[], true, null],
    [[s("ready", "20"), s("live", "21")], true, null],
    [[s("finished", "18"), s("finished", "20"), s("finished", "04"), s("live", "21")], true, "3 practice vivas, last on 20 December 2026."],
    [[s("finished", "18")], false, "1 practice interview, last on 18 December 2026."],
  ])("%j, university %s", (sessions, undergraduate, line) => expect(vivaLine(sessions, undergraduate)).toBe(line));
});
