import type { LiveView } from "@/lib/domain/arena-live/live-view";
import type { LiveRoom } from "@/lib/domain/arena-live/types";
import { watchRoom } from "./store";

/** Never more than this often to one screen: a room of forty can change many times a second. */
const GAP_MS = 120;
const ALIVE_MS = 12_000;

interface Watcher {
  /** The room as this one may see it; null when they no longer may. */
  view: (room: LiveRoom) => LiveView | null;
  /** Called now and then while they are here. */
  alive: () => Promise<unknown>;
  closed?: () => Promise<unknown>;
}

/** A room as server-sent events, for one watcher: the whole view every time something changes. */
export function streamRoom(request: Request, code: string, watcher: Watcher): Response {
  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let latest: LiveRoom | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let closed = false;
      const write = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };
      const flush = () => {
        timer = null;
        if (!latest) return;
        const view = watcher.view(latest);
        write(view ? `data: ${JSON.stringify(view)}\n\n` : "event: gone\ndata: {}\n\n");
      };
      const unwatch = await watchRoom(code, (room) => {
        latest = room;
        timer ??= setTimeout(flush, GAP_MS);
      });
      const alive = setInterval(() => {
        write(": here\n\n");
        void watcher.alive().catch(() => undefined);
      }, ALIVE_MS);
      stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(alive);
        if (timer) clearTimeout(timer);
        unwatch?.();
        void watcher.closed?.().catch(() => undefined);
        try {
          controller.close();
        } catch {
          // Already closed by the browser going away.
        }
      };
      request.signal.addEventListener("abort", stop);
      if (request.signal.aborted) stop();
    },
    cancel: () => stop(),
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
}
