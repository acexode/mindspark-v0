/**
 * Runs one read-modify-write of a mock session at a time per key. Autosaves, "question shown" pings and the
 * submission all read the session, change it and write it back; without this, two arriving together could
 * each write over the other's change. In-process only: enough for one server (dev, a school hub, a desktop).
 * A hosted deployment with several servers needs a row lock in the database instead.
 */
const tails = new Map<string, Promise<unknown>>();

export async function withSessionLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const before = tails.get(key) ?? Promise.resolve();
  const run = before.then(fn, fn);
  const tail = run.catch(() => undefined);
  tails.set(key, tail);
  try {
    return await run;
  } finally {
    if (tails.get(key) === tail) tails.delete(key);
  }
}
