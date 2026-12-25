import type { OfflineState } from "./device";

/** The first topic ever saved here: the offline page and its fonts come before it, and there is no counting them. */
export const isSettingUp = ({ saved, busy }: Pick<OfflineState, "saved" | "busy">): boolean => saved.length === 0 && busy.length > 0 && busy.every((topic) => topic.done === 0);
