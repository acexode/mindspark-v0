import type { SchoolBranding } from "./types";

export const MAX_SCHOOL_NAME = 80;
/** Characters of data URL. The browser shrinks the logo first, so real ones are far smaller. */
export const MAX_LOGO_LENGTH = 160_000;

const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/**
 * Cleans what the form sends. The client is never trusted with the shape: a name that is empty clears the
 * branding, and a logo that is not a small png, jpeg or webp data URL is dropped rather than stored.
 */
export function normaliseSchool(input: { name?: unknown; logo?: unknown }): SchoolBranding | null {
  const name = typeof input.name === "string" ? input.name.replace(/\s+/g, " ").trim().slice(0, MAX_SCHOOL_NAME) : "";
  if (!name) return null;
  const logo = typeof input.logo === "string" && input.logo.length <= MAX_LOGO_LENGTH && LOGO.test(input.logo) ? input.logo : undefined;
  return logo ? { name, logo } : { name };
}
