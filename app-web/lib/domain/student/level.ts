/** XP needed per level. Kept simple and explainable: every 250 XP is a level. */
export const XP_PER_LEVEL = 250;

export interface LevelProgress {
  level: number;
  /** XP earned inside the current level. */
  into: number;
  /** XP still needed to reach the next level. */
  toNext: number;
  /** 0–100 progress through the current level. */
  percent: number;
}

export function levelProgress(xp: number): LevelProgress {
  const safe = Math.max(0, Math.floor(xp));
  const into = safe % XP_PER_LEVEL;
  return {
    level: Math.floor(safe / XP_PER_LEVEL) + 1,
    into,
    toNext: XP_PER_LEVEL - into,
    percent: Math.round((into / XP_PER_LEVEL) * 100),
  };
}
