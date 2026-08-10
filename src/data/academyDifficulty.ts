// The five Academy difficulty levels, mirroring AcademyDifficulty.java.
//
// The SERVER is the authority: it validates the level, resolves the rating band and
// draws the puzzles. This copy exists only because the picker needs labels, bands
// and weights to render — keep the numbers in step with the Java file if either
// changes.

/** Difficulty level as the API takes it: 1 = Beginner … 5 = Grandmaster. */
export type AcademyDifficultyLevel = 1 | 2 | 3 | 4 | 5;

export interface AcademyDifficultyBand {
  level: AcademyDifficultyLevel;
  label: string;
  /** Inclusive lower puzzle rating. */
  from: number;
  /** EXCLUSIVE upper rating — the bands are half-open, so every puzzle lands in one. */
  to: number;
  /**
   * The session's point multiplier (AcademyScoring's W). Shown on the picker
   * because it is the whole reason to train above one's comfort level: a
   * Grandmaster session is worth FOUR TIMES a Beginner one — the spread is 0.5 to 2.0, so where a
   * player trains matters as much as how well they play. Mastery is 120 points, which is 6
   * flawless Grandmaster sessions against 24 flawless Beginner ones.
   */
  weight: number;
}

export const ACADEMY_DIFFICULTIES: readonly AcademyDifficultyBand[] = [
  { level: 1, label: "Beginner", from: 500, to: 1000, weight: 0.5 },
  { level: 2, label: "Intermediate", from: 1000, to: 1500, weight: 0.75 },
  { level: 3, label: "Expert", from: 1500, to: 2000, weight: 1.0 },
  { level: 4, label: "Master", from: 2000, to: 2500, weight: 1.5 },
  { level: 5, label: "Grandmaster", from: 2500, to: 3000, weight: 2.0 },
];

export function difficultyBand(level: number): AcademyDifficultyBand {
  return ACADEMY_DIFFICULTIES.find((d) => d.level === level) ?? ACADEMY_DIFFICULTIES[0];
}

/** `1500-1999`, not `1500-2000`: the band is half-open, so show what it contains. */
export function ratingRangeLabel(band: AcademyDifficultyBand): string {
  return `${band.from}–${band.to - 1}`;
}

const STORAGE_KEY = "academy.difficulty";

/**
 * The chosen difficulty persists, because it is a property of how the player wants
 * to train rather than of the theme or the hall — resetting it to Beginner on every
 * visit would mean re-picking before every session.
 *
 * Kept in localStorage rather than on the player record for now, matching the board
 * and piece theme choices; swap these two functions to sync server-side later
 * without touching the picker.
 */
export function loadDifficulty(): AcademyDifficultyLevel {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    if (ACADEMY_DIFFICULTIES.some((d) => d.level === stored)) {
      return stored as AcademyDifficultyLevel;
    }
  } catch {
    // localStorage unavailable — fall through to the default.
  }
  // Beginner, not the player's rating band: puzzle rating and playing strength are
  // different scales, and starting low means the first session is a win rather than
  // a wall. Trading up is one click.
  return 1;
}

export function saveDifficulty(level: AcademyDifficultyLevel): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(level));
  } catch {
    // Ignore persistence failures; the in-memory choice still applies.
  }
}
