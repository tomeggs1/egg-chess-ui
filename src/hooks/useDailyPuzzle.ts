import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import {
  fetchDailyHistory,
  fetchDailyPuzzle,
  fetchDailyStreak,
  requestPuzzleHint,
  submitPuzzleMove,
} from "../api/puzzles";
import { useSetGemBalance } from "./useGems";

export const dailyPuzzleKeys = {
  today: ["dailyPuzzle", "today"] as const,
  byDate: (date: string | null) => ["dailyPuzzle", "byDate", date] as const,
  streak: ["dailyPuzzle", "streak"] as const,
  history: ["dailyPuzzle", "history"] as const,
};

/**
 * The daily puzzle for a given date (and the caller's progress, if
 * authenticated). Pass `null` for today. Keeps the previous puzzle on screen
 * while a newly-selected date loads, so navigating the history calendar doesn't
 * flash the page's loading spinner.
 */
export function useDailyPuzzle(date: string | null = null) {
  return useQuery({
    queryKey: dailyPuzzleKeys.byDate(date),
    queryFn: () => fetchDailyPuzzle(date ?? undefined),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

/** Submit one solver move; the server validates and reveals the next reply. */
export function useSubmitPuzzleMove(date: string | null = null) {
  return useMutation({
    mutationFn: (move: string) => submitPuzzleMove(move, date ?? undefined),
  });
}

/** Request a hint (the piece to move) for the current position. */
export function useRequestPuzzleHint(date: string | null = null) {
  const setGemBalance = useSetGemBalance();
  return useMutation({
    mutationFn: () => requestPuzzleHint(date ?? undefined),
    // A hint costs Gems, and the response carries the balance it left — the whole
    // reason it does, so the counter can update without a refetch per reveal.
    onSuccess: (hint) => setGemBalance(hint.gemBalance),
  });
}

/** The player's current daily-puzzle streak. Fetch only when it's relevant (e.g. solved). */
export function useDailyStreak(enabled: boolean) {
  return useQuery({
    queryKey: dailyPuzzleKeys.streak,
    queryFn: fetchDailyStreak,
    enabled,
  });
}

/** The player's daily results for a month range — for the History calendar. Lazy. */
export function useDailyHistory(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: [...dailyPuzzleKeys.history, from, to],
    queryFn: () => fetchDailyHistory(from, to),
    enabled,
  });
}
