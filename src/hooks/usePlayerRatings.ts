import { useQuery } from "@tanstack/react-query";
import { getMyRatings } from "../api/auth";

export const playerRatingsKey = ["player-ratings"] as const;

/** The signed-in player's per-(variant, speed) rating pools — only ones they've
 *  actually played. */
export function usePlayerRatings(enabled = true) {
  return useQuery({
    queryKey: playerRatingsKey,
    queryFn: getMyRatings,
    enabled,
    staleTime: 30_000,
  });
}
