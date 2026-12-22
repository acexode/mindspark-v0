import { settle, type Report } from "@/lib/domain/arena-live/worlds/sky-cities";

/** What a poster shows: one good round, over and over. A beam gets through, another breaks on a shield. */
const none = [0, 0, 0, 0];
export const DEMO: Report = {
  round: 0,
  at: 0,
  double: false,
  posts: [],
  ...settle([190, 120, 150, 105], [
    { shield: 0, mend: 20, beams: [0, 0, 40, 0], right: true },
    { shield: 0, mend: 0, beams: [0, 0, 0, 34], right: true },
    { shield: 0, mend: 24, beams: none, right: true },
    { shield: 40, mend: 0, beams: none, right: true },
  ]),
};
export const DEMO_MS = 8_500;
/** The moment held when nothing may move: the first beam, landed. */
export const DEMO_SHOWN = 900 + 1_250 * 0.6;
