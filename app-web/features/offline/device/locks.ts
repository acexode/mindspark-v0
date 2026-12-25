/**
 * One tab at a time. `navigator.locks` lets go by itself when a tab closes. Browsers without it (iPhones before 2022)
 * only take turns within the tab; the server's count still makes a second send harmless.
 */
const chains = new Map<string, Promise<unknown>>();

export async function exclusively<T>(name: string, work: () => Promise<T>): Promise<T> {
  const key = `mindspark-offline-${name}`;
  if (typeof navigator !== "undefined" && navigator.locks) return (await navigator.locks.request(key, work)) as T;
  const before = chains.get(key) ?? Promise.resolve();
  const mine = before.catch(() => {}).then(work);
  chains.set(key, mine);
  return mine;
}
