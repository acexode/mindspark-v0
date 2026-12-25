import { localDate } from "@/lib/domain/student/activity";
import { transact } from "./db";
import { exclusively } from "./locks";
import { download, listing } from "./save";
import { reload, type Session } from "./session";
import { getState } from "./state";
import { announce } from "./tabs";
import { keepOfflinePage } from "./worker-setup";

/**
 * Compares saved topics with ours, once a day for each subject (or now, when something has just opened), and quietly
 * brings the ones that changed. A topic our server stops offering stays as it is: the student saved it.
 */
export async function refresh(who: Session, now = false): Promise<void> {
  const today = localDate();
  const slugs = [...new Set(getState().saved.map((topic) => topic.subject.slug))];
  let looked = false;
  for (const slug of slugs) {
    try {
      await exclusively("save", async () => {
        const key = `checked:${who.owner}:${slug}`;
        const checked = await transact(["meta"], "readonly", ({ meta }) => meta.get(key));
        if (checked === today && !now) return;
        looked = true;
        const available = new Map((await listing(slug, who)).map((entry) => [entry.id, entry]));
        if (available.size === 0) return;
        for (const topic of getState().saved) {
          const latest = available.get(topic.id);
          if (latest && latest.version !== topic.version) await download(who, latest, true);
        }
        await transact(["meta"], "readwrite", ({ meta }) => meta.put(today, key));
      });
    } catch {
      return; // no connection, no room, or somebody else's page: the saved copies are still good, and tomorrow is another day
    }
  }
  // The offline page of a newer build, or a reading font chosen since.
  if (looked) await exclusively("save", keepOfflinePage).catch(() => {});
  await reload(who.owner).catch(() => {});
  announce();
}
