import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchGemHistory, fetchGems, repairStreak } from "../api/gems";
import { dailyPuzzleKeys } from "./useDailyPuzzle";

export const gemsKey = ["gems"] as const;

/** The signed-in player's gem balance. */
export function useGems(enabled = true) {
  return useQuery({
    queryKey: gemsKey,
    queryFn: fetchGems,
    enabled,
    staleTime: 30_000,
  });
}

const HISTORY_PAGE = 25;
export const gemHistoryKey = ["gems", "history"] as const;

/** The gem ledger as an infinite (load-more) list, newest first. Fetch only when
 *  needed (e.g. the history dialog is open). */
export function useGemHistory(enabled = true) {
  return useInfiniteQuery({
    queryKey: gemHistoryKey,
    queryFn: ({ pageParam }) => fetchGemHistory({ limit: HISTORY_PAGE, offset: pageParam }),
    initialPageParam: 0,
    // A full page means there may be more; a short page is the end.
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === HISTORY_PAGE ? allPages.length * HISTORY_PAGE : undefined,
    enabled,
  });
}

/**
 * Central invalidation for everything a gem movement changes.
 *
 * Exported because gems move in places that have nothing else to do with them —
 * a solved daily, a completed Academy session, a settled game whose XP crossed a
 * level. Those call sites shouldn't each have to know what a gem movement touches.
 *
 * `gemsKey` is a PREFIX of `gemHistoryKey`, and react-query matches queries by
 * prefix, so this invalidates the ledger along with the balance.
 */
export function useInvalidateGems() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: gemsKey });
  };
}

/**
 * Writes a known balance straight into the cache.
 *
 * For responses that already carry the new balance — a hint reveal, a streak
 * repair — which is why they carry it: the alternative is a refetch per hint. Use
 * {@link useInvalidateGems} when the response does NOT report a balance.
 */
export function useSetGemBalance() {
  const qc = useQueryClient();
  return (balance: number) => {
    qc.setQueryData(gemsKey, { balance });
    // The ledger gained a row this doesn't know the contents of, so that half
    // still has to be refetched — but only when something is reading it.
    void qc.invalidateQueries({ queryKey: gemHistoryKey });
  };
}

/**
 * Buys back yesterday's missed daily.
 *
 * Only enable this where the streak response gave a `repairableDate` — the server
 * computes that with the same rules it enforces, so a repair offered on that basis
 * won't be refused. Without a balance it throws `ApiError` with status 402.
 *
 * Invalidates the streak as well as the balance: a repair changes both, and the
 * streak is what the player is actually buying.
 */
export function useRepairStreak() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: repairStreak,
    onSuccess: (result) => {
      // The response reports the balance it left, so take it rather than refetch.
      qc.setQueryData(gemsKey, { balance: result.gemBalance });
      void qc.invalidateQueries({ queryKey: gemHistoryKey });
      void qc.invalidateQueries({ queryKey: dailyPuzzleKeys.streak });
    },
  });
}
