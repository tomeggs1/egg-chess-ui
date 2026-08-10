// Frontend mirror of the backend Xp curve/bands (see XpLevels.java). Level and
// Title are derived from total XP; keep this in sync with the server — it is the
// authority. Used for local/debug derivation and progress rendering.
import type { XpProgress } from "../api/xp";

const MAX_LEVEL = 1000;

// {minLevel, title}, ascending; a level takes the last band whose min it clears.
const BANDS: { min: number; title: string }[] = [
  { min: 1, title: "Page" },
  { min: 5, title: "Squire" },
  { min: 10, title: "Knight" },
  { min: 15, title: "Cavalier" },
  { min: 20, title: "Marshal" },
  { min: 25, title: "Baron" },
  { min: 30, title: "Viscount" },
  { min: 35, title: "Earl" },
  { min: 40, title: "Marquess" },
  { min: 45, title: "Duke" },
  { min: 50, title: "Archduke" },
  { min: 55, title: "Prince" },
  { min: 60, title: "Crown Prince" },
  { min: 70, title: "King" },
  { min: 80, title: "High King" },
  { min: 90, title: "Emperor" },
  { min: 100, title: "Immortal" },
];

/** The Title ladder (ascending): each Title and the level it starts at. */
export const TITLE_BANDS: ReadonlyArray<{ minLevel: number; title: string }> = BANDS.map((b) => ({
  minLevel: b.min,
  title: b.title,
}));

// thresholds[L] = cumulative XP required to REACH level L. thresholds[1] = 0.
const THRESHOLDS: number[] = (() => {
  const t = new Array(MAX_LEVEL + 2).fill(0);
  for (let level = 2; level <= MAX_LEVEL + 1; level++) {
    const k = level - 1; // cost to go from k -> k+1
    const cost = Math.round(100 + 25 * k + 1.5 * k * k);
    t[level] = t[level - 1] + cost;
  }
  return t;
})();

export function cumulativeXpToReach(level: number): number {
  if (level <= 1) return 0;
  return THRESHOLDS[Math.min(level, MAX_LEVEL + 1)];
}

export function levelForXp(totalXp: number): number {
  if (totalXp <= 0) return 1;
  let lo = 1;
  let hi = MAX_LEVEL;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (THRESHOLDS[mid] <= totalXp) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function titleForLevel(level: number): string {
  let title = BANDS[0].title;
  for (const b of BANDS) {
    if (level >= b.min) title = b.title;
    else break;
  }
  return title;
}

/** Derive the full progress shape (matching the API) from a total XP value. */
export function xpProgress(totalXp: number): XpProgress {
  const total = Math.max(0, Math.round(totalXp));
  const level = levelForXp(total);
  const start = cumulativeXpToReach(level);
  const nextStart = cumulativeXpToReach(level + 1);
  return {
    totalXp: total,
    level,
    title: titleForLevel(level),
    xpIntoLevel: total - start,
    xpForNextLevel: nextStart - start,
    nextLevel: level + 1,
    nextTitle: titleForLevel(level + 1),
  };
}
