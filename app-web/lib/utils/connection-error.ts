/** Next signals a redirect or a missing page by throwing; those are not failures and must be let through. */
export function isRouterSignal(error: unknown): boolean {
  const digest = typeof error === "object" && error !== null && "digest" in error ? error.digest : null;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}

/** Whether something sent to the server never reached it. Browsers all throw a TypeError for that. */
export function isConnectionError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return error instanceof TypeError;
}

/** What to tell a student whose work did not go through: why, and that nothing they did is lost. */
export function failureLine(error: unknown, kept: string): string {
  return `${isConnectionError(error) ? "No connection." : "That didn't go through."} ${kept}`;
}
