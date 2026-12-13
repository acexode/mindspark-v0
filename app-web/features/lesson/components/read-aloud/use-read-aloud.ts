"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SpeechSegment } from "@/lib/domain/read-aloud/lesson";
import { chooseVoice, normaliseRate, rankVoices, type VoiceInfo } from "@/lib/domain/read-aloud/voices";
import { Narrator, type NarratorState } from "./narrator";
import { clearHighlight, firstVisibleSegment, showSegment } from "./page-highlight";

/** checking: voices not reported yet. none: this browser or computer has no speech voices. */
export type Support = "checking" | "unsupported" | "none" | "ready";

const STORAGE_KEY = "ms.readAloud";
/** Chromium reports voices late (after `voiceschanged`); some engines never fire it, so we stop waiting. */
const VOICE_WAIT_MS = 2500;

interface Saved {
  voiceURI?: string;
  rate?: number;
}

function readSaved(): Saved {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Saved;
  } catch {
    return {};
  }
}

function save(patch: Saved): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readSaved(), ...patch }));
  } catch {
    // Private mode or a full disk: the choice simply isn't remembered.
  }
}

const html = () => document.documentElement;
const reduceMotion = () =>
  html().dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useReadAloud(buildSegments: () => SpeechSegment[]) {
  const [support, setSupport] = useState<Support>("checking");
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [voiceURI, setVoiceURIState] = useState<string | null>(null);
  const [rate, setRateState] = useState(1);
  const [state, setState] = useState<NarratorState>({ status: "idle", index: 0, total: 0 });
  const narrator = useRef<Narrator | null>(null);

  useEffect(() => {
    if (typeof window.speechSynthesis === "undefined" || typeof SpeechSynthesisUtterance === "undefined") {
      setSupport("unsupported");
      return;
    }
    const synth = window.speechSynthesis;
    const instance = new Narrator(synth, setState, (segment) => showSegment(segment, { reduceMotion: reduceMotion() }));
    narrator.current = instance;

    const saved = readSaved();
    const startRate = normaliseRate(saved.rate, html().dataset.dyslexia === "on");
    setRateState(startRate);
    instance.setRate(startRate);

    const load = () => {
      const all: VoiceInfo[] = synth.getVoices().map((v) => ({
        voiceURI: v.voiceURI, name: v.name, lang: v.lang, localService: v.localService, default: v.default,
      }));
      if (all.length === 0) return;
      const english = rankVoices(all);
      const chosen = chooseVoice(all, saved.voiceURI);
      setVoices(english.length ? english : all);
      setVoiceURIState(chosen?.voiceURI ?? null);
      instance.setVoice(chosen?.voiceURI ?? null);
      setSupport("ready");
    };
    load();
    synth.addEventListener("voiceschanged", load);
    const timer = window.setTimeout(() => setSupport((s) => (s === "checking" ? "none" : s)), VOICE_WAIT_MS);

    // Leaving the page (or the app) must never leave a voice talking over the next screen.
    const stop = () => instance.stop();
    window.addEventListener("pagehide", stop);
    return () => {
      window.clearTimeout(timer);
      synth.removeEventListener("voiceschanged", load);
      window.removeEventListener("pagehide", stop);
      instance.stop();
      clearHighlight();
      narrator.current = null;
    };
  }, []);

  const start = useCallback(() => {
    const segments = buildSegments();
    narrator.current?.play(segments, firstVisibleSegment(segments));
  }, [buildSegments]);

  const stop = useCallback(() => {
    narrator.current?.stop();
    clearHighlight();
  }, []);

  const setRate = useCallback((next: number) => {
    setRateState(next);
    narrator.current?.setRate(next);
    save({ rate: next });
  }, []);

  const setVoice = useCallback((uri: string) => {
    setVoiceURIState(uri);
    narrator.current?.setVoice(uri);
    save({ voiceURI: uri });
  }, []);

  return {
    support,
    voices,
    voiceURI,
    rate,
    ...state,
    start,
    stop,
    setRate,
    setVoice,
    toggle: useCallback(() => narrator.current?.toggle(), []),
    next: useCallback(() => narrator.current?.next(), []),
    previous: useCallback(() => narrator.current?.previous(), []),
  };
}

export type ReadAloudController = ReturnType<typeof useReadAloud>;
