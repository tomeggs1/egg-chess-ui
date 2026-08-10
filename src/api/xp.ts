// XP progression. Level and Title are derived server-side from total XP; this
// endpoint returns the current standing plus progress toward the next level.
import { api } from "./client";

export interface XpProgress {
  totalXp: number;
  level: number;
  title: string;
  xpIntoLevel: number;
  xpForNextLevel: number;
  nextLevel: number;
  nextTitle: string;
}

export const fetchXp = () => api.get<XpProgress>("/api/xp");

/**
 * XP granted by a single event (a completed game, a solved daily puzzle) — the
 * payload for the "you earned XP" moment. `amount` is the total granted; the
 * rest is the state AFTER the award. Pre-award total = `totalXp - amount`.
 */
export interface XpAward {
  amount: number;
  totalXp: number;
  level: number;
  title: string;
  leveledUp: boolean;
}

/** One row of the Experience leaderboard (level/Title derived server-side). */
export interface XpLeaderboardEntry {
  rank: number;
  playerId: number;
  username: string;
  avatarKey: string | null;
  totalXp: number;
  level: number;
  title: string;
}

/** A page of the Experience leaderboard, plus the caller's own standing (`me`). */
export interface XpLeaderboard {
  limit: number;
  offset: number;
  total: number;
  entries: XpLeaderboardEntry[];
  me: XpLeaderboardEntry | null;
}

export function fetchXpLeaderboard({ limit, offset }: { limit?: number; offset?: number }): Promise<XpLeaderboard> {
  const params = new URLSearchParams();
  if (limit != null) params.set("limit", String(limit));
  if (offset != null) params.set("offset", String(offset));
  const q = params.toString();
  return api.get<XpLeaderboard>(`/api/xp/leaderboard${q ? `?${q}` : ""}`);
}

/** One entry in the player's XP history (newest first). `reason` is display-ready. */
export interface XpHistoryEntry {
  amount: number;
  balanceAfter: number;
  sourceType: string; // RATED_GAME | FIRST_WIN_OF_DAY | DAILY_PUZZLE | DAILY_STREAK_MILESTONE
  reason: string;
  createdAt: string; // ISO-8601 instant
  levelAfter: number;
  leveledUp: boolean; // this award crossed into levelAfter
}

export function fetchXpHistory({ limit, offset }: { limit: number; offset: number }): Promise<XpHistoryEntry[]> {
  return api.get<XpHistoryEntry[]>(`/api/xp/history?limit=${limit}&offset=${offset}`);
}
