import { useQuery } from "@tanstack/react-query";
import { fetchHpTutorialLesson, fetchHpTutorialProgress } from "../api/hpTutorial";

export const hpTutorialKeys = {
  /** Everything tutorial — the prefix a solve invalidates in one call. */
  all: ["hp-tutorial"] as const,
  progress: ["hp-tutorial", "progress"] as const,
  lesson: (theme: string) => ["hp-tutorial", "lesson", theme] as const,
};

/** The course page: 14 lessons with solve counts, plus where Continue goes. */
export function useHpTutorialProgress() {
  return useQuery({
    queryKey: hpTutorialKeys.progress,
    queryFn: fetchHpTutorialProgress,
  });
}

/**
 * One lesson's puzzles with the caller's state on each.
 *
 * Both of these are read-through caches that a solve invalidates (see
 * `hpTutorialKeys.all`) — progress is derived server-side from solve rows, so
 * there is nothing to update optimistically, and a refetch after a solve is
 * one small call.
 */
export function useHpTutorialLesson(theme: string) {
  return useQuery({
    queryKey: hpTutorialKeys.lesson(theme),
    queryFn: () => fetchHpTutorialLesson(theme),
    enabled: theme.length > 0,
    // A bad slug 404s and will keep 404ing; retrying it three times only
    // delays the "lesson not found" the page already knows how to show.
    retry: false,
  });
}
