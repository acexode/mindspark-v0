import { z } from "zod";

/**
 * The privacy notice (`content/legal/privacy-notice.json`). Words are content, not code, so they can be reviewed and
 * changed without touching a page. `{{online}}`, `{{region}}` and `{{contact}}` are filled from the operator's settings
 * (lib/server/privacy/settings.ts) by `fillNotice` in lib/domain/privacy/notice.ts.
 *
 * NEEDS A LEGAL REVIEW BEFORE LAUNCH: the notice is a plain-words draft, not legal advice (docs/hosting-checklist.md).
 * `legalReview` stays "pending" until a lawyer familiar with the Nigeria Data Protection Act 2023 has read it.
 */
const line = z.string().min(1).max(800);

export const noticeSectionSchema = z.object({
  id: z.string().regex(/^[a-z][a-z-]*$/),
  heading: z.string().min(1).max(80),
  body: z.array(line).max(6).optional(),
  items: z.array(line).max(10).optional(),
});

const filled = z.string().min(1).max(200);

export const privacyNoticeSchema = z.object({
  /** A date. Changing it asks every signed-in student to read the notice again. */
  version: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  legalReview: z.enum(["pending", "done"]),
  title: z.string().min(1).max(80),
  lede: line,
  summary: z.array(line).min(1).max(4),
  sections: z.array(noticeSectionSchema).min(1).max(15),
  fills: z.object({
    regionUnset: filled,
    regionSet: filled,
    onlineNone: filled,
    onlineSome: filled,
    contactUnset: filled,
    contactSet: filled,
  }),
  contactHeading: z.string().min(1).max(80),
  contactUnset: filled,
  contactSet: filled,
});

export type PrivacyNotice = z.infer<typeof privacyNoticeSchema>;
export type NoticeSection = z.infer<typeof noticeSectionSchema>;
