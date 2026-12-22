import { useCallback, useEffect, useRef, useState } from "react";
import { duringMove, type Move } from "@/lib/domain/board/geometry/trials";
import type { BoardStore } from "../engine/board";

const OUT = 850;
const HOLD = 420;
const BACK = 600;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const still = () => document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Acts a check out: the points glide somewhere else and back, and the student sees their construction hold together or
 * come apart. With reduced motion the moved drawing is simply shown for a moment, with nothing gliding.
 */
export function useActing(board: BoardStore) {
  const [acting, setActing] = useState(false);
  const frame = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    clearTimeout(timer.current);
    if (board.state.acting) board.set({ acting: null });
    setActing(false);
  }, [board]);
  useEffect(() => stop, [stop]);

  const play = useCallback(
    (moves: readonly Move[], after: () => void) => {
      stop();
      if (moves.length === 0) return after();
      setActing(true);
      const { geo } = board.state.doc;
      const done = () => {
        stop();
        after();
      };
      if (still()) {
        board.set({ acting: duringMove(geo, moves[0]!, 1) });
        timer.current = setTimeout(done, 1_800);
        return;
      }
      // One move that breaks it is worth a longer look than several that do not.
      const hold = moves.length === 1 ? HOLD * 3 : HOLD;
      const one = OUT + hold + BACK;
      const from = performance.now();
      const step = (now: number) => {
        const t = now - from;
        const i = Math.floor(t / one);
        const move = moves[i];
        if (!move) return done();
        const at = t - i * one;
        const share = at < OUT ? ease(at / OUT) : at < OUT + hold ? 1 : 1 - ease((at - OUT - hold) / BACK);
        board.set({ acting: duringMove(geo, move, share) });
        frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [board, stop],
  );
  return { acting, play, stop };
}
