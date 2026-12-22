/** "3 practice vivas, last on 20 December 2026": sessions the student saw through to the end. Null when there are none. */
export function vivaLine(sessions: ReadonlyArray<{ status: string; updatedAt: string }>, undergraduate: boolean): string | null {
  const done = sessions.filter((s) => s.status === "finished").map((s) => s.updatedAt);
  if (done.length === 0) return null;
  const last = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(done.sort().at(-1)!));
  return `${done.length} practice ${undergraduate ? "viva" : "interview"}${done.length === 1 ? "" : "s"}, last on ${last}.`;
}
