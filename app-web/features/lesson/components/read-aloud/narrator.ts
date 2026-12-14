import type { SpeechSegment } from "@/lib/domain/read-aloud/lesson";

export type NarratorStatus = "idle" | "playing" | "paused";

export interface NarratorState {
  status: NarratorStatus;
  index: number;
  total: number;
}

/**
 * Drives window.speechSynthesis one sentence at a time. Every utterance belongs to a "run"; starting,
 * pausing or stopping begins a new run, so late `end` events from a cancelled utterance are ignored.
 * Pause cancels and remembers the sentence instead of calling synth.pause(), which is unreliable in
 * Chromium (it can never resume); resuming re-reads the current sentence, which is short.
 */
export class Narrator {
  private run = 0;
  private segments: SpeechSegment[] = [];
  private index = 0;
  private status: NarratorStatus = "idle";
  private rate = 1;
  private voiceURI: string | null = null;

  constructor(
    private readonly synth: SpeechSynthesis,
    private readonly onState: (state: NarratorState) => void,
    private readonly onSegment: (segment: SpeechSegment | null) => void,
  ) {}

  play(segments: SpeechSegment[], from = 0): void {
    this.segments = segments;
    this.speak(Math.max(0, Math.min(from, segments.length - 1)));
  }

  toggle(): void {
    if (this.status === "playing") this.pause();
    else if (this.status === "paused") this.speak(this.index);
  }

  pause(): void {
    if (this.status !== "playing") return;
    this.run++;
    this.synth.cancel();
    this.status = "paused";
    this.emit();
  }

  stop(): void {
    this.run++;
    this.synth.cancel();
    this.status = "idle";
    this.index = 0;
    this.onSegment(null);
    this.emit();
  }

  next(): void {
    if (this.status !== "idle" && this.index < this.segments.length - 1) this.jump(this.index + 1);
  }

  previous(): void {
    if (this.status !== "idle") this.jump(Math.max(0, this.index - 1));
  }

  setRate(rate: number): void {
    this.rate = rate;
    if (this.status === "playing") this.speak(this.index);
  }

  setVoice(voiceURI: string | null): void {
    this.voiceURI = voiceURI;
    if (this.status === "playing") this.speak(this.index);
  }

  private jump(index: number): void {
    if (this.status === "paused") {
      this.index = index;
      this.onSegment(this.segments[index]);
      this.emit();
    } else {
      this.speak(index);
    }
  }

  private speak(index: number): void {
    const run = ++this.run;
    this.synth.cancel();
    const segment = this.segments[index];
    if (!segment) {
      this.stop();
      return;
    }
    this.index = index;
    this.status = "playing";
    this.onSegment(segment);
    this.emit();

    const utterance = new SpeechSynthesisUtterance(segment.speech);
    const voice = this.synth.getVoices().find((v) => v.voiceURI === this.voiceURI);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? "en-GB";
    utterance.rate = this.rate;
    utterance.onend = () => {
      if (run === this.run) this.speak(index + 1);
    };
    utterance.onerror = (event) => {
      if (run !== this.run || event.error === "interrupted" || event.error === "canceled") return;
      // A sentence the engine cannot say is skipped rather than ending the whole reading.
      this.speak(index + 1);
    };
    this.synth.speak(utterance);
    // Chromium sometimes leaves the queue paused after a cancel; nudging it is harmless elsewhere.
    if (this.synth.paused) this.synth.resume();
  }

  private emit(): void {
    this.onState({ status: this.status, index: this.index, total: this.segments.length });
  }
}
