/** Runs once when the server starts, before the first request. Only a school server and a laptop have anything to do. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startHere } = await import("./lib/server/hub/start");
    await startHere();
  }
}
