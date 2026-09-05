import { useQuery } from "@tanstack/react-query";
import { fetchActivityStats } from "../api/activity";

export const activityStatsKey = ["activity", "stats"] as const;

/** The Activity tab of the Stats page: lifetime totals plus a daily heatmap. */
export function useActivityStats(enabled = true) {
  return useQuery({
    queryKey: activityStatsKey,
    queryFn: fetchActivityStats,
    enabled,
    staleTime: 30_000,
  });
}
