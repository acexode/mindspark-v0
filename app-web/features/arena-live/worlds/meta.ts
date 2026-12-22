import type { WorldId } from "@/lib/domain/arena-live/types";
import { CREWS } from "@/lib/domain/arena-live/worlds/bronzes";

/** What each world is, in words. Pages on the server read this; the drawing is in each world's own folder. */
export interface WorldMeta {
  id: WorldId;
  name: string;
  /** One line under the name. */
  line: string;
  /** The story, told before a game. */
  story: string;
  /** How to play, three short points. */
  how: [string, string, string];
  teams: [string, string, string, string];
  /** What a team is called: "canoe", "crew". */
  side: string;
  length: string;
  /** A student's own total in this world: "1,240 m paddled". */
  stat: (n: number) => string;
  /** How far one team is ahead of another, after "in front by": "40 m". */
  gap: (n: number) => string;
  /** Where the question sits. "side" leaves the scene the full height on a wide screen. */
  dock: "bottom" | "side";
}

const n = (value: number) => value.toLocaleString("en-NG");

export const WORLDS: Record<WorldId, WorldMeta> = {
  regatta: {
    id: "regatta",
    name: "The River Chooses",
    line: "Race your canoe to the sea before the sun goes down.",
    story: "Once in a hundred years the great river gets up and chooses a new bed. It will run past the town whose canoe reaches the sea first. Every crew is on the water, the drums have started, and the sun is already low.",
    how: ["Everyone paddles at once. Each right answer is a stroke.", "Take a power stroke: a harder question that goes twice as far.", "Answer close together and you are in time with the drum, which carries you half as far again."],
    teams: ["Kingfisher", "Crocodile", "Manatee", "Hornbill"],
    side: "canoe",
    length: "4 minutes",
    stat: (v) => `${n(v)} m paddled`,
    gap: (v) => `${n(v)} m`,
    dock: "bottom",
  },
  bronzes: {
    id: "bronzes",
    name: "Bring Them Home",
    line: "Dive for the lost bronzes, and know when to come up.",
    story: "A ship went down in the Gulf of Guinea with a palace’s bronzes in her hold. They have lain in the dark ever since, and something down there has grown fond of them. Tonight the divers go in. The deeper you go, the greater the piece, and the nearer you are to her.",
    how: ["Everyone gets the same question. If half your crew is right, you lift a piece into the net.", "Then vote: dive deeper for greater pieces, stay, or send the net up.", "A bad round wakes the guardian and she takes what is in the net. What you have sent up is home for good."],
    teams: CREWS,
    side: "crew",
    length: "8 rounds, about 6 minutes",
    stat: (v) => `${n(v)} worth of bronzes brought home`,
    gap: (v) => n(v),
    dock: "side",
  },
  "green-wall": {
    id: "green-wall",
    name: "The Green Wall",
    line: "Plant the desert back, one patch at a time.",
    story: "The desert has started to walk. Every year it takes another village’s farms. So the villages have made a bargain: whoever plants the most of the land keeps the name of the forest. The wind is the desert’s, but the rain is on your side.",
    how: ["Choose a patch next to your own, answer, and it turns green. A water hole counts as three.", "You can plant over another village’s patch, but it takes two right answers.", "Every 30 seconds a sandstorm takes the patches that stand alone. Keep yours joined up."],
    teams: ["Flame Tree", "Baobab", "Jacaranda", "Moringa"],
    side: "village",
    length: "4 minutes",
    stat: (v) => `${n(v)} patches planted`,
    gap: (v) => (v === 1 ? "1 patch" : `${n(v)} patches`),
    dock: "side",
  },
  "sky-cities": {
    id: "sky-cities",
    name: "Sky Cities",
    line: "Four cities in orbit, one sun, not enough light to go round.",
    story: "The year is 2160 and the great cities have moved up above the clouds. They share one small sun, and tonight it is failing. Whichever city shines brightest when it goes out will be given the new one. The others have thought of that too.",
    how: ["Choose a post: a beam at one city, the shield or the workshop. A right answer powers it.", "A beam takes light and you keep half. A shield stops beams and keeps half. The workshop adds a little that nobody can stop.", "Your crew sees your post, rivals do not. Rounds 3 and 6 are eclipses and count double."],
    teams: ["Eko", "Nok", "Zazzau", "Oyo"],
    side: "city",
    length: "8 rounds, about 6 minutes",
    stat: (v) => `${n(v)} power sent`,
    gap: (v) => n(v),
    dock: "bottom",
  },
};
