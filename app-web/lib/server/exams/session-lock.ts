/**
 * Runs one read-modify-write of a mock session at a time per key, in this process. It is the file store's half of
 * `updateMockWith` (mock-repo.ts): enough for one server (dev, a school hub, a desktop), where the JSON files live.
 * The database store takes a row lock instead (`SELECT … FOR UPDATE`), which holds across several servers.
 * Callers use `updateMockWith`, not this.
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
