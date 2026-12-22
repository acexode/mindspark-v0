"use client";

import { regattaUi } from "../regatta";
import type { WorldUi } from "../ui";

/** Not built yet: borrows the river's screens. */
export const greenWallUi: WorldUi = { ...regattaUi, Choice: undefined, Hud: () => null };
