import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  fetchPuzzleRankings,
  fetchRankings,
  type PuzzleRankingsQuery,
  type RankingsQuery,
} from "../api/rankings";

// Query keys namespaced by the full query (variant + speed + paging), so
// switching pool or page starts a fresh cache entry.
export const rankingKeys = {
  all: ["rankings"] as const,
  list: (q: RankingsQuery) => [...rankingKeys.all, "list", q] as const,
  puzzles: (q: PuzzleRankingsQuery) => [...rankingKeys.all, "puzzles", q] as const,
};

/**
 * One page of a pool's leaderboard. `keepPreviousData` holds the current rows
 * on screen while a new pool/page loads, avoiding a flash of empty state.
 */
export function useRankings(query: RankingsQuery) {
  return useQuery({
    queryKey: rankingKeys.list(query),
    queryFn: () => fetchRankings(query),
    placeholderData: keepPreviousData,
  });
}

/**
 * One page of the puzzle-skill leaderboard. Same paging behaviour as the pool board above.
 *
 * Not keyed by variant: only standard chess has puzzles, and the server rejects anything else
 * rather than silently substituting. Add the dimension here when variant puzzles exist.
 */
export function usePuzzleRankings(query: PuzzleRankingsQuery) {
  return useQuery({
    queryKey: rankingKeys.puzzles(query),
    queryFn: () => fetchPuzzleRankings(query),
    placeholderData: keepPreviousData,
  });
}
