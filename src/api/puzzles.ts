// Daily puzzle API. The solution is never sent up front: the server reveals each
// opponent reply only after a correct move (see PuzzleDailyService).
import { api } from "./client";
import type { GemAward } from "./gems";
import type { XpAward } from "./xp";

export type PuzzleStatus = "NOT_STARTED" | "IN_PROGRESS" | "SOLVED" | "FAILED";

/**
 * A puzzle-rating movement from one puzzle. Mirrors the server's PuzzleRatingChangeDto.
 *
 * `rating` is the state AFTER the puzzle — derive the before as `rating - delta`. `outcome`
 * saves the client re-implementing the score rule: a clean solve is a win, a solve with
 * slips inside tolerance is a draw, and too many slips, any hint or a skip is a loss.
 *
 * `provisional` is true while the player is short of the leaderboard's rated-puzzle floor,
 * when the number moves in large steps and they aren't ranked yet. Worth saying out loud —
 * otherwise early swings look like a bug.
 */
export interface PuzzleRatingChange {
  rating: number;
  delta: number;
  outcome: "win" | "draw" | "loss";
  puzzlesRated: number;
  provisional: boolean;
}

export interface DailyPuzzle {
  puzzleDate: string; // ISO date, e.g. "2026-07-28"
  initialFen: string;
  opponentFirstMove: string; // the setup move (auto-played), UCI
  solverColor: "white" | "black";
  rating: number;
  featuredTheme: string | null;
  status: PuzzleStatus;
  movesPlayed: string[]; // confirmed moves after the setup move; full line once solved/failed
  wrongMoves: number;
  hintsUsed: number;
  solveMs: number | null;
  /**
   * Puzzle-rating movement this attempt caused, or null if it hasn't been rated yet.
   *
   * Lets a REVISITED day show what its puzzle was worth. Only the delta, deliberately: the
   * current rating paired with an old delta would read as though the old puzzle produced it.
   */
  ratingDelta: number | null;
}

export interface PuzzleMoveResult {
  result: "correct" | "wrong" | "solved" | "failed";
  solved: boolean;
  opponentReply: string | null; // present on "correct" — animate this reply
  wrongMoves: number;
  solveMs: number | null; // present on "solved"
  cleanSolve: boolean | null; // present on "solved"
  xpAward: XpAward | null; // XP earned; present only on a fresh "solved"
  /**
   * The puzzle-rating movement, present only on a fresh "solved" that wasn't already rated.
   *
   * Null when the player took a hint earlier: that settles the puzzle as a loss the moment
   * it's revealed, so the rating had already moved before this solve. The hint response
   * deliberately doesn't report it either — the cost is communicated up front instead.
   */
  puzzleRating: PuzzleRatingChange | null;
  /**
   * Gems earned, present only on a fresh "solved". One figure for the whole event:
   * the solve, the clean bonus, any streak milestone, and whatever the resulting XP
   * level-ups paid.
   */
  gemAward: GemAward | null;
}

export interface PuzzleHint {
  fromSquare: string; // e.g. "e2" — which piece to move
  toSquare: string | null; // e.g. "e4" — where it moves; null until level 2
  level: number; // 1 (piece) or 2 (destination)
  hintsUsed: number;
  /**
   * Gems this reveal cost — 0 when it was free, which happens once a puzzle has spent
   * its charged levels (the daily's hint level resets each ply, so later plies still
   * escalate but no longer bill). See `gems/prices.ts`.
   */
  gemsSpent: number;
  /** Balance after the reveal, so taking a hint needs no follow-up fetch. */
  gemBalance: number;
}

export interface DailyStreak {
  currentStreak: number;
  todaySolved: boolean;
  /**
   * The day a streak repair would buy back, or null when no repair is on offer —
   * nothing missing, no streak behind the gap, or this month's allowance spent. The
   * server computes this with the same code that enforces the purchase, so a
   * non-null value here will not be rejected: use it as the condition for showing
   * the button rather than POSTing to find out.
   */
  repairableDate: string | null; // "YYYY-MM-DD"
  /** Repairs left this calendar month, whether or not one currently applies. */
  repairsRemainingThisMonth: number;
}

// A date (YYYY-MM-DD) targets a past puzzle via /daily/{date}; omitting it hits
// /daily (today). Past days are playable but never affect the streak (the server
// counts only on-the-day solves).
export const fetchDailyPuzzle = (date?: string) =>
  api.get<DailyPuzzle>(date ? `/api/puzzles/daily/${date}` : "/api/puzzles/daily");

export const fetchDailyStreak = () => api.get<DailyStreak>("/api/puzzles/daily/streak");

export interface DailyHistoryEntry {
  date: string; // "YYYY-MM-DD"
  /**
   * IN_PROGRESS | SOLVED | FAILED, or NOT_STARTED for a day that exists in this list
   * ONLY because it was repaired — a repaired day usually has no attempt at all.
   */
  status: PuzzleStatus;
  cleanSolve: boolean;
  solveMs: number | null;
  /**
   * Bought back with a streak repair. Orthogonal to `status`: a day can be repaired
   * after being left IN_PROGRESS, and a repaired day must NOT be drawn as solved —
   * it counts for the streak, not as a solve.
   */
  repaired: boolean;
}

/** The caller's daily results in an inclusive date range (for the calendar). */
export const fetchDailyHistory = (from: string, to: string) =>
  api.get<DailyHistoryEntry[]>(`/api/puzzles/daily/history?from=${from}&to=${to}`);

export const submitPuzzleMove = (move: string, date?: string) =>
  api.post<PuzzleMoveResult>(date ? `/api/puzzles/daily/${date}/move` : "/api/puzzles/daily/move", { move });

export const requestPuzzleHint = (date?: string) =>
  api.post<PuzzleHint>(date ? `/api/puzzles/daily/${date}/hint` : "/api/puzzles/daily/hint");
