import type { PlacedPiece } from "./fen";
import { gamePhaseWeight, pieceSquareValue } from "./pieceSquareTables";
import { evaluatePawnStructure } from "./pawnStructure";
import { evaluateKingSafety } from "./kingSafety";
import { evaluateMobility } from "./mobility";
import { evaluatePieceActivity } from "./pieceActivity";
import { evaluateCenterSpace } from "./centerSpace";
import { hasEnchantment, type BoardEffectMap } from "./elixirEngine";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import type { PieceDefinition } from "../data/types";

/**
 * Material-only position evaluation — component #1 of a full eval function
 * (see the "position evaluation" design discussion).
 *
 * Standard simplified values, in CENTIPAWNS (1 pawn = 100) — the integer unit
 * engines actually compute in, since it avoids floating-point drift across
 * search nodes (see formatEvaluation for the pawns conversion shown to
 * players). Independent of GamePage's own materialValue (pawn-unit, sums
 * captured-piece codes rather than scanning a board — no caller in common
 * today). The king is excluded — it's never captured, so it carries no
 * material value. A piece type outside this map (a custom variant piece)
 * contributes 0, same fallback GamePage uses.
 */
const PIECE_VALUE_CP: Record<string, number> = { queen: 900, rook: 500, bishop: 320, knight: 300, pawn: 100 };

/**
 * HP Chess: a piece's value scales with its REMAINING HP — not because low
 * HP makes it easier to capture (it doesn't; HP only ever constrains the
 * attacker, never protects the defender), but because low HP caps how many
 * more attacks it can make before self-exhausting. Keyed by ABSOLUTE
 * remaining HP, not fraction-of-max: a pawn at 1 of 2 HP and a knight at 2 of
 * 4 HP are both "50%", but the pawn has exactly 1 attack left and the knight
 * has 2 — fraction-of-max would conflate two very different situations.
 * Covers the whole non-king roster (max HP tops out at 4 — see the roster
 * seed); HP 5+ and a non-HP game's null currentHp both read as full value via
 * the `?? 1` fallback below, not a missing table entry.
 */
const HP_VALUE_MULTIPLIER: Record<number, number> = { 1: 0.5, 2: 0.75, 3: 0.9, 4: 1.0 };

/**
 * White's material minus Black's, in centipawns. Positive favors White,
 * negative favors Black, 0 is level — the standard sign convention engines
 * use. Convert to pawns for display with formatEvaluation, not by hand.
 */
export function evaluateMaterial(board: PlacedPiece[]): number {
  let score = 0;
  for (const piece of board) {
    let value = PIECE_VALUE_CP[piece.type] ?? 0;
    if (piece.currentHp != null) {
      // Sword: the piece's NEXT capture costs it no HP — functionally one
      // attack ahead of what currentHp alone implies, so it's priced one HP
      // tier up (capped at full value automatically: a Sworded piece already
      // at max HP has no higher tier to reach, via the `?? 1` fallback).
      const effectiveHp = hasEnchantment(piece, "SWORD") ? piece.currentHp + 1 : piece.currentHp;
      value *= HP_VALUE_MULTIPLIER[effectiveHp] ?? 1;
    }
    score += piece.color === "white" ? value : -value;
  }
  return score;
}

/**
 * Piece-square total, in centipawns — component #2 of the eval function (see
 * board/pieceSquareTables.ts), ADDED to material rather than scaling it.
 * White's squares sum positive, Black's subtract, same sign convention as
 * evaluateMaterial. Tables are blended by the position's own game-phase
 * weight (see gamePhaseWeight) — mid/endgame tables only actually differ for
 * the king today, but every piece goes through the same blend so adding a
 * real endgame table for anything else later needs no change here.
 */
export function evaluatePieceSquares(board: PlacedPiece[]): number {
  const middlegameWeight = gamePhaseWeight(board);
  let score = 0;
  for (const piece of board) {
    const value = pieceSquareValue(piece.type, piece.color, piece.file, piece.rank, middlegameWeight);
    score += piece.color === "white" ? value : -value;
  }
  return score;
}

/**
 * Tempo — component #9 of the eval function. A small flat bonus for whichever
 * side has the move, since having the move is a real (if tiny) advantage.
 * Unlike every other component, this one is NOT a function of the board at
 * all — it's the only term that needs to know whose turn it is rather than
 * just what's on the squares, so it stays a one-liner here instead of
 * getting its own file like the board-scanning components did.
 *
 * HP Chess: elixir balance is folded in here rather than as its own
 * component — like having the move, a banked-elixir lead is a resource
 * advantage rather than a board fact (material, position, HP). Weighted
 * modestly below Tempo's own flat bonus: a 1-orb lead buys nothing on its
 * own, only optionality toward a future cast (items cost ~3-5 orbs), so it's
 * priced per point rather than as a flat bonus, and low enough (6cp/orb) that
 * even a maxed-out 10-orb lead (accrueElixir's own cap) stays under a single
 * minor piece.
 */
const TEMPO_BONUS_CP = 10;
const ELIXIR_WEIGHT_CP = 6; // per point of elixir-balance difference

export function evaluateTempo(turn: PieceColor, elixir: { white: number; black: number }): number {
  const tempo = turn === "white" ? TEMPO_BONUS_CP : -TEMPO_BONUS_CP;
  const elixirEdge = (elixir.white - elixir.black) * ELIXIR_WEIGHT_CP;
  return tempo + elixirEdge;
}

/** One named term of the eval function, in centipawns — see evaluateComponents. */
export interface EvaluationComponent {
  label: string;
  scoreCp: number;
}

/**
 * Every term of the eval function, named, in the order they were added. The
 * single source of truth for "what's in the eval function" — evaluatePosition
 * sums this rather than re-adding the terms itself, so the displayed
 * breakdown (EvaluationBreakdown) can never drift out of sync with the total
 * shown above it. Add a new component here (and nowhere else) as the eval
 * function grows.
 */
export function evaluateComponents(
  board: PlacedPiece[],
  defs: Map<PieceType, PieceDefinition>,
  turn: PieceColor,
  boardEffects: BoardEffectMap,
  elixir: { white: number; black: number },
): EvaluationComponent[] {
  return [
    { label: "Material", scoreCp: evaluateMaterial(board) },
    { label: "Piece Placement", scoreCp: evaluatePieceSquares(board) },
    { label: "Pawn Structure", scoreCp: evaluatePawnStructure(board) },
    { label: "King Safety", scoreCp: evaluateKingSafety(board, boardEffects) },
    { label: "Mobility", scoreCp: evaluateMobility(board, defs, boardEffects) },
    { label: "Piece Activity", scoreCp: evaluatePieceActivity(board, boardEffects) },
    { label: "Center & Space", scoreCp: evaluateCenterSpace(board, boardEffects) },
    { label: "Tempo", scoreCp: evaluateTempo(turn, elixir) },
  ];
}

/** The full eval function so far, in centipawns — see evaluateComponents for the terms. */
export function evaluatePosition(
  board: PlacedPiece[],
  defs: Map<PieceType, PieceDefinition>,
  turn: PieceColor,
  boardEffects: BoardEffectMap,
  elixir: { white: number; black: number },
): number {
  return evaluateComponents(board, defs, turn, boardEffects, elixir).reduce((sum, c) => sum + c.scoreCp, 0);
}

/** "+3.0" / "-1.0" / "0.0" — a centipawn score as pawns, the scale players read (e.g. chess.com's eval bar). */
export function formatEvaluation(scoreCp: number): string {
  if (scoreCp === 0) return "0.0";
  return (scoreCp > 0 ? "+" : "-") + (Math.abs(scoreCp) / 100).toFixed(1);
}

/**
 * Centipawn score -> fraction of an eval bar that's White's (0..1), for
 * EvaluationBar. 0 maps to exactly 0.5 (even split). tanh rather than a linear
 * clamp: it's sensitive near 0 (where the number actually matters move to
 * move) and saturates toward the ends for a lopsided position, instead of a
 * linear scale either maxing out too early or needing an arbitrary hard cap.
 * SCALE (400cp = 4 pawns) sets how fast it saturates — a queen up (900cp)
 * reads as ~98% white, not a flat 100%.
 */
const EVAL_BAR_SCALE_CP = 400;

export function evaluationToWhiteFraction(scoreCp: number): number {
  return 0.5 + 0.5 * Math.tanh(scoreCp / EVAL_BAR_SCALE_CP);
}
