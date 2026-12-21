import { readFileSync } from "node:fs";
import path from "node:path";
import { privacyNoticeSchema, type PrivacyNotice } from "./legal-schema";

const NOTICE_FILE = path.join(process.cwd(), "content", "legal", "privacy-notice.json");

let cached: PrivacyNotice | null = null;

/** The privacy notice, validated. Throws if the file is missing or wrong: the app must not run without one. */
export function getPrivacyNotice(): PrivacyNotice {
  if (cached && process.env.NODE_ENV === "production") return cached;
  cached = privacyNoticeSchema.parse(JSON.parse(readFileSync(NOTICE_FILE, "utf-8")));
  return cached;
}
