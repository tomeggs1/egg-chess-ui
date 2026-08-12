// Read access to the public leaderboards (one pool = variant + speed).
import { api } from "./client";

/** Speed bucket a rating pool is keyed by — mirrors the server's TimeCategory. */
export type RankingSpeed = "LIGHTNING" | "QUICK" | "LONG";

/** One leaderboard row; self-contained so it renders without a follow-up call. */
export interface RankingEntry {
  rank: number;
  playerId: number;
  username: string;
  country: string | null;
  avatarKey: string | null;
  rating: number;
  ratingDeviation: number;
  gamesPlayed: number;
  peakRating: number;
}

/** One page of a pool's leaderboard. */
export interface RankingsPage {
  variant: string;
  speed: RankingSpeed;
  limit: number;
  offset: number;
  /** Players meeting the games-played floor in this pool — for "showing X of N". */
  totalEligible: number;
  entries: RankingEntry[];
}

export interface RankingsQuery {
  variant: string;
  speed: RankingSpeed;
  limit?: number;
  offset?: number;
}

/** Fetch one page of the leaderboard for a (variant, speed) pool. Public. */
export function fetchRankings({ variant, speed, limit, offset }: RankingsQuery): Promise<RankingsPage> {
  const params = new URLSearchParams({ variant, speed });
  if (limit != null) params.set("limit", String(limit));
  if (offset != null) params.set("offset", String(offset));
  return api.get<RankingsPage>(`/api/rankings?${params.toString()}`);
}

// ---------------------------------------------------------------------------
// Puzzle leaderboard
//
// No speed dimension, unlike the game board above: puzzles are untimed, so a puzzle rating
// pools by variant alone. Only "standard" has puzzles today — the server answers 400 for any
// other variant rather than handing back an empty board.
// ---------------------------------------------------------------------------

/** One row of the puzzle leaderboard. */
export interface PuzzleRankingEntry {
  /** 1-based and absolute across pages. 0 on the `me` row when below the rated floor. */
  rank: number;
  playerId: number;
  username: string;
  country: string | null;
  avatarKey: string | null;
  rating: number;
  peakRating: number;
  puzzlesRated: number;
}

export interface PuzzleRankingsPage {
  variant: string;
  limit: number;
  offset: number;
  /** Players past the rated-puzzle floor — for "showing X of N". */
  totalEligible: number;
  /** The floor itself, so the empty state can name it without hardcoding a number. */
  minRatedPuzzles: number;
  entries: PuzzleRankingEntry[];
  /**
   * The caller's own standing, for pinning below the page when they're outside it. Null when
   * signed out; `rank` is 0 when they haven't reached `minRatedPuzzles` yet, since there is no
   * meaningful rank on a board they aren't on.
   */
  me: PuzzleRankingEntry | null;
}

export interface PuzzleRankingsQuery {
  limit?: number;
  offset?: number;
}

/** Fetch one page of the puzzle leaderboard. Public; `me` needs a session. */
export function fetchPuzzleRankings({ limit, offset }: PuzzleRankingsQuery): Promise<PuzzleRankingsPage> {
  const params = new URLSearchParams();
  if (limit != null) params.set("limit", String(limit));
  if (offset != null) params.set("offset", String(offset));
  const query = params.toString();
  return api.get<PuzzleRankingsPage>(`/api/rankings/puzzles${query ? `?${query}` : ""}`);
}
