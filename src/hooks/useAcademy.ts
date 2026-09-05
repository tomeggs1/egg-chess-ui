import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  abandonAcademySession,
  fetchAcademySession,
  fetchAcademyOverview,
  fetchActiveAcademySession,
  fetchPuzzleStats,
  requestAcademyHint,
  skipAcademyPuzzle,
  startAcademySession,
  submitAcademyMove,
} from "../api/academy";
import { useSetGemBalance } from "./useGems";

export const academyKeys = {
  overview: ["academy", "overview"] as const,
  activeSession: ["academy", "session", "active"] as const,
  session: (id: number) => ["academy", "session", id] as const,
  stats: (difficulty?: number) => ["academy", "stats", difficulty ?? "auto"] as const,
};

/**
 * The Puzzles tab of the Stats page. Omit difficulty to get the player's
 * most-played (or Beginner) — the response says which one it resolved to.
 */
export function usePuzzleStats(difficulty?: number, enabled = true) {
  return useQuery({
    queryKey: academyKeys.stats(difficulty),
    queryFn: () => fetchPuzzleStats(difficulty),
    enabled,
    staleTime: 30_000,
  });
}

/**
 * The Academy dashboard. Returns all 55 themes plus the headline totals in one
 * call, so the hall screens can read the same cached payload instead of fetching
 * again — hence a generous staleTime.
 */
export function useAcademyOverview(enabled = true) {
  return useQuery({
    queryKey: academyKeys.overview,
    queryFn: fetchAcademyOverview,
    enabled,
    staleTime: 30_000,
  });
}

/**
 * Abandons the active session.
 *
 * Invalidates the overview, which is what carries `activeSession` — so the resume
 * banner disappears and every card unlocks off one refetch. Nothing else needs telling.
 *
 * NOT reversible, and the server credits no mastery: the puzzles stay marked seen, so an
 * abandoned session is a real cost. That is why the call site confirms first.
 */
export function useAbandonAcademySession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: abandonAcademySession,
    onSuccess: () => {
      // The session is gone, so say so directly rather than refetching a null.
      queryClient.setQueryData(academyKeys.activeSession, null);
      queryClient.invalidateQueries({ queryKey: academyKeys.overview });
    },
  });
}

/**
 * The player's unfinished session, or null.
 *
 * The overview carries this too, which is what the halls read — but the session view is
 * reached by URL and may be opened cold (a refresh, a bookmark, a second tab), so it
 * needs its own source rather than depending on a dashboard fetch having happened.
 *
 * `staleTime: 0`: this is the authority on where the player is mid-session, and a cached
 * copy from before a move would render the wrong puzzle.
 */
export function useActiveAcademySession(enabled = true) {
  return useQuery({
    queryKey: academyKeys.activeSession,
    queryFn: fetchActiveAcademySession,
    enabled,
    staleTime: 0,
  });
}

/**
 * Starts a session and seeds it into the active-session cache, so the session view
 * renders immediately instead of refetching what the POST just returned.
 *
 * The overview is invalidated rather than patched: starting a session changes
 * `activeSession` there AND locks all 55 cards, and hand-patching two derived things is
 * how they drift.
 *
 * A 409 is NOT a failure to swallow here — it means a session already exists (a second
 * tab, most likely), so the caller should refetch and go to the session it found. See
 * the call site.
 */
export function useStartAcademySession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ themeKey, difficulty }: { themeKey: string; difficulty: number }) =>
      startAcademySession(themeKey, difficulty),
    onSuccess: (session) => {
      queryClient.setQueryData(academyKeys.activeSession, session);
      queryClient.invalidateQueries({ queryKey: academyKeys.overview });
    },
  });
}

/**
 * The three in-session actions: submit a move, skip the puzzle, take a hint.
 *
 * NONE of them invalidate a query, which is deliberate and is how the solve loop
 * works. Each response carries the whole next state — `nextPuzzle` when a puzzle
 * finishes, `reportCard` when the session does — so the view advances from what it was
 * handed rather than refetching the session ten times. Refetching would also be worse
 * than redundant: it would re-run the board-building effect mid-animation.
 *
 * The overview IS invalidated, but only once, by the caller, when the session completes
 * and mastery has actually moved.
 */
export function useSubmitAcademyMove() {
  const setGemBalance = useSetGemBalance();
  return useMutation({
    mutationFn: (move: string) => submitAcademyMove(move),
    // A session-completing move pays Gems (mastery levels crossed, plus anything its
    // XP level-ups granted) and reports the resulting balance on the report card. Done
    // here rather than in the page so it cannot be forgotten by a second caller — and
    // note this is the ONLY mutation in the solve loop that touches a query at all;
    // the rest deliberately don't (see the comment above the move hooks).
    onSuccess: (result) => {
      if (result.reportCard?.gemAward) {
        setGemBalance(result.reportCard.gemAward.balance);
      }
    },
  });
}

export function useSkipAcademyPuzzle() {
  const setGemBalance = useSetGemBalance();
  return useMutation({
    mutationFn: skipAcademyPuzzle,
    // A skip can also be the action that finishes the session, so it carries a report
    // card too — and therefore the gem award.
    onSuccess: (result) => {
      if (result.reportCard?.gemAward) {
        setGemBalance(result.reportCard.gemAward.balance);
      }
    },
  });
}

export function useAcademyHint() {
  const setGemBalance = useSetGemBalance();
  return useMutation({
    mutationFn: requestAcademyHint,
    // As with the daily: the response reports the balance the charge left, so the
    // counter updates without a refetch per reveal.
    onSuccess: (hint) => setGemBalance(hint.gemBalance),
  });
}

/**
 * One session by id.
 *
 * Used for exactly one thing: the report card's per-puzzle table. The move that completes a
 * session returns the report CARD but not the per-puzzle `results` — those live on the
 * session — and by then the active-session endpoint answers null, so the finished session has
 * to be read by id.
 *
 * IMPORTANT: take only `results` from this. Re-reading a session returns the report card's
 * mastery-delta fields as NULL by design (mastery has moved on since), so the deltas must come
 * from the move response that completed it, not from here.
 *
 * `staleTime: Infinity` — a completed session is immutable.
 */
export function useAcademySessionById(sessionId: number | null) {
  return useQuery({
    queryKey: academyKeys.session(sessionId ?? 0),
    queryFn: () => fetchAcademySession(sessionId as number),
    enabled: sessionId !== null,
    staleTime: Infinity,
  });
}
