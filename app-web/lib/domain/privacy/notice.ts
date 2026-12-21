import type { NoticeSection, PrivacyNotice } from "@/lib/content/legal-schema";

/** What the operator has configured, as the notice states it. Read from the environment by lib/server/privacy. */
export interface PrivacySettings {
  /** Where data is held, e.g. "Neon's Frankfurt region (Germany)". Null when not stated. */
  dataRegion: string | null;
  /** Where a parent can write, e.g. an email address. Null when not set. */
  contact: string | null;
  /** The online model companies the operator has switched on, e.g. ["OpenAI"]. Empty when none. */
  onlineModels: string[];
}

export interface FilledNotice {
  version: string;
  title: string;
  lede: string;
  summary: string[];
  sections: NoticeSection[];
  contactHeading: string;
  contactLine: string;
  /** The contact line split round the contact itself, so the page can make an email address a link. */
  contactParts: { before: string; contact: string; after: string } | null;
}

const put = (template: string, value: string) => template.replaceAll("{{value}}", value);

/** "OpenAI", "OpenAI and Groq", "OpenAI, Groq and Google". */
export function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** Fills `{{online}}`, `{{region}}` and `{{contact}}` with what this deployment has configured. */
export function fillNotice(notice: PrivacyNotice, settings: PrivacySettings): FilledNotice {
  const { fills } = notice;
  const values: Record<string, string> = {
    online: settings.onlineModels.length > 0 ? put(fills.onlineSome, listNames(settings.onlineModels)) : fills.onlineNone,
    region: settings.dataRegion ? put(fills.regionSet, settings.dataRegion) : fills.regionUnset,
    contact: settings.contact ? put(fills.contactSet, settings.contact) : fills.contactUnset,
  };
  const fill = (text: string) => text.replace(/\{\{(online|region|contact)\}\}/g, (_, key: string) => values[key] ?? "");
  return {
    version: notice.version,
    title: notice.title,
    lede: fill(notice.lede),
    summary: notice.summary.map(fill),
    sections: notice.sections.map((section) => ({
      ...section,
      ...(section.body ? { body: section.body.map(fill) } : {}),
      ...(section.items ? { items: section.items.map(fill) } : {}),
    })),
    contactHeading: notice.contactHeading,
    contactLine: settings.contact ? put(notice.contactSet, settings.contact) : notice.contactUnset,
    contactParts: settings.contact ? splitAround(notice.contactSet, settings.contact) : null,
  };
}

/** The operator's online models, named for a reader. A student's own key is described separately in the notice. */
export function onlineModelsFrom(env: Record<string, string | undefined>): string[] {
  const names: string[] = [];
  if (env.OPENAI_API_KEY?.trim()) names.push("OpenAI");
  const base = env.CLOUD_AI_BASE_URL?.trim();
  if (base && env.CLOUD_AI_API_KEY?.trim() && env.CLOUD_AI_MODEL?.trim()) names.push(cloudProviderName(base));
  return [...new Set(names)];
}

const KNOWN_HOSTS: Array<[RegExp, string]> = [
  [/(^|\.)openai\.com$/, "OpenAI"],
  [/(^|\.)groq\.com$/, "Groq"],
  [/(^|\.)googleapis\.com$/, "Google"],
  [/(^|\.)openrouter\.ai$/, "OpenRouter"],
  [/(^|\.)cerebras\.ai$/, "Cerebras"],
  [/(^|\.)anthropic\.com$/, "Anthropic"],
  [/(^|\.)mistral\.ai$/, "Mistral"],
];

/** A readable name for an OpenAI-compatible endpoint: a known company, or the host itself. */
export function cloudProviderName(baseUrl: string): string {
  let host = baseUrl;
  try {
    host = new URL(baseUrl).hostname;
  } catch {
    return "an online AI provider";
  }
  return KNOWN_HOSTS.find(([pattern]) => pattern.test(host))?.[1] ?? host;
}

function splitAround(template: string, contact: string): { before: string; contact: string; after: string } {
  const at = template.indexOf("{{value}}");
  if (at === -1) return { before: `${template} `, contact, after: "" };
  return { before: template.slice(0, at), contact, after: template.slice(at + "{{value}}".length) };
}
