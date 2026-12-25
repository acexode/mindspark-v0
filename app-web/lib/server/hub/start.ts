import { getContentIndex } from "@/lib/content/loader";
import { dbTarget, storeMode } from "@/lib/server/db/config";
import { closeDb, getDb } from "@/lib/server/db/client";
import { watchReach } from "@/lib/server/ai/reach";
import { runMode } from "@/lib/server/mode";
import { startNightlyCopies } from "./copies/nightly";
import { openDoor } from "./door";
import { takeFolder } from "./only-one";

/** The launcher (windows/tools/run.cjs) asks us to stop, or is gone itself: the database is closed properly first. */
function stopWhenAsked(): void {
  if (!process.send) return;
  const stop = () => {
    setTimeout(() => process.exit(0), 10_000).unref();
    void closeDb().finally(() => process.exit(0));
  };
  process.on("message", (said) => said === "mindspark:stop" && stop());
  process.on("disconnect", stop);
}

/** What a school server, or a laptop, does as it starts (instrumentation.ts). Our hosted app does none of it. */
export async function startHere(): Promise<void> {
  const mode = runMode();
  if (mode === "hosted") return;
  openDoor();
  stopWhenAsked();
  void watchReach();
  if (mode !== "hub") return;

  const target = dbTarget();
  if (storeMode() !== "db" || target.driver !== "pglite") throw new Error("A school server keeps its work in its own database: set MINDSPARK_STORE=db and leave DATABASE_URL unset.");
  if (!(await takeFolder(target.dir)).taken) {
    console.error("[server] Mindspark is already running on this computer, or a copy is being put back. Only one can use the school's work at a time.");
    process.exit(3);
  }
  // Opened and read before anybody asks, so the first class of the day doesn't wait for it.
  await getDb();
  getContentIndex();
  startNightlyCopies();
}
