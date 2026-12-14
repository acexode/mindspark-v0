/**
 * Picks the voice to read with. Pure: it ranks plain descriptions of the voices the browser reports,
 * so it is testable without a browser.
 */
export interface VoiceInfo {
  voiceURI: string;
  name: string;
  lang: string;
  /** False for voices streamed from the internet (Chrome's "Google …" voices): they fail on an offline laptop. */
  localService: boolean;
  default?: boolean;
}

/** Nigerian English first, then British (closest to what students hear in class), then American, then any English. */
const LANGUAGE_ORDER = ["en-ng", "en-gb", "en-us"];

function languageRank(lang: string): number {
  const normalised = lang.replace("_", "-").toLowerCase();
  const exact = LANGUAGE_ORDER.indexOf(normalised);
  if (exact >= 0) return exact;
  return normalised.startsWith("en") ? LANGUAGE_ORDER.length : LANGUAGE_ORDER.length + 1;
}

/** English voices, installed ones first, best language first; other languages are left out. */
export function rankVoices(voices: VoiceInfo[]): VoiceInfo[] {
  return voices
    .filter((v) => languageRank(v.lang) <= LANGUAGE_ORDER.length)
    .map((voice, index) => ({ voice, index }))
    .sort(
      (a, b) =>
        Number(b.voice.localService) - Number(a.voice.localService) ||
        languageRank(a.voice.lang) - languageRank(b.voice.lang) ||
        Number(Boolean(b.voice.default)) - Number(Boolean(a.voice.default)) ||
        a.index - b.index,
    )
    .map(({ voice }) => voice);
}

/** The saved voice if it is still installed, otherwise the best English one, otherwise any voice at all. */
export function chooseVoice(voices: VoiceInfo[], savedURI?: string | null): VoiceInfo | null {
  const saved = savedURI ? voices.find((v) => v.voiceURI === savedURI) : undefined;
  if (saved) return saved;
  return rankVoices(voices)[0] ?? voices.find((v) => v.default) ?? voices[0] ?? null;
}

/** "Microsoft Libby Online (Natural) - English (United Kingdom)" → "Libby · English (UK)". */
export function voiceLabel(voice: VoiceInfo): string {
  const name = voice.name
    .replace(/^(Microsoft|Google|Apple)\s+/i, "")
    .replace(/\s+(Online|Desktop)\b.*$/i, "")
    .replace(/\s+-\s+.*$/, "")
    .trim();
  const region: Record<string, string> = { "en-ng": "Nigeria", "en-gb": "UK", "en-us": "US", "en-au": "Australia", "en-in": "India", "en-za": "South Africa", "en-ie": "Ireland", "en-ca": "Canada" };
  const where = region[voice.lang.replace("_", "-").toLowerCase()];
  const label = where ? `${name} · ${where}` : `${name} · ${voice.lang}`;
  return voice.localService ? label : `${label} (needs internet)`;
}

export const SPEECH_RATES = [0.75, 0.9, 1, 1.25, 1.5] as const;

/** Snaps a saved rate to an offered one. Dyslexia-friendly mode starts a touch slower. */
export function normaliseRate(value: unknown, dyslexia = false): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return dyslexia ? 0.9 : 1;
  return SPEECH_RATES.reduce((best, r) => (Math.abs(r - n) < Math.abs(best - n) ? r : best), 1 as number);
}
