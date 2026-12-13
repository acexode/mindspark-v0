import { describe, expect, it } from "vitest";
import { chooseVoice, normaliseRate, rankVoices, voiceLabel, type VoiceInfo } from "./voices";

const voice = (name: string, lang: string, localService = true, isDefault = false): VoiceInfo => ({
  voiceURI: name, name, lang, localService, default: isDefault,
});

describe("rankVoices", () => {
  it("puts installed voices first, then en-NG, en-GB, en-US, other English; drops other languages", () => {
    const ranked = rankVoices([
      voice("French", "fr-FR"),
      voice("US", "en-US"),
      voice("Google UK", "en-GB", false),
      voice("India", "en-IN"),
      voice("UK", "en_GB"),
      voice("Nigeria", "en-NG"),
    ]);
    expect(ranked.map((v) => v.name)).toEqual(["Nigeria", "UK", "US", "India", "Google UK"]);
  });
});

describe("chooseVoice", () => {
  const voices = [voice("US", "en-US"), voice("UK", "en-GB"), voice("Yoruba", "yo-NG", true, true)];
  it("keeps the saved voice while it is installed", () => {
    expect(chooseVoice(voices, "US")?.name).toBe("US");
    expect(chooseVoice(voices, "gone")?.name).toBe("UK");
  });
  it("falls back to any voice when none is English, and to null when there are none", () => {
    expect(chooseVoice([voice("Yoruba", "yo-NG")])?.name).toBe("Yoruba");
    expect(chooseVoice([])).toBeNull();
  });
});

describe("voiceLabel", () => {
  it("shortens vendor names and flags online voices", () => {
    expect(voiceLabel(voice("Microsoft Libby Online (Natural) - English (United Kingdom)", "en-GB", false))).toBe(
      "Libby · UK (needs internet)",
    );
    expect(voiceLabel(voice("Microsoft Ezinne - English (Nigeria)", "en-NG"))).toBe("Ezinne · Nigeria");
  });
});

describe("normaliseRate", () => {
  it("snaps to an offered rate and starts slower in dyslexia-friendly mode", () => {
    expect(normaliseRate(1.3)).toBe(1.25);
    expect(normaliseRate(undefined)).toBe(1);
    expect(normaliseRate(undefined, true)).toBe(0.9);
  });
});
