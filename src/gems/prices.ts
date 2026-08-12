/**
 * Gem prices, mirroring the server's `gems/GemPrices.java`.
 *
 * The server is the authority — it charges, and it rejects a spend it can't fund
 * with a 402. These exist only so the UI can show a price before the click and
 * grey out what the player can't afford. Keep the two in step; a stale number
 * here shows the wrong price rather than charging the wrong amount.
 */

/** Each revealed hint level: the piece costs 1, the move another 1. */
export const HINT_PER_LEVEL = 1;

/**
 * Charged hint levels per puzzle, in both the daily and the Academy.
 *
 * The daily's hint level resets every time the solver advances a ply, so without
 * this cap a long puzzle could bill 2x its solver-move count. Past the cap hints
 * still escalate — they are simply free, which is why the button has to stop
 * showing a price rather than just going quiet.
 */
export const HINT_CHARGED_LEVELS_PER_PUZZLE = 2;

/** Buying back one missed day of a daily streak. */
export const STREAK_REPAIR = 30;

/**
 * Whether the NEXT hint on a puzzle will actually cost gems, given how many have
 * been revealed on it so far.
 */
export function hintWillCharge(hintsUsedThisPuzzle: number): boolean {
  return hintsUsedThisPuzzle < HINT_CHARGED_LEVELS_PER_PUZZLE;
}
