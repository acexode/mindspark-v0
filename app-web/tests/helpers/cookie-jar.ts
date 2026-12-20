/**
 * A stand-in for `cookies()` from next/headers, for testing stores that read the session cookie.
 * Use with `vi.mock("next/headers", () => ({ cookies: async () => testCookies }))`.
 * `optionsOf` returns the attributes a cookie was last set with, so tests can check httpOnly, sameSite and secure.
 */
const values = new Map<string, string>();
const options = new Map<string, Record<string, unknown>>();

export const testCookies = {
  get: (name: string) => (values.has(name) ? { name, value: values.get(name) as string } : undefined),
  getAll: () => [...values].map(([name, value]) => ({ name, value })),
  set: (name: string, value: string, attributes: Record<string, unknown> = {}) => {
    values.set(name, value);
    options.set(name, attributes);
  },
  delete: (name: string) => {
    values.delete(name);
    options.delete(name);
  },
};

export function optionsOf(name: string): Record<string, unknown> | undefined {
  return options.get(name);
}

export function clearTestCookies(): void {
  values.clear();
  options.clear();
}

/** A stand-in for `headers()`: what the browser's request carried. Tests change it to play a different browser. */
export const testRequest = {
  headers: new Map<string, string>([
    ["host", "localhost:3041"],
    ["origin", "http://localhost:3041"],
    ["x-forwarded-for", "203.0.113.7"],
    ["user-agent", "vitest"],
  ]),
};

export const testHeaders = {
  get: (name: string) => testRequest.headers.get(name.toLowerCase()) ?? null,
};
