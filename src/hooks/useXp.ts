import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { fetchXp, fetchXpLeaderboard, fetchXpHistory } from "../api/xp";

export const xpKey = ["xp"] as const;

/** The signed-in player's XP standing (total, level, Title, progress to next). */
export function useXp(enabled = true) {
  return useQuery({
    queryKey: xpKey,
    queryFn: fetchXp,
    enabled,
    staleTime: 30_000,
  });
}

const HISTORY_PAGE = 25;
export const xpHistoryKey = ["xp", "history"] as const;

/** The player's XP history as an infinite (load-more) list, newest first. Fetch
 *  only when needed (e.g. the history dialog is open). */
export function useXpHistory(enabled = true) {
  return useInfiniteQuery({
    queryKey: xpHistoryKey,
    queryFn: ({ pageParam }) => fetchXpHistory({ limit: HISTORY_PAGE, offset: pageParam }),
    initialPageParam: 0,
    // A full page means there may be more; a short page is the end.
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === HISTORY_PAGE ? allPages.length * HISTORY_PAGE : undefined,
    enabled,
  });
}

export const xpLeaderboardKey = (limit: number, offset: number) => ["xp", "leaderboard", limit, offset] as const;

/** A page of the Experience leaderboard. Keeps the previous page while fetching
 *  the next so the table doesn't blank out on paging. */
export function useXpLeaderboard({ limit, offset, enabled = true }: { limit: number; offset: number; enabled?: boolean }) {
  return useQuery({
    queryKey: xpLeaderboardKey(limit, offset),
    queryFn: () => fetchXpLeaderboard({ limit, offset }),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}
