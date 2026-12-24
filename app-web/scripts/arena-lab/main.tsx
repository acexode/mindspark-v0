import { createRoot } from "react-dom/client";
import { act, join, leads, type LiveAction } from "@/lib/domain/arena-live/act";
import { advance } from "@/lib/domain/arena-live/engine";
import { buildLiveView, buildScreenView, type CardLookup } from "@/lib/domain/arena-live/live-view";
import { COUNTDOWN_MS, type LiveRoom as Room, type RoomCard, type WorldId } from "@/lib/domain/arena-live/types";
import { LiveRoom } from "@/features/arena-live/room/live-room";
import { ClassScreen } from "@/features/arena-live/screen/class-screen";
import { Stage } from "@/features/arena-live/stage/stage";
import { Hall } from "@/features/arena-live/hall/hall";
import { WorldSetup } from "@/features/arena-live/hall/world-setup";
import { uiOf } from "@/features/arena-live/worlds";

/**
 * The arena lab: a whole live room inside one browser tab, with no server, for building and looking at worlds.
 *   ?world=regatta&teams=3&crew=3     who is playing (everyone but you is a computer)
 *   &at=90                            skip ahead this many seconds
 *   &stage=lobby|play|over            where to start (play)
 *   &speed=4                          run the clock faster
 *   &me=0.8                           play my seat too, right this often (omit to play it yourself)
 *   &page=hall|setup|screen           the Arena's front page, this world's own page, or the class's big screen
 *   &screen=1                         as if the host's big screen were up, seen from a player's side
 *   &poster=1                         only the scene, as on the Arena's front page
 * window.lab holds { room(), say(action), skip(seconds) } for scripts.
 */
const q = new URLSearchParams(location.search);
const world = (q.get("world") ?? "regatta") as WorldId;
const teams = Number(q.get("teams") ?? 2);
const crew = Number(q.get("crew") ?? 2);
const speed = Number(q.get("speed") ?? 1);
const stage = q.get("stage") ?? "play";
const mine = q.get("me") === null ? null : Number(q.get("me"));

const SAMPLES: Array<[string, string, string, string, string, string]> = [
  ["Solve $2x + 5 = 17$.", "$x = 6$", "$x = 11$", "$x = 12$", "$x = 7$", "Take 5 from both sides to get $2x = 12$, then divide by 2."],
  ["A car covers 150 km in 2.5 hours. What is its average speed?", "60 km/h", "75 km/h", "375 km/h", "50 km/h", "Speed is distance over time: $150 \\div 2.5 = 60$."],
  ["Which of these is a prime number?", "53", "51", "57", "87", "51, 57 and 87 are all multiples of 3."],
  ["Factorise $x^2 - 9$.", "$(x-3)(x+3)$", "$(x-3)^2$", "$(x-9)(x+1)$", "$x(x-9)$", "It is a difference of two squares: $a^2 - b^2 = (a-b)(a+b)$."],
  ["The angles of a triangle are in the ratio 2 : 3 : 4. Find the largest angle.", "$80^\\circ$", "$60^\\circ$", "$90^\\circ$", "$40^\\circ$", "The parts add to 9, so one part is $20^\\circ$ and the largest is $4 \\times 20^\\circ$."],
  ["Simplify $\\dfrac{3}{4} + \\dfrac{2}{3}$.", "$\\dfrac{17}{12}$", "$\\dfrac{5}{7}$", "$\\dfrac{5}{12}$", "$\\dfrac{6}{7}$", "Over 12, the fractions are $\\frac{9}{12}$ and $\\frac{8}{12}$."],
];
const sample = (id: string) => SAMPLES[Number(id.slice(1)) % SAMPLES.length]!;
const lookup: CardLookup = (id) => {
  const s = sample(id);
  return { id, stem: s[0], options: ["a", "b", "c", "d"].map((o, i) => ({ id: o, text: s[i + 1]! })), explanation: s[5] };
};
const cards: RoomCard[] = Array.from({ length: 60 }, (_, i) => ({ id: `q${i}`, difficulty: ((i % 3) + 1) as 1 | 2 | 3, order: [["a", "c", "b", "d"], ["b", "a", "d", "c"], ["d", "c", "a", "b"]][i % 3]!, key: "a", graceMs: 3_000, limitMs: 22_000 }));

let skipped = 0;
const born = Date.now();
const clock = () => born + (Date.now() - born) * speed + skipped;
const ME = "me";

let room: Room = {
  code: "KNR47", world, status: "lobby", hostId: ME, level: "secondary", classLevel: "SS2", subjectId: "s", teamCount: teams, players: [], seed: q.get("seed") ?? "lab", version: 0,
  createdAt: born, cards, game: null, feed: [], eventCount: 0, games: 0, screenAt: q.get("screen") ? born + 86_400_000 : undefined,
};
const alive = () => (room = { ...room, players: room.players.map((p) => (p.bot === undefined ? { ...p, seenAt: clock() } : p)) });
const say = (action: LiveAction) => {
  const out = act(advance(alive(), clock()), ME, action, clock());
  room = out.room;
  tell();
  return out.error;
};
const watching = q.get("page") === "screen";
const view = () => (watching ? buildScreenView(room, "Mathematics: Algebra", clock()) : buildLiveView(room, ME, leads(room, ME, clock()), "Mathematics: Algebra", lookup, clock()));

room = join(room, "profile", ME, clock()).room;
for (let i = 1; i < teams * crew; i++) room = act(room, ME, { do: "add-bot", team: i % teams, level: (["fair", "strong", "easy"] as const)[i % 3]! }, clock()).room;

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());

/** Plays the student's own seat, for looking at a game without sitting through it. */
let due = 0;
let turn = -1;
function playMine(now: number): void {
  if (mine === null || room.status !== "running" || !room.begun) return;
  const me = room.players.find((p) => p.id === ME)!;
  const n = me.run ? me.run.n : (room.round?.index ?? 0);
  const card = me.run ? me.run.card : room.round?.phase === "question" && !me.answer ? room.round.index % cards.length : null;
  if (card === null) {
    if (me.run && now > me.run.opensAt) room = act(room, ME, { do: "next" }, now).room;
    return;
  }
  if (turn !== n) {
    turn = n;
    due = now + 5_000 + Math.random() * 5_000;
  }
  if (now >= due) room = act(room, ME, { do: "answer", n, optionId: Math.random() < mine ? "a" : "b" }, now).room;
}

function skip(seconds: number): void {
  for (let i = 0; i < seconds * 4; i++) {
    skipped += 250;
    room = advance(alive(), clock());
    playMine(clock());
  }
  tell();
}

if (stage !== "lobby") {
  room = act(room, ME, { do: "start" }, clock()).room;
  if (stage !== "count") skip(COUNTDOWN_MS / 1000 + 0.5);
  if (stage === "over") for (let i = 0; i < 200 && room.status === "running"; i++) skip(5);
  else skip(Number(q.get("at") ?? 0));
}
window.setInterval(() => {
  const before = room.version;
  room = advance(alive(), clock());
  playMine(clock());
  if (room.version !== before || room.round) tell();
}, 200);

const reply = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }));
const realFetch = window.fetch.bind(window);
window.fetch = (url, init) => {
  if (String(url).startsWith("/sounds/")) return realFetch(url);
  const action = JSON.parse(String((init as RequestInit).body)) as LiveAction | { do: "collect" };
  if (action.do === "collect") return reply({ ok: true });
  const error = say(action);
  return reply(error ? { error } : view());
};
class FakeSource {
  static CLOSED = 2;
  readyState = 1;
  onmessage: ((e: { data: string }) => void) | null = null;
  onopen: (() => void) | null = null;
  private push = () => this.onmessage?.({ data: JSON.stringify(view()) });
  constructor() {
    listeners.add(this.push);
  }
  addEventListener(): void {}
  close(): void {
    listeners.delete(this.push);
  }
}
Object.assign(window, { EventSource: FakeSource, lab: { room: () => room, say, skip } });
if (speed !== 1) Date.now = ((real) => () => born + (real.call(Date) - born) * speed)(Date.now);

const root = createRoot(document.getElementById("root")!);
if (q.get("page") === "hall") root.render(<Hall join={async () => ({ error: "There are no rooms in the lab." })} records={{ regatta: "1,240 m paddled, 2 wins", blackout: "3 cities with light" }} start={q.get("start") === "blackout" ? "blackout" : world} />);
else if (q.get("page") === "setup") {
  const topics = ["Algebra", "Geometry", "Statistics"].map((name) => ({ id: name, name, questions: 60 }));
  root.render(<WorldSetup world={world} subjects={["Mathematics", "Physics", "English Language", "Economics", "Biology"].map((name, i) => ({ id: name, name, mine: i < 4, topics }))} record="You: 1,240 m paddled in 3 games." />);
} else if (watching) root.render(<ClassScreen first={view()} address="192.168.1.20:3000/arena" link="http://192.168.1.20:3000/join/room/ABC34" />);
else if (q.get("poster")) {
  const ui = uiOf(world);
  root.render(<Stage world={ui} view={view()} poster className="lab-poster" />);
} else root.render(<LiveRoom first={view()} link="http://192.168.1.20:3000/join/room/ABC34" />);
