// HP Chess Tutorial progress — see HpTutorialController. Public: a signed-out
// visitor gets every lesson at zero rather than a login wall.
import { api } from "./client";

/** One lesson's progress. The label and blurb live in data/hpPuzzleThemes.ts, not on the wire. */
export interface HpTutorialLesson {
  /** The tag stored in hp_puzzles.themes — joins to HP_PUZZLE_PILLARS' theme keys. */
  theme: string;
  solved: number;
  /**
   * Puzzles seeded under this theme. Read from the bank server-side rather
   * than assumed to be 5, so a short theme shows the truth — guard before
   * dividing, it can be 0.
   */
  total: number;
}

/** Where the Continue button goes: the first unsolved puzzle in curriculum order. */
export interface HpTutorialResume {
  puzzleId: string;
  theme: string;
  /** Plies already played if an attempt is open, else 0 — what makes resume exact. */
  currentPly: number;
  /** 1-based position within the lesson, for "puzzle 3 of 5". */
  puzzleIndex: number;
}

/**
 * The whole course page in one call. `lessons` always holds all 14 in
 * curriculum order; `resume` is null only once every puzzle is solved.
 */
export interface HpTutorialProgress {
  lessons: HpTutorialLesson[];
  lessonsTotal: number;
  lessonsClear: number;
  resume: HpTutorialResume | null;
}

export const fetchHpTutorialProgress = () => api.get<HpTutorialProgress>("/api/hp-tutorial/progress");

/** One puzzle inside a lesson. The board itself comes from the HP puzzle endpoints. */
export interface HpTutorialLessonPuzzle {
  puzzleId: string;
  name: string;
  rating: number;
  status: "NOT_STARTED" | "IN_PROGRESS" | "SOLVED" | "FAILED";
  wrongMoves: number;
  currentPly: number;
  /** 1-based position within the lesson. */
  index: number;
  /**
   * The lesson's last and hardest puzzle. Marked because in most themes it is
   * a 300-500 point jump over its siblings — naming the spike stops it reading
   * as a wall at 80% done.
   */
  challenge: boolean;
}

/**
 * One lesson's page. The label and blurb are NOT here — those live in
 * data/hpPuzzleThemes.ts alongside the pillar structure.
 */
export interface HpTutorialLessonDetail {
  theme: string;
  solved: number;
  total: number;
  /** Every puzzle solved. All five are required, so this is not `solved > 0`. */
  clear: boolean;
  /** The first unsolved puzzle here, or null once the lesson is clear. */
  resume: HpTutorialResume | null;
  puzzles: HpTutorialLessonPuzzle[];
}

/** 404s on a theme outside the 14 — a bad slug is a wrong address, not an empty lesson. */
export const fetchHpTutorialLesson = (theme: string) =>
  api.get<HpTutorialLessonDetail>(`/api/hp-tutorial/lessons/${theme}`);
