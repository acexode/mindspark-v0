import type { WorldId } from "@/lib/domain/arena-live/types";
import book from "./cues.json";

/**
 * The Arena's sound. Everything is recorded (scripts/arena-score renders it) and small enough to keep with the app, so
 * it works offline. Each world has a piece of music in layers that all run together: this player brings them in and out
 * with how tense the game is, drops the music under a big hit, and keeps a bed of the place itself beneath.
 */
export type SoundWorld = WorldId | "blackout";
type Music = SoundWorld | "hall";
export type SoundMode = "all" | "effects" | "off";
const MODES: SoundMode[] = ["all", "effects", "off"];
const KEY = "ms.arena.sound.mode";
let key = KEY;

const MUSIC = book.music as Record<string, { loop: number; layers: string[] }>;
const EFFECTS = book.effects as unknown as Record<string, Record<string, [number, number]>>;
const fileOf = (name: string) => `/sounds/arena/${name}.mp3`;

interface Desk {
  ctx: AudioContext;
  music: GainNode;
  duck: GainNode;
  effects: GainNode;
  place: GainNode;
}
interface Playing {
  world: Music;
  began: number;
  layers: Map<string, GainNode>;
  sources: AudioBufferSourceNode[];
}

let desk: Desk | null = null;
let current: { world: Music; music: Playing | null; place: AudioBufferSourceNode | null } | null = null;
let tension = 0;
let hushed = false;
let leaving: ReturnType<typeof setTimeout> | undefined;
let mode: SoundMode | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const listeners = new Set<() => void>();

export function soundMode(): SoundMode {
  if (mode) return mode;
  try {
    const kept = localStorage.getItem(key) as SoundMode | null;
    mode = kept && MODES.includes(kept) ? kept : "all";
  } catch {
    mode = "all";
  }
  return mode;
}

export function onSoundMode(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * A class's big screen keeps its own choice, so quietening the laptop that opened it does not quieten the room. The
 * returned function gives the page back to the student's own.
 */
export function keepSoundApart(name: string): () => void {
  const change = (to: string) => {
    key = to;
    mode = null;
    listeners.forEach((fn) => fn());
  };
  change(`${KEY}.${name}`);
  return () => change(KEY);
}

/** Music and effects, then effects only (for thinking in quiet), then nothing. */
export function nextSoundMode(): void {
  setSoundMode(MODES[(MODES.indexOf(soundMode()) + 1) % MODES.length]!);
}

/** `keep` false is for this visit only: the student's own choice is there again next time. */
export function setSoundMode(next: SoundMode, keep = true): void {
  mode = next;
  try {
    if (keep) localStorage.setItem(key, mode);
  } catch {
    // Storage blocked: the choice lasts until the page is left.
  }
  if (mode === "off") {
    halt();
    void desk?.ctx.suspend();
  } else wake();
  if (desk && mode === "effects") desk.music.gain.setTargetAtTime(0, desk.ctx.currentTime, 0.15);
  if (desk && mode === "all") desk.music.gain.setTargetAtTime(1, desk.ctx.currentTime, 0.3);
  listeners.forEach((fn) => fn());
}

function open(): Desk | null {
  if (desk) return desk;
  if (typeof AudioContext === "undefined") return null;
  const ctx = new AudioContext({ latencyHint: "interactive" });
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -7;
  limit.knee.value = 6;
  limit.ratio.value = 14;
  limit.attack.value = 0.002;
  limit.release.value = 0.18;
  limit.connect(ctx.destination);
  const gain = (value: number, to: AudioNode) => {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  const duck = gain(1, limit);
  desk = { ctx, duck, music: gain(soundMode() === "all" ? 1 : 0, duck), effects: gain(1, limit), place: gain(1, limit) };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void ctx.suspend();
    else if (soundMode() !== "off" && current) void ctx.resume();
  });
  return desk;
}

/** Browsers stay silent until the first click or key press, so every one of them tries. */
function wake(): void {
  if (soundMode() === "off" || !current) return;
  const d = open();
  if (!d) return;
  if (d.ctx.state === "suspended") void d.ctx.resume();
  if (!current.music) void startMusic(current.world);
}
let armed = false;
function arm(): void {
  if (armed) return;
  armed = true;
  for (const kind of ["pointerdown", "keydown"] as const) window.addEventListener(kind, wake, { capture: true, passive: true });
}

function load(name: string): Promise<AudioBuffer | null> {
  const d = desk;
  if (!d) return Promise.resolve(null);
  let made = buffers.get(name);
  if (!made) {
    made = fetch(fileOf(name))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => d.ctx.decodeAudioData(data))
      .catch(() => {
        buffers.delete(name); // Tried again next time; a game without sound is still a game.
        return null;
      });
    buffers.set(name, made);
  }
  return made;
}

const smooth = (x: number, a: number, b: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** How loud a layer is at this much tension. */
function levelOf(layer: string): number {
  if (layer === "drive") return smooth(tension, 0.12, 0.42);
  if (layer === "full") return smooth(tension, 0.5, 0.86);
  return 1 - 0.3 * smooth(tension, 0.6, 1);
}

async function startMusic(world: Music): Promise<void> {
  const d = desk;
  if (!d || !current || current.world !== world) return;
  const { loop, layers } = MUSIC[world]!;
  const playing: Playing = { world, began: 0, layers: new Map(), sources: [] };
  current.music = playing;
  void load("arena-fx");
  if (world !== "hall") void startPlace(world);
  await Promise.all(
    layers.map(async (layer) => {
      const buffer = await load(`${world}-${layer}`);
      if (!buffer || current?.music !== playing) return;
      const now = d.ctx.currentTime + 0.05;
      if (!playing.began) playing.began = now;
      const source = d.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = book.lead;
      source.loopEnd = book.lead + loop;
      const gain = d.ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(hushed ? 0 : levelOf(layer), now, 0.6);
      source.connect(gain).connect(d.music);
      // A layer that arrives late joins where the others have got to.
      source.start(now, book.lead + ((now - playing.began) % loop));
      playing.layers.set(layer, gain);
      playing.sources.push(source);
    }),
  );
}

async function startPlace(world: SoundWorld): Promise<void> {
  const buffer = await load(`${world}-fx`);
  const cue = EFFECTS[world]?.place;
  if (!buffer || !cue || !desk || current?.world !== world || current.place) return;
  const source = desk.ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = cue[0] + 0.02;
  source.loopEnd = cue[0] + cue[1] - 0.05;
  source.connect(desk.place);
  source.start(0, source.loopStart);
  current.place = source;
}

function halt(): void {
  if (!current) return;
  for (const s of current.music?.sources ?? []) s.stop();
  current.place?.stop();
  current.music = null;
  current.place = null;
}

/** Goes into a world. The returned function leaves it, unless another page of the same world has taken over by then. */
export function enterSound(world: Music): () => void {
  clearTimeout(leaving);
  arm();
  if (current?.world !== world) {
    const was = current?.world;
    halt();
    if (was) for (const name of [...buffers.keys()]) if (name.startsWith(`${was}-`)) buffers.delete(name);
    current = { world, music: null, place: null };
    tension = 0;
    hushed = false;
  }
  // After an earlier click on this site sound may start at once; otherwise the first press starts it.
  if (navigator.userActivation?.hasBeenActive) wake();
  return () => {
    leaving = setTimeout(() => {
      halt();
      current = null;
      void desk?.ctx.suspend();
    }, 500);
  };
}

/** How tense the game is, 0 to 1: brings the drums in, then the brass and the choir. */
export function setTension(x: number, seconds = 1.6): void {
  const next = Math.max(0, Math.min(1, x));
  if (Math.abs(next - tension) < 0.02) return;
  tension = next;
  relevel(seconds);
}

function relevel(seconds: number): void {
  if (!desk || !current?.music) return;
  for (const [layer, gain] of current.music.layers) gain.gain.setTargetAtTime(hushed ? 0 : levelOf(layer), desk.ctx.currentTime, seconds / 3);
}

export interface CueOptions {
  /** Seconds from now. */
  after?: number;
  gain?: number;
  /** -1 left to 1 right. */
  pan?: number;
  /** Starts this many seconds into the sound. */
  from?: number;
  /** Takes the music down while it plays. */
  big?: boolean;
}

/** Plays one sound by name: the world's own if it has one, or the Arena's. */
export function cue(name: string, { after = 0, gain = 1, pan = 0, from = 0, big = false }: CueOptions = {}): void {
  const d = desk;
  if (!d || !current || soundMode() === "off" || d.ctx.state !== "running") return;
  const { world } = current;
  const set = EFFECTS[world]?.[name] ? world : "arena";
  const found = EFFECTS[set]?.[name];
  if (!found || from >= found[1]) return;
  const at = d.ctx.currentTime + Math.max(0, after);
  void load(`${set}-fx`).then((buffer) => {
    // Too late to be the sound of anything: a slow first download.
    if (!buffer || d.ctx.currentTime > at + 0.4) return;
    const source = d.ctx.createBufferSource();
    source.buffer = buffer;
    const g = d.ctx.createGain();
    g.gain.value = gain;
    const side = d.ctx.createStereoPanner();
    side.pan.value = pan;
    source.connect(g).connect(side).connect(d.effects);
    source.start(Math.max(at, d.ctx.currentTime), found[0] + from, found[1] - from);
    if (!big) return;
    const start = Math.max(at, d.ctx.currentTime);
    d.duck.gain.cancelScheduledValues(start);
    d.duck.gain.setTargetAtTime(0.42, start, 0.05);
    d.duck.gain.setTargetAtTime(1, start + Math.min(3.2, (found[1] - from) * 0.55), 0.5);
  });
}

/** The game is over: the music stops for the ending, then the place comes back quietly. */
export function endingSound(won: boolean): void {
  hushed = true;
  relevel(0.6);
  cue(won ? "won" : "lost", { after: 0.15 });
  setTimeout(() => {
    hushed = false;
    tension = 0;
    relevel(4);
  }, won ? 7_000 : 5_500);
}
