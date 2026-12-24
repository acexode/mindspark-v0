import { storeMode } from "@/lib/server/db/config";

/**
 * Schools and parents change several tables together, so they need the database (`MINDSPARK_STORE=db`). Without it, as on
 * a student's own laptop, neither is offered and every one of their pages is "not found".
 */
export const schoolsAvailable = (): boolean => storeMode() === "db";
