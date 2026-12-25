import type { SchoolClass } from "./types";

/** "Zaria, Kaduna": a town with the same name as its region is said once. */
export const placeWords = ({ town, region }: { town: string; region: string }) => (town.toLowerCase() === region.toLowerCase() ? town : `${town}, ${region}`);

/** "SS2 Gold", or "SS2" when the class has no arm. `levelName` is the country's name for the level. */
export function schoolClassName(levelName: string, arm: string): string {
  return arm ? `${levelName} ${arm}` : levelName;
}

/** Youngest first, in the country's own order, then by arm. */
export function inSchoolOrder<T extends Pick<SchoolClass, "level" | "arm">>(classes: readonly T[], levels: readonly string[]): T[] {
  return [...classes].sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level) || a.arm.localeCompare(b.arm, "en", { numeric: true }));
}
