import { useMutation, useQuery } from "@tanstack/react-query";
import {
  createBotGame,
  fetchBots,
  rematchBotGame,
  type BotSummary,
  type CreateBotGameRequest,
} from "../api/bots";
import type { GameState } from "../api/games";

export const botsKey = ["bots"] as const;

/**
 * The bots available to play.
 *
 * An empty list is a valid answer, not a failure: it means the backend has no
 * engine configured. Callers should present "no bots available" rather than an
 * error. The roster changes about as often as a deploy, so it's cached hard.
 */
export function useBots(enabled = true) {
  return useQuery<BotSummary[]>({
    queryKey: botsKey,
    queryFn: fetchBots,
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** Start a game against a bot. Resolves to the new game's opening state. */
export function useCreateBotGame() {
  return useMutation<GameState, Error, CreateBotGameRequest>({
    mutationFn: createBotGame,
  });
}

/** Play the same bot again on the same terms. Resolves to the new game's state. */
export function useRematchBotGame() {
  return useMutation<GameState, Error, number | string>({
    mutationFn: rematchBotGame,
  });
}
