// Puzzle Academy. Every endpoint requires authentication — unlike the daily
// puzzle, there is nothing here that isn't per-player progress.
import { api } from "./client";
import type { GemAward } from "./gems";
import type { PuzzleHint } from "./puzzles";

/** The three halls. Matches the server's AcademyPhase. */
export type AcademyPhase = "OPENING" | "MIDDLEGAME" | "ENDGAME";

/**
 * How a theme resolves to puzzles server-side. The UI only uses it for grouping:
 * the Endgame Chamber shelves MATERIAL separately from CONCEPT.
 */
export type AcademyThemeKind = "OPENING_FAMILY" | "MOTIF" | "MATERIAL" | "CONCEPT";

/** Openings only: the four classical shelves. Null for other phases. */
export type AcademyGroupKey = "OPEN" | "SEMI_OPEN" | "CLOSED" | "FLANK";

/**
 * One theme's card. `level` and the progress-bar numerator/denominator are
 * derived SERVER-side from `points`, so the ladder lives in one place — don't
 * re-implement the thresholds here.
 */
export interface AcademyThemeProgress {
  themeKey: string;
  label: string;
  phase: AcademyPhase;
  kind: AcademyThemeKind;
  groupKey: AcademyGroupKey | null;
  sortOrder: number;
  points: number;
  level: number;
  mastered: boolean;
  /** Points earned within the current level; 0 once mastered. */
  pointsIntoLevel: number;
  /** Points the current level spans; 0 once mastered — guard before dividing. */
  pointsForNextLevel: number;
  sessionsDone: number;
  lastSessionAt: string | null;
}

/**
 * The dashboard payload. One call returns every theme, so the halls need no
 * further fetch.
 *
 * `masteryPoints` counts mastery LEVELS across all themes (max 275 = 55 x 5) — a
 * different scale from a single theme's 0..120 points, deliberately, so retuning
 * the ladder doesn't move the headline number.
 */
export interface AcademyOverview {
  masteryPoints: number;
  masteryPointsMax: number;
  masteryPercent: number;
  totalThemes: number;
  masteredThemes: number;
  inProgressThemes: number;
  notStartedThemes: number;
  /**
   * The player's puzzle SKILL rating, shown at the top of the Academy.
   *
   * Deliberately unlike `masteryPoints` beside it: mastery only rises and rewards volume,
   * while this can fall. Fed by both the daily puzzle and Academy sessions, so it moves even
   * on days the player never opens the Academy.
   */
  puzzleRating: number;
  puzzlesRated: number;
  /** True until `puzzlesRated` reaches the leaderboard floor; until then the rating swings. */
  puzzleRatingProvisional: boolean;
  /** The theme last worked on, for "continue" — null if none yet. */
  lastThemeKey: string | null;
  /**
   * An unfinished session. Non-null means a new one CANNOT be started (the
   * server answers 409), so the UI must offer Resume rather than Train — and
   * every other theme's card has to refuse the click.
   *
   * The overview CARRIES it, so a hall page needs no separate request to know
   * whether it is locked; GET /sessions/active exists for the session view,
   * which is reached directly by URL and has no overview in hand.
   */
  activeSession: AcademySession | null;
  themes: AcademyThemeProgress[];
}

export const fetchAcademyOverview = () => api.get<AcademyOverview>("/api/academy/overview");

// ---------------------------------------------------------------------------
// Stats page

/** One rating snapshot in the trend — the rating after a solve, and when. */
export interface PuzzleStatsRatingPoint {
  rating: number;
  date: string; // ISO-8601 instant
}

/** One theme's roll-up at the chosen difficulty. */
export interface PuzzleThemeStats {
  themeKey: string;
  label: string;
  /** Null when there's no attempted puzzle to compute it from. */
  accuracyPercent: number | null;
  sessionsCompleted: number;
}

/** One Academy phase's roll-up at the chosen difficulty. */
export interface PuzzlePhaseStats {
  phase: AcademyPhase;
  accuracyPercent: number | null;
  sessionsCompleted: number;
  /** Only themes with at least one finished session at this difficulty — an untouched theme is simply absent. */
  themes: PuzzleThemeStats[];
}

/** The Puzzles tab of the Stats page (mirrors PuzzleStatsResponse). */
export interface PuzzleStats {
  rating: number;
  provisional: boolean;
  puzzlesRated: number;
  /** Chronological, merged from daily-puzzle and Academy solves alike. */
  ratingTrend: PuzzleStatsRatingPoint[];
  /** The difficulty (1..5) the phases below are for. */
  difficulty: number;
  /** True when no difficulty was requested, so the server chose the player's most-played (or Beginner). */
  difficultyAutoSelected: boolean;
  /** Always all three phases, even ones with no sessions yet at this difficulty. */
  phases: PuzzlePhaseStats[];
}

/** The Puzzles tab of the Stats page. Omit difficulty to get the player's most-played (or Beginner). */
export function fetchPuzzleStats(difficulty?: number): Promise<PuzzleStats> {
  return api.get<PuzzleStats>(`/api/academy/stats${difficulty ? `?difficulty=${difficulty}` : ""}`);
}

// ---------------------------------------------------------------------------
// Training sessions
//
// Shapes mirror the server's AcademySession/Puzzle/ReportCard/MoveResult records
// (controller/dto). Verified field-by-field against those records, since Jackson
// serialises a record's component names verbatim.
//
// NOTE ON NULLS: the server distinguishes "not applicable yet" from "zero", and so
// does this. `currentPuzzle` is null once every puzzle has an outcome; `reportCard` is
// null until the session completes; and the report card's mastery-delta fields are null
// when an OLD session is re-read, because by then mastery has moved on and reporting
// 0 -> 0 would be a lie. Treat them as absent, never as 0.
// ---------------------------------------------------------------------------

export type AcademySessionStatus = "ACTIVE" | "COMPLETED" | "ABANDONED";

/** Per-puzzle outcome. Null while the puzzle is unfinished or was never reached. */
export type AcademyPuzzleOutcome = "SOLVED" | "SKIPPED";

/**
 * The puzzle being played.
 *
 * The solution line is deliberately NOT here — the server reveals opponent replies one
 * at a time, and only after a correct move, so an in-flight solver cannot read ahead.
 * That is why solving must round-trip every move instead of validating locally.
 */
export interface AcademySessionPuzzle {
  ordinal: number;
  puzzleId: string;
  /** Position BEFORE the opponent's setup move. */
  fen: string;
  /** The opponent's setup move; the client plays it to reach the puzzle position. */
  setupMove: string;
  solverColor: "white" | "black";
  rating: number;
  difficulty: number;
  /** How many moves the solver must find. */
  solverMoves: number;
  /** Confirmed solver + reply moves so far, excluding the setup move. */
  movesPlayed: string[];
  wrongMoves: number;
  /** 0 none, 1 the piece, 2 the move. */
  hintLevel: number;
  outcome: AcademyPuzzleOutcome | null;
}

/** One row of the report card. */
export interface AcademySessionPuzzleResult {
  ordinal: number;
  puzzleId: string;
  rating: number;
  solverMoves: number;
  wrongMoves: number;
  hintLevel: number;
  outcome: AcademyPuzzleOutcome | null;
  /** This puzzle's contribution, 0..1 — accuracy x hint multiplier, 0 if unsolved. */
  score: number;
  /**
   * Puzzle-rating movement this puzzle caused, or null if it wasn't rated (never reached).
   *
   * Not currently rendered — the report card shows the session TOTAL rather than ten
   * per-puzzle tickers. Kept because the server sends it and this file mirrors the DTOs.
   */
  ratingDelta: number | null;
}

/**
 * The end-of-session card.
 *
 * `difficultyMultiplier` and `maxPoints` are sent so the UI can show WHY a harder
 * session was worth more, rather than presenting `pointsEarned` as a bare number.
 */
export interface AcademyReportCard {
  solved: number;
  size: number;
  totalWrongMoves: number;
  totalHints: number;
  /** Session quality, 0..1 — the mean of the ten puzzle scores. */
  quality: number;
  qualityPercent: number;
  grade: string;
  difficulty: number;
  difficultyMultiplier: number;
  pointsEarned: number;
  /** What a flawless session at this difficulty would have earned. */
  maxPoints: number;
  xpEarned: number;
  /**
   * Time on task in seconds — NOT wall-clock elapsed.
   *
   * A session is resumable, so the server sums the per-puzzle intervals with each one capped
   * rather than subtracting start from finish, which would report an overnight gap as hours. It is
   * therefore a LOWER bound on real time; understating is the safe direction for a "Time" figure.
   */
  elapsedSeconds: number;
  /**
   * Net puzzle-rating change across the session — the sum of the ten puzzles' deltas, and
   * NEGATIVE on a bad session.
   *
   * Unlike the mastery fields below, this is NOT nulled when an old session is re-read: the
   * per-puzzle deltas were stored on the day and never change, so their sum is a stored fact
   * rather than a comparison against a moving present. Null only if nothing was rated at all,
   * which is distinct from a net zero (wins and losses cancelling is a real outcome).
   */
  ratingChange: number | null;
  // Mastery movement caused by THIS session. Null when re-reading an old one —
  // see the nulls note above.
  themePointsBefore: number | null;
  themePointsAfter: number | null;
  levelBefore: number | null;
  levelAfter: number | null;
  /**
   * Where `themePointsAfter` sits inside its level, and how wide that level is — enough to draw a
   * progress bar without the mastery ladder, which stays server-owned.
   *
   * The level's floor is `themePointsAfter - themePointsIntoLevel`, which also places
   * `themePointsBefore` on the same bar. `themePointsForNextLevel` is 0 once mastered, so guard the
   * division.
   */
  themePointsIntoLevel: number | null;
  themePointsForNextLevel: number | null;
  leveledUp: boolean | null;
  masteredNow: boolean | null;
  /**
   * Gems this session paid — mastery levels crossed, plus whatever its XP level-ups
   * granted. Null when it paid none, and also null on a RE-READ of an old session:
   * like the mastery figures above it is a point-in-time award, so reporting 0 later
   * would be misleading rather than merely empty.
   */
  gemAward: GemAward | null;
}

/** A training session: where the player is, and what to render. */
export interface AcademySession {
  sessionId: number;
  themeKey: string;
  themeLabel: string;
  phase: AcademyPhase;
  difficulty: number;
  difficultyLabel: string;
  status: AcademySessionStatus;
  /** 1-based position of the puzzle in play; equals `size` + 1 once finished. */
  currentOrdinal: number;
  size: number;
  solvedSoFar: number;
  currentPuzzle: AcademySessionPuzzle | null;
  results: AcademySessionPuzzleResult[];
  /**
   * Every puzzle that already has an outcome, in full — position, setup move and the COMPLETE
   * solution line — so a player can step back through one.
   *
   * `results` above carries the same puzzles' STATISTICS and nothing positional; this carries
   * the boards. Both exist because the report card's table wants the former and the review view
   * wants the latter.
   *
   * Includes skipped puzzles, which is the point: the answer you did not find is the one most
   * worth looking at, and the client never received that line while playing.
   */
  finishedPuzzles: AcademySessionPuzzle[];
  reportCard: AcademyReportCard | null;
}

/** What one submitted move produced. */
export interface AcademyMoveResult {
  result: "wrong" | "correct" | "solved";
  wrongMoves: number;
  /** The opponent's reply to play out, when the move was right but not the last. */
  opponentReply: string | null;
  puzzleFinished: boolean;
  sessionComplete: boolean;
  /** The next puzzle, when this one just finished and others remain. */
  nextPuzzle: AcademySessionPuzzle | null;
  /** Present only when the session just completed. */
  reportCard: AcademyReportCard | null;
}

/**
 * Puzzles available per difficulty (1..5) for one theme.
 *
 * Not used to disable difficulties — every cell holds at least 20 puzzles after the
 * re-curation, and repeats still earn credit. It is for showing how much is NEW.
 */
export type AcademySupply = Record<number, number>;

export const fetchAcademySupply = (themeKey: string) =>
  api.get<AcademySupply>(`/api/academy/themes/${encodeURIComponent(themeKey)}/supply`);

/**
 * Starts a session. Answers 409 if one is already in flight — which the UI tries to
 * prevent by locking the cards, but cannot rule out (a second tab), so callers must
 * still handle it by refetching rather than treating it as a failure.
 */
export const startAcademySession = (themeKey: string, difficulty: number) =>
  api.post<AcademySession>("/api/academy/sessions", { themeKey, difficulty });

/**
 * The caller's unfinished session, or null.
 *
 * The `?? null` is load-bearing. A Spring controller returning null answers 200 with an EMPTY
 * BODY, so the request helper resolves to `undefined` — and React Query treats an undefined
 * result as a failed query ("Query data cannot be undefined"), so "no active session" arrived
 * at the UI as an error. That surfaced as "Couldn't load your session" on any page that
 * expected a null.
 */
export const fetchActiveAcademySession = () =>
  api.get<AcademySession | null>("/api/academy/sessions/active").then((session) => session ?? null);

/** Abandons the active session. Puzzles stay seen; no mastery is credited. */
export const abandonAcademySession = () => api.delete<void>("/api/academy/sessions/active");

/** Recent sessions, newest first. */
export const fetchAcademySessions = () => api.get<AcademySession[]>("/api/academy/sessions");

/** One session by id, for re-reading its report card. */
export const fetchAcademySession = (sessionId: number) =>
  api.get<AcademySession>(`/api/academy/sessions/${sessionId}`);

/** Submits one solver move (UCI) for the active session's current puzzle. */
export const submitAcademyMove = (move: string) =>
  api.post<AcademyMoveResult>("/api/academy/sessions/active/move", { move });

/** Gives up on the current puzzle: scores zero and moves on. */
export const skipAcademyPuzzle = () => api.post<AcademyMoveResult>("/api/academy/sessions/active/skip");

/**
 * Reveals the next hint level: 1 the piece, 2 the destination.
 *
 * Reuses the daily puzzle's PuzzleHint — the server returns the same
 * PuzzleHintResponse from both endpoints, so a second identical interface would be a
 * copy waiting to drift. `hintsUsed` on it counts hints for THIS puzzle, and each one
 * cuts the puzzle's score (1.0 / 0.6 / 0.25 — see AcademyScoring).
 */
export const requestAcademyHint = () => api.post<PuzzleHint>("/api/academy/sessions/active/hint");

