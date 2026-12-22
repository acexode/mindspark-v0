import type { NextRequest } from "next/server";
import { readCode } from "@/lib/domain/arena-live/names";
import type { LiveRoom } from "@/lib/domain/arena-live/types";
import { liveView, seatOf } from "@/lib/server/arena-live/play";
import { keepAlive, watchRoom } from "@/lib/server/arena-live/store";
import { currentSessionId } from "@/lib/server/profile/store";

export const dynamic = "force-dynamic";
/** Hosted functions stop a long response; the browser reconnects by itself and is sent the whole view again. */
export const maxDuration = 300;

/** Never more than this often to one screen: a room of forty can change many times a second. */
const GAP_MS = 120;
const ALIVE_MS = 12_000;

/** The live view of a room for one player, as server-sent events. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const [profileId, { code: raw }] = await Promise.all([currentSessionId(), params]);
  const code = readCode(raw);
  const seat = profileId && code ? await seatOf(profileId, code) : null;
  // 204 tells an EventSource to stop trying.
  if (!code || !seat) return new Response(null, { status: 204 });
  const { playerId } = seat;
  await keepAlive(code, playerId);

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
        const gone = !latest.players.some((p) => p.id === playerId && !p.left);
        write(gone ? "event: gone\ndata: {}\n\n" : `data: ${JSON.stringify(liveView(latest, playerId))}\n\n`);
      };
      const unwatch = await watchRoom(code, (room) => {
        latest = room;
        timer ??= setTimeout(flush, GAP_MS);
      });
      const alive = setInterval(() => {
        write(": here\n\n");
        void keepAlive(code, playerId).catch(() => undefined);
      }, ALIVE_MS);
      stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(alive);
        if (timer) clearTimeout(timer);
        unwatch?.();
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
