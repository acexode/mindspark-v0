/**
 * What has been typed and not yet reached the school. One batch goes at a time; what is typed meanwhile waits for the next.
 * An entry leaves only when the server has answered for exactly that value, so "saved" is never said of anything else.
 * When a batch is lost it is tried again, further and further apart, and at once when the connection comes back.
 */
export type Answer =
  /** `again`: entries that were not taken this time and must go once more. */
  | { ok: true; again?: ReadonlySet<string> }
  /** Nothing more can be saved here (handed in, logged out). What is left stays, to be shown. */
  | { ok: false; stop: true; message: string }
  /** The server read it and said no. Not tried again until something changes. */
  | { ok: false; stop: false; message: string };

export interface OutboxState {
  status: "idle" | "sending" | "lost" | "refused" | "stopped";
  /** Entries not saved yet, those being sent included. */
  pending: number;
  message: string | null;
}

interface Options<V> {
  send: (batch: ReadonlyMap<string, V>) => Promise<Answer>;
  /** Called with everything unsent after each change, to keep it on this computer. */
  keep?: (unsent: ReadonlyMap<string, V>) => void;
  quietMs?: number;
  retryMs?: readonly number[];
}

export class Outbox<V> {
  private readonly unsent = new Map<string, V>();
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private failures = 0;
  private now: OutboxState = { status: "idle", pending: 0, message: null };

  constructor(private readonly options: Options<V>) {}

  readonly state = (): OutboxState => this.now;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  has = (key: string): boolean => this.unsent.has(key);
  entries = (): Array<[string, V]> => [...this.unsent];

  put(key: string, value: V): void {
    this.unsent.set(key, value);
    this.changed();
    if (this.now.status !== "stopped") this.later(this.options.quietMs ?? 700);
  }

  drop(key: string): void {
    if (!this.unsent.delete(key)) return;
    this.changed();
  }

  /** Sends everything now. True once nothing is left. */
  async flush(): Promise<boolean> {
    while (this.now.status !== "stopped" && (this.unsent.size > 0 || this.running)) {
      const failed = this.failures;
      await (this.running ?? this.go());
      if (this.failures > failed || this.state().status === "refused") break;
    }
    return this.unsent.size === 0;
  }

  /** The connection is back, or somebody pressed "Try again". */
  retry = (): void => {
    if (this.unsent.size === 0 || this.running) return;
    if (this.now.status === "stopped") this.set({ status: "idle", message: null });
    this.later(0);
  };

  close(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private later(ms: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.go(), ms);
  }

  private go(): Promise<void> {
    this.running ??= this.sendOnce().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async sendOnce(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.unsent.size === 0) return;
    const batch = new Map(this.unsent);
    this.set({ status: "sending", message: null });
    let answer: Answer | null = null;
    try {
      answer = await this.options.send(batch);
    } catch {
      // Lost on the way there or back. Sending the same thing again does no harm.
    }
    if (answer?.ok) {
      this.failures = 0;
      for (const [key, value] of batch) if (Object.is(this.unsent.get(key), value) && !answer.again?.has(key)) this.unsent.delete(key);
      this.changed();
      this.set({ status: "idle", message: null });
      if (this.unsent.size > 0) this.later(this.options.quietMs ?? 700);
      return;
    }
    if (answer) {
      this.set({ status: answer.stop ? "stopped" : "refused", message: answer.message });
      return;
    }
    const waits = this.options.retryMs ?? [2_000, 5_000, 10_000, 20_000];
    const wait = waits[Math.min(this.failures, waits.length - 1)]!;
    this.failures += 1;
    this.set({ status: "lost", message: null });
    this.later(wait);
  }

  private changed(): void {
    this.options.keep?.(this.unsent);
    this.set({});
  }

  private set(patch: Partial<OutboxState>): void {
    this.now = { ...this.now, ...patch, pending: this.unsent.size };
    for (const listener of this.listeners) listener();
  }
}
