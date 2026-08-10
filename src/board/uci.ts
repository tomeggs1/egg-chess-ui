// UCI move strings <-> board squares.
//
// UCI ("e2e4", "e7e8q") is the wire format for every puzzle endpoint: the client sends
// the solver's move as UCI and the server answers with the opponent's reply in UCI. The
// board, meanwhile, works in 0-based file/rank pairs. These are the two conversions
// between them, plus applying a UCI move to a position.
//
// Extracted from DailyPuzzlePage when the Academy's session view needed the same
// six functions. They are small enough to retype, which is exactly why they should not
// be: two copies of `charCodeAt(0) - 97` drift silently, and an off-by-one in a square
// index shows up as a puzzle that rejects the right answer.

import { applyMove } from "./moves";
import type { PlacedPiece } from "./fen";
import type { PieceType } from "../data/pieceThemes";

export interface Square {
  /** 0..7, a..h. */
  file: number;
  /** 0..7, where 0 is rank 1 (white's back rank). */
  rank: number;
}

/** The promotion choices, in the order a picker should offer them. */
export const PROMO_OPTIONS: PieceType[] = ["queen", "rook", "bishop", "knight"];

/** Piece type -> the character UCI appends for a promotion. */
export const PROMO_CHAR: Partial<Record<PieceType, string>> = {
  queen: "q",
  rook: "r",
  bishop: "b",
  knight: "n",
};

/** The inverse: UCI's fifth character -> piece type. */
export const PROMO_TYPE: Record<string, PieceType> = { q: "queen", r: "rook", b: "bishop", n: "knight" };

export const squareToUci = (s: Square) => String.fromCharCode(97 + s.file) + (s.rank + 1);

/** The FROM square of a UCI move — also parses a bare square like "e2" (hints send one). */
export const uciFrom = (uci: string): Square => ({ file: uci.charCodeAt(0) - 97, rank: Number(uci[1]) - 1 });

export const uciTo = (uci: string): Square => ({ file: uci.charCodeAt(2) - 97, rank: Number(uci[3]) - 1 });

/** A UCI move as the board's `lastMove` prop wants it. */
export const lastMoveOf = (uci: string) => ({ from: uciFrom(uci), to: uciTo(uci) });

/**
 * Apply a UCI move to a position — used for the opponent's setup move and its replies.
 *
 * `kind: "capture"` unconditionally: applyMove uses it only to decide whether the
 * destination is cleared first, and clearing an already-empty square is a no-op. The
 * alternative would be looking up whether something is there, to reach the same result.
 */
export function applyUci(pieces: PlacedPiece[], uci: string): PlacedPiece[] {
  const to = uciTo(uci);
  const promo = uci[4] ? PROMO_TYPE[uci[4]] : undefined;
  return applyMove(pieces, uciFrom(uci), { file: to.file, rank: to.rank, kind: "capture" }, promo).pieces;
}
