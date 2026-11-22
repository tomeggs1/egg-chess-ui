import type { PlacedPiece } from "./fen";
import type { PieceColor, PieceType } from "../data/pieceThemes";

/**
 * Piece-square tables — component #2 of the eval function, ADDED to material
 * (see board/evaluate.ts), not a multiplier on it: a well-placed knight and a
 * well-placed queen get roughly the same size bonus for occupying an
 * equivalently strong square, independent of how much each piece is worth.
 *
 * Values are the classic "simplified evaluation function" tables (Tomasz
 * Michniewski), in centipawns, small relative to material (roughly ±50) by
 * design — this term nudges piece placement, it doesn't compete with capturing
 * a piece.
 *
 * Indexed [rank][file], rank 0 = rank 1 (White's back rank) through rank 7 =
 * rank 8, matching this codebase's PlacedPiece convention. Tables are
 * authored for White; look up a Black piece at the vertically mirrored rank
 * (see pieceSquareValue) rather than keeping a second copy per piece.
 */
const PAWN_TABLE: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [0, 0, 0, 20, 20, 0, 0, 0],
  [5, 5, 10, 25, 25, 10, 5, 5],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_TABLE: number[][] = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_TABLE: number[][] = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_TABLE: number[][] = [
  [0, 0, 0, 5, 5, 0, 0, 0],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [5, 10, 10, 10, 10, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const QUEEN_TABLE: number[][] = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

// Tucked in a castled corner — right while there's enough material left on
// the board to actually attack it. See KING_TABLE_EG for the opposite advice.
const KING_TABLE_MG: number[][] = [
  [20, 30, 10, 0, 0, 10, 30, 20],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
];

// Opposite shape from the middlegame table on purpose: once enough material is
// off the board that the king is in little danger of being mated, it becomes
// an active piece — centralizing it helps shepherd pawns and fight for
// opposition, rather than hide in the corner it no longer needs to hide in.
const KING_TABLE_EG: number[][] = [
  [-50, -30, -30, -30, -30, -30, -30, -50],
  [-30, -30, 0, 0, 0, 0, -30, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -10, 30, 40, 40, 30, -10, -30],
  [-30, -10, 30, 40, 40, 30, -10, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -20, -10, 0, 0, -10, -20, -30],
  [-50, -40, -30, -20, -20, -30, -40, -50],
];

interface PieceTables {
  mg: number[][];
  eg: number[][];
}

/**
 * Only the king has a distinct eg table today — see the design discussion on
 * why it's the one piece that can't be skipped (mg/eg advice is OPPOSITE, not
 * just different in degree). Every other piece reuses its one table for both
 * phases, which costs nothing (interpolating a value with itself is a no-op)
 * and means adding a real eg table for, say, rooks or pawns later is just
 * filling in a second array here — no change to pieceSquareValue itself.
 */
const TABLE_BY_TYPE: Partial<Record<PieceType, PieceTables>> = {
  pawn: { mg: PAWN_TABLE, eg: PAWN_TABLE },
  knight: { mg: KNIGHT_TABLE, eg: KNIGHT_TABLE },
  bishop: { mg: BISHOP_TABLE, eg: BISHOP_TABLE },
  rook: { mg: ROOK_TABLE, eg: ROOK_TABLE },
  queen: { mg: QUEEN_TABLE, eg: QUEEN_TABLE },
  king: { mg: KING_TABLE_MG, eg: KING_TABLE_EG },
};

/**
 * The piece-square bonus/penalty for a piece of `type`/`color` sitting at
 * (file, rank), blended between that type's middlegame and endgame tables by
 * `middlegameWeight` (1 = pure middlegame table, 0 = pure endgame table — see
 * gamePhaseWeight). 0 for a type with no table (a custom variant piece) —
 * same "unknown contributes nothing" fallback evaluateMaterial uses.
 */
export function pieceSquareValue(
  type: PieceType,
  color: PieceColor,
  file: number,
  rank: number,
  middlegameWeight: number,
): number {
  const tables = TABLE_BY_TYPE[type];
  if (!tables) return 0;
  const lookupRank = color === "white" ? rank : 7 - rank;
  const mg = tables.mg[lookupRank][file];
  const eg = tables.eg[lookupRank][file];
  return mg * middlegameWeight + eg * (1 - middlegameWeight);
}

/**
 * Per-piece weight toward the phase total — roughly how much "it still being
 * on the board" says about the game still being in the middlegame. Pawns and
 * kings don't count: a pure king-and-pawn endgame should read as fully
 * endgame, and a pawn being present says nothing about phase (there are
 * always pawns, in the opening and in a king-and-pawn ending alike).
 *
 * Standard PeSTO-style weights, not something to re-tune lightly — they're
 * sized so TOTAL_PHASE (every side's starting non-pawn, non-king material)
 * comes out to a round 24.
 */
const PHASE_WEIGHT: Partial<Record<PieceType, number>> = { knight: 1, bishop: 1, rook: 2, queen: 4 };

/** 2 knights + 2 bishops + 2 rooks + 1 queen, weighted, per side, both sides: (1+1+2+2+2+2+4)*2 = 24. */
const TOTAL_PHASE = 24;

/**
 * How "middlegame" the position still is, from 1 (full starting material) down
 * toward 0 (bare kings and pawns) as pieces come off — NOT a boolean "queens
 * still on the board" check. That would snap every tapered table to its
 * endgame shape the instant the last queen trades even with a full set of
 * rooks and minors still fighting on the board (very much not an endgame),
 * and would jump the eval discontinuously at the trade. This interpolates
 * smoothly instead, and responds to ANY material coming off, not just queens.
 *
 * Clamped to [0, 1] so an unusual position (promoted extra queens, say)
 * can't push it past the ends.
 */
export function gamePhaseWeight(board: PlacedPiece[]): number {
  let phase = 0;
  for (const piece of board) {
    phase += PHASE_WEIGHT[piece.type] ?? 0;
  }
  return Math.max(0, Math.min(1, phase / TOTAL_PHASE));
}
