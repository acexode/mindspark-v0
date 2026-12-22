# Arena live: the four worlds

Rooms of up to 40 students, each on their own device, in two to four teams, playing at the same moment. Built on 22 December 2026 beside Blackout (the single-player Arena). This is the design and the contract for a world.

## How a room works
- A **room** is one value (`LiveRoom`), changed only on the server by `act` (a player did something) and `advance` (time passed). Both are pure, in `app-web/lib/domain/arena-live/`. `lib/server/arena-live/` stores rooms (a file per room, or `arena_rooms`), records answers as practice, and streams each player their own `LiveView` (server-sent events). The browser never sees a key, a profile id or another team's plans.
- Join by code or link. Names are call signs from a list; there is no free text anywhere. Computers can fill seats. The host can shuffle, set two to four teams and change the world between games.
- Two paces. **sprint**: everyone answers their own questions as fast as they like until time runs out. **rounds**: everyone gets the same question at once; it closes when all are in.
- A wrong answer never takes anything from the student or their team's settled score.
- Uneven teams must be fair: use `evenHand()` or a share of the crew, never raw counts.

## A world
1. **Rules**: `lib/domain/arena-live/worlds/<id>.ts` (`WorldRules`), with a test beside it. Deterministic: chance only from the `rng` given or `seededRng(room.seed + …)`. Everything that happens goes through `emit(room, { kind, team, player, value, spot, words })`: the scene acts it out, and `words` (short, plain English) appear in the feed.
2. **Scene**: `features/arena-live/worlds/<id>/` with `scene.ts` (`StageScene`) and as many painter files as needed, each under about 250 lines. Canvas 2D, drawn in code, no images and no library. Paint what does not move into sprites in `resize`; keep `draw` light (a laptop with no graphics card, 40 frames a second). `frame.focus` is the part nothing covers. It must work for two to four teams, 1 to 40 players, a null `game` (the lobby), `still` (no movement: `settle` then one `draw`) and `poster` (no words, no players' marks).
3. **UI**: `index.tsx` exports a `WorldUi`: `Hud` (standings in the world's own form), `Choice`, `keys`, `ending`, `sound`, `tokens`. Registered in `worlds/index.ts`. Styles in `src/worlds/<id>.css`.
4. **Colours** are tokens in `src/tokens.css` (`--lv-*` shared team colours, then the world's own prefix). Six-digit hex only, and no raw colour anywhere else.

Words the student reads: `worlds/meta.ts` (story, how to play, team names).

## The big screen
`/arena/live/<code>/screen` is a room for a projector or TV. It is opened by the room's host from the lobby, and only by them (`ownsRoom`: the profile in the host's seat), and it takes no seat.
- **What it is sent**: `buildScreenView` (`live-view.ts`). `myTeam` is `NO_TEAM` (-1); no question, no choices, no "miss" events, nobody's marks. A world whose state says who was right must hide it in `view(room, null)` (Bronzes empties `by` and the votes, Sky Cities drops `ok`). `screen.test.ts` plays all four worlds and checks this.
- **In a world**: use `isWatching(view)` where a side matters and `isOurs(view, team)` for sounds; give `verdict` (the ending, taking nobody's side) beside `ending`. Words painted in the scene follow `frame.type`, which is above 1 only on a big screen.
- **Sound**: `useSoundtrack` works for it unchanged; its sound choice is kept apart from the player's (`keepSoundApart`). While it is up `view.screen` is true, and players are offered "Effects only" in the lobby.
- The lab: `page=screen` shows it, `screen=1` shows a player's lobby while one is up.

## Looking at it
`node scripts/arena-lab.mjs shot <outDir> 1440x860 "name=world=<id>&teams=3&crew=3&at=60&me=0.8@2,4"` plays a whole room in one page with no server and takes pictures. See `scripts/arena-lab/main.tsx` for the query. Do not start `next dev` or a build for this: the laptop is short of memory.

## The worlds

### The River Chooses (`regatta`, sprint, 4 minutes) — the reference
A canoe race to the sea before sunset. A right answer is a stroke; a power stroke is a harder question for twice the distance; two crewmates right close together are in time with the drum (×1.5); a crew far behind finds fast water (×1.25). First to 1,000 m, or furthest at sunset.

### Bring Them Home (`bronzes`, rounds, 8 questions)
Crews dive for a palace's bronzes, watched by something that sleeps. Push your luck, together.
- Each crew has a **depth** (1 to 5, starting at 1), a **net** (pieces lifted but not safe) and a **home** (pieces safe for good).
- A round: if at least half the crew is right, they lift one piece worth about their depth (fuller marks for a crew that is all right: one more). If fewer, the guardian stirs and takes the net. Home is never touched.
- While the answer is up, each diver votes: `deeper` (depth + 1), `stay`, or `up` (send the net home and rise a step or two). Most votes wins; a tie takes the safer. No votes: stay. Teammates see each other's votes; other crews see only the result.
- The last round is announced: whatever is in the net comes home only if the crew gets it right.
- Pieces: 12 to 16 named by kind (a leopard, a queen mother's head, a plaque, a bell, a cockerel, a bracelet…), each with its own drawing, greater ones deeper. Generic Benin-court kinds of object, treated with respect; never presented as a particular real museum piece.
- **Settled in building:** `up` rises two steps; the extra piece for an all-right crew forgives one miss in five divers. Known: a crew of three does a little worse than a crew of four (two right is half of four), and `stay` is rarely the best vote.
- Score: worth of what is home. The player's `stat` is their share of it.
- Scene: a tall cross-section of the sea, surface light at the top falling to black, crews side by side on their lines, lamps the only light below, jellyfish and shoals, the wreck, and at the bottom the guardian: an eye that opens when woken, and arms that come for the net. A bronze going home rises trailing bubbles to a boat at the surface.

### The Green Wall (`green-wall`, sprint, 4 minutes)
Villages plant back a walking desert on a map of hexagons, seen from above. Territory.
- A hex map of about 60 to 80 tiles (fewer for two teams, symmetrical starts), some rock that cannot be planted, a few **water holes** worth 3 tiles.
- The player's `choice` is a tile id. They may aim at any tile touching their own land; if they have not chosen, or it has gone, the best sensible one is picked for them, so nobody is ever stuck. A right answer plants it. A rival's tile takes two right answers: the first tramples it (marked), the second plants yours; a tile planted again by its owner is mended. Chosen by clicking the map (`pick`), or from the keyboard with the arrow keys or a list, which must be fully usable without a mouse.
- Smaller villages get rain: measured against the biggest crew, it saves up into whole extra tiles planted beside theirs. A village's own tile can never be taken.
- Every 30 s the **sandstorm** blows from one side (announced a tick ahead): planted tiles with fewer than two friendly neighbours go back to sand. Starting tiles are safe.
- Score: tiles held (water holes count 3). `stat`: patches planted.
- Scene: a bright, hot day. Real relief: dunes with wind ripples, soil, then plants that grow up when a tile is taken: each village its own tree (flame tree, baobab, jacaranda, moringa) so teams are told apart by shape as well as colour. Birds and people come back to green land, dust blows, the storm is a wall of sand crossing the map.

### Sky Cities (`sky-cities`, rounds, 8 questions)
Cities in orbit fight over a dying sun. Read the others, and choose together.
- Each city has **shine** 100 to start (its score; it can go above 100, and never below 0) and a shield for this round.
- A player's post, chosen while the answer is up and changeable until they answer: `beam:<team>` (at one rival), `shield`, `mend`. Default `mend`, so right answers count even for someone who never chooses. A right answer powers that post with one share (of about 30 per whole crew; `evenHand`/crew share keeps sizes level).
- Settling: shields first, then beams take shine from their target beyond its shield, and give half of what they take to the city that sent them; mending adds shine directly at about two thirds of a beam's strength. All at once, from the state at the start of the round.
- **Settled in building:** a whole crew all right is worth 40 beam, 40 shield or 28 workshop. A shield keeps half of what it stops, and holds 40% on a wrong answer; without that a shield could never gain and all-beam could not lose. Beam beats workshop, shield beats beam, workshop beats shield (tested for crews of 1, 4 and 10). A dark city relights to at least 12.
- Two **eclipse** rounds (3 and 6) are worth double; the sun is seen going dark.
- A city at 0 goes dark but plays on, and any right answer relights it.
- Teammates see each other's posts as they choose; rivals only when the round is settled.
- Scene: orbit. The Earth's edge below with West Africa's lights, a small failing sun in the middle, the cities round it: each a different silhouette with towers, domes and gardens under glass, windows lit in proportion to shine. Beams, shields and sparks when a round settles, played in order so it can be followed: shields up, beams fire, damage, mending. A city going dark, and coming back, should be felt.
