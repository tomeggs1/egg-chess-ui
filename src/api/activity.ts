import { api } from "./client";

/** One calendar day's activity (mirrors ActivityStatsResponse.DayActivity). */
export interface ActivityDay {
  date: string; // "YYYY-MM-DD"
  games: number;
  puzzles: number;
}

/**
 * The Activity tab of the Stats page (mirrors ActivityStatsResponse).
 *
 * `totalPuzzles` combines daily-puzzle and Academy puzzle solves at the
 * individual-puzzle level; `academySessions` is a separate, coarser count
 * (training sessions, not puzzles) — the two are deliberately not the same unit.
 */
export interface ActivityStats {
  totalGames: number;
  totalPuzzles: number;
  academySessions: number;
  /** Lifetime — not scoped to the `days` window below. */
  activeDays: number;
  /** One entry per calendar day in the shown window (oldest first), including zero-activity days. */
  days: ActivityDay[];
}

export function fetchActivityStats(): Promise<ActivityStats> {
  return api.get<ActivityStats>("/api/activity/stats");
}
