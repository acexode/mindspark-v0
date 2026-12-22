"use client";

import type { WorldId } from "@/lib/domain/arena-live/types";
import { bronzesUi } from "./bronzes";
import { greenWallUi } from "./green-wall";
import { regattaUi } from "./regatta";
import { skyCitiesUi } from "./sky-cities";
import type { WorldUi } from "./ui";

const UI: Record<WorldId, WorldUi> = { regatta: regattaUi, bronzes: bronzesUi, "green-wall": greenWallUi, "sky-cities": skyCitiesUi };

export function uiOf(world: WorldId): WorldUi {
  return UI[world];
}
