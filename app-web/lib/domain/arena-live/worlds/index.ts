import type { WorldId, WorldRules } from "../types";
import { bronzes } from "./bronzes";
import { greenWall } from "./green-wall";
import { regatta } from "./regatta";
import { skyCities } from "./sky-cities";

/** Every world's rules. The game state's type is the world's own business, so it is unknown from here on. */
const RULES = { regatta, bronzes, "green-wall": greenWall, "sky-cities": skyCities } as unknown as Record<WorldId, WorldRules>;

export function rulesOf(world: WorldId): WorldRules {
  return RULES[world];
}
