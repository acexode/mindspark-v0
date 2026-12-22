/**
 * The Arena's sounds, made in the browser with the Web Audio API: nothing to download, so they work offline. Off
 * until the student turns them on, because a classroom of laptops would otherwise all speak at once.
 */
const KEY = "ms.arena.sound";

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let hum: { stop: () => void } | null = null;

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

export function setSound(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Storage blocked: the choice lasts until the page is left.
  }
  if (!on) stopHum();
}

/** Browsers only allow sound after a click or key press, so this is first called from one. */
function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (!soundOn()) return null;
  if (!ctx) {
    if (typeof AudioContext === "undefined") return null;
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.32;
    out.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return { ctx, out: out! };
}

export function tone(freq: number, at: number, length: number, volume: number, type: OscillatorType = "sine", slideTo?: number): void {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime + at;
  const osc = a.ctx.createOscillator();
  const gain = a.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(a.out);
  osc.start(t);
  osc.stop(t + length + 0.05);
}

export function noise(at: number, length: number, volume: number, filter: BiquadFilterType, from: number, to: number, rise = 0.01): void {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime + at;
  const buffer = a.ctx.createBuffer(1, Math.ceil(a.ctx.sampleRate * length), a.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = a.ctx.createBufferSource();
  src.buffer = buffer;
  const f = a.ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + length);
  const gain = a.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(f).connect(gain).connect(a.out);
  src.start(t);
}

/** The low mains hum of a city with power. */
export function startHum(): void {
  const a = audio();
  if (!a || hum) return;
  const gain = a.ctx.createGain();
  gain.gain.value = 0.05;
  const parts = [50, 100, 150].map((f, i) => {
    const osc = a.ctx.createOscillator();
    osc.frequency.value = f;
    const g = a.ctx.createGain();
    g.gain.value = 1 / (i + 1);
    osc.connect(g).connect(gain);
    osc.start();
    return osc;
  });
  gain.connect(a.out);
  hum = { stop: () => parts.forEach((p) => p.stop()) };
}

export function stopHum(): void {
  hum?.stop();
  hum = null;
}

export const play = {
  /** A breaker thrown, then lights: higher for more light. */
  lightsOn(amount = 1): void {
    noise(0, 0.05, 0.6, "highpass", 1800, 1200);
    [523, 659, 784, 1047, 1319].slice(0, 2 + amount).forEach((f, i) => tone(f, 0.06 + i * 0.07, 0.45, 0.22, "triangle"));
  },
  thunder(): void {
    noise(0, 0.12, 0.7, "highpass", 3000, 700);
    noise(0.04, 1.5, 0.85, "lowpass", 420, 50);
  },
  powerCut(): void {
    tone(220, 0, 1.1, 0.4, "sawtooth", 32);
    noise(0.1, 1.8, 0.7, "lowpass", 380, 45);
  },
  shield(): void {
    tone(300, 0, 0.5, 0.3, "sine", 900);
    noise(0, 0.3, 0.3, "bandpass", 900, 2400);
  },
  tick(): void {
    tone(980, 0, 0.05, 0.12, "square");
  },
  charge(): void {
    [392, 587, 880].forEach((f, i) => tone(f, i * 0.06, 0.22, 0.18, "square"));
  },
  /** Power back: a rising chord and a street full of people cheering. */
  upNepa(): void {
    noise(0, 0.07, 0.8, "highpass", 1500, 900);
    [262, 392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.08 + i * 0.09, 1.6, 0.2, "triangle"));
    for (let i = 0; i < 7; i++) noise(0.35 + i * 0.16, 1.7, 0.2, "bandpass", 700 + i * 170, 1000 + i * 130, 0.35);
    for (let i = 0; i < 10; i++) {
      const f = 300 + Math.random() * 300;
      tone(f, 0.4 + Math.random() * 1.1, 0.45, 0.05, "sawtooth", f * 1.45);
    }
  },
};
