import { onlineModelsFrom, type PrivacySettings } from "@/lib/domain/privacy/notice";

/**
 * What the privacy notice says about this deployment, from the environment:
 * - `MINDSPARK_DATA_REGION`: where data is held, in words ("Neon's Frankfurt region, Germany").
 * - `MINDSPARK_PRIVACY_CONTACT`: where a parent writes to ask for a download or a deletion (an email address).
 * - the online model keys the tutor uses (`OPENAI_API_KEY`, `CLOUD_AI_*`), named, never shown.
 */
const clean = (value: string | undefined, max: number) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

export function privacySettings(env: Record<string, string | undefined> = process.env): PrivacySettings {
  return {
    dataRegion: clean(env.MINDSPARK_DATA_REGION, 120),
    contact: clean(env.MINDSPARK_PRIVACY_CONTACT, 120),
    onlineModels: onlineModelsFrom(env),
  };
}
