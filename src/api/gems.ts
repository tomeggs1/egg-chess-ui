// Gems — the meta-currency. Spent on hints and streak repair, earned from the
// daily puzzle, Academy mastery levels and XP level-ups.
//
// The balance is a server-owned counter; nothing here computes it. Prices live in
// `src/gems/prices.ts` so a button can show a cost before the click, but the
// server is what actually charges and it answers 402 when the balance is short.
import { api } from "./client";

export interface GemBalance {
  balance: number;
}

export const fetchGems = () => api.get<GemBalance>("/api/gems");

/**
 * Gems granted by a single event — the payload for a "you earned gems" moment,
 * alongside `XpAward`. `amount` is the total for the event (a daily solve folds in
 * its clean bonus, any streak milestone, and whatever the resulting XP level-ups
 * paid) and `balance` is the state after it.
 *
 * Null on a response when the event granted nothing, so "no gems" and "no field"
 * are the same case.
 */
export interface GemAward {
  amount: number;
  balance: number;
}

/**
 * One row of the gem ledger. `amount` is NEGATIVE for a spend, so the feed reads
 * as a statement. `sourceClass` groups without needing to know every `sourceType`.
 */
export interface GemHistoryEntry {
  amount: number;
  balanceAfter: number;
  sourceClass: "EARNED" | "SPENT" | "PURCHASED" | "ADJUSTMENT";
  sourceType: string; // SIGNUP_GRANT | DAILY_PUZZLE | ACADEMY_MASTERY_LEVEL | XP_LEVEL_UP | HINT | STREAK_REPAIR | ...
  reason: string;
  createdAt: string; // ISO-8601 instant
}

export function fetchGemHistory({ limit, offset }: { limit: number; offset: number }): Promise<GemHistoryEntry[]> {
  return api.get<GemHistoryEntry[]>(`/api/gems/history?limit=${limit}&offset=${offset}`);
}

/**
 * Outcome of a purchased streak repair: the day bought back, the streak it
 * restored, and the balance left — so the caller needs no follow-up fetch.
 */
export interface StreakRepairResult {
  repairedDate: string; // ISO-8601 date
  currentStreak: number;
  todaySolved: boolean;
  gemBalance: number;
}

/**
 * Buys back yesterday's missed daily. Only call when the streak response offers a
 * `repairableDate` — otherwise this answers 409. A short balance answers 402.
 */
export const repairStreak = () => api.post<StreakRepairResult>("/api/puzzles/daily/streak/repair");
