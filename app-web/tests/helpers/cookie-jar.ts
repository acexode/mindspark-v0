/**
 * A stand-in for `cookies()` from next/headers, for testing stores that read the session cookie.
 * Use with `vi.mock("next/headers", () => ({ cookies: async () => testCookies }))`.
 */
const values = new Map<string, string>();

export const testCookies = {
  get: (name: string) => (values.has(name) ? { name, value: values.get(name) as string } : undefined),
  set: (name: string, value: string) => {
    values.set(name, value);
  },
  delete: (name: string) => {
    values.delete(name);
  },
};

export function clearTestCookies(): void {
  values.clear();
}
