import { useMutation, useQuery } from "@tanstack/react-query";
import {
  fetchHpPuzzle,
  fetchHpPuzzleLegalMoves,
  fetchHpPuzzles,
  resetHpPuzzle,
  submitHpPuzzleMove,
  type HpPuzzleCast,
} from "../api/hpPuzzles";

export const hpPuzzleKeys = {
  list: ["hp-puzzles", "list"] as const,
  detail: (puzzleId: string) => ["hp-puzzles", "detail", puzzleId] as const,
  legalMoves: (puzzleId: string, ply: number, cast?: HpPuzzleCast) =>
    ["hp-puzzles", "legal-moves", puzzleId, ply, cast?.itemCode ?? null, cast?.target1 ?? null, cast?.target2 ?? null] as const,
};

/** Every HP puzzle in the bank, for the list page. */
export function useHpPuzzles() {
  return useQuery({
    queryKey: hpPuzzleKeys.list,
    queryFn: fetchHpPuzzles,
  });
}

/**
 * One puzzle's current board, for the solve page. Used only for the INITIAL
 * load — once a move is submitted, the page tracks the board itself from the
 * move response rather than refetching (same split `useDailyPuzzle`/
 * `useSubmitPuzzleMove` use: the query seeds local state, the mutation
 * advances it).
 */
export function useHpPuzzle(puzzleId: string) {
  return useQuery({
    queryKey: hpPuzzleKeys.detail(puzzleId),
    queryFn: () => fetchHpPuzzle(puzzleId),
  });
}

/**
 * The solver's legal moves once a staged cast is resolved into the position.
 * Enabled only while a cast is fully targeted -- with no cast the page already
 * has the server's uncast list from the detail query and must keep using it,
 * since that one also tracks the plies played since.
 *
 * <p>`ply` is in the key purely to scope the cache to the position the cast
 * would land in: the same (item, target) pair means different legal moves on a
 * later ply of a multi-move puzzle.
 */
export function useHpPuzzleLegalMoves(puzzleId: string, ply: number, cast: HpPuzzleCast | null) {
  return useQuery({
    queryKey: hpPuzzleKeys.legalMoves(puzzleId, ply, cast ?? undefined),
    queryFn: () => fetchHpPuzzleLegalMoves(puzzleId, cast ?? undefined),
    enabled: !!cast,
    staleTime: Infinity,
  });
}

/** Submit one solver move (and optional elixir cast); the server validates it against the real HP rules engine. */
export function useSubmitHpPuzzleMove(puzzleId: string) {
  return useMutation({
    mutationFn: ({ move, cast }: { move: string; cast?: HpPuzzleCast }) => submitHpPuzzleMove(puzzleId, move, cast),
  });
}

/** Wipe the caller's progress and start over. For testing/practice, not a normal puzzle action. */
export function useResetHpPuzzle(puzzleId: string) {
  return useMutation({
    mutationFn: () => resetHpPuzzle(puzzleId),
  });
}
