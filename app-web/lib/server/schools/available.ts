import { storeMode } from "@/lib/server/db/config";
import { runMode } from "@/lib/server/mode";

/**
 * Schools and parents change several tables together, so they need the database (`MINDSPARK_STORE=db`). Without it, as on
 * a student's own laptop, neither is offered and every one of their pages is "not found".
 */
export const schoolsAvailable = (): boolean => storeMode() === "db";

/**
 * Whether anybody may sign a school up from a browser and wait for our call. Not on a school's own server: that has one
 * school, made on the computer itself (lib/server/hub), and nobody there to phone or approve another.
 */
export const schoolsCanSignUp = (): boolean => schoolsAvailable() && runMode() !== "hub";
