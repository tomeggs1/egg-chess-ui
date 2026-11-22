import type { PlacedPiece } from "./fen";
import { generateMoves } from "./moves";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import type { PieceDefinition } from "../data/types";
import type { BoardEffectMap } from "./elixirEngine";

/**
 * Mobility — component #5 of the eval function (see board/evaluate.ts).
 * Reachable-square count per piece, weighted flat, for knights/bishops/
 * rooks/queens only — not the cheap tier the earlier components are (this is
 * real move generation, piece by piece), but the lean end of what mobility
 * could cost: PSEUDO-legal reachable squares (generateMoves, the same
 * generator the board's own click-to-move UI uses before its check-safety
 * filter), not full legal moves. Full legal-move mobility would additionally
 * simulate every candidate and check whether it leaves the mover's own king
 * in check — exactly the kind of per-candidate cost the king-safety
 * attacker-pressure measure was deferred over. The accuracy this gives up is
 * narrow (a pinned piece's mobility is slightly overcounted) and the cost
 * saved is not.
 *
 * Pawns and the king are excluded: pawn "mobility" is one or two forced
 * squares and pawn structure already covers what matters about pawns; king
 * activity is already what king safety measures from the opposite angle, so
 * counting it here would partly double that signal rather than add new
 * information.
 */
const MOBILITY_WEIGHT_CP = 4; // per reachable square
const MOBILE_TYPES = new Set<PieceType>(["knight", "bishop", "rook", "queen"]);

/**
 * One color's own mobility, in centipawns — positive is good FOR THAT COLOR
 * (same per-color-then-subtract shape as pawnStructureScoreFor/
 * kingSafetyScoreFor).
 */
function mobilityScoreFor(
  board: PlacedPiece[],
  color: PieceColor,
  defs: Map<PieceType, PieceDefinition>,
  boardEffects: BoardEffectMap,
): number {
  let squares = 0;
  for (const piece of board) {
    if (piece.color !== color || !MOBILE_TYPES.has(piece.type)) continue;
    squares += generateMoves(board, piece, defs, true, boardEffects).length;
  }
  return squares * MOBILITY_WEIGHT_CP;
}

/**
 * White's mobility minus Black's, in centipawns — same sign convention as
 * the other components. Needs `defs` (how each piece type in THIS game
 * moves) because, unlike material/PST/pawn-structure/king-safety, mobility
 * can't be computed from piece type and square alone — it has to actually
 * walk each piece's movement rules. `boardEffects` is passed straight through
 * to generateMoves so a Frozen or Quicksanded piece correctly counts zero
 * reachable squares, and a Barricade correctly blocks paths through it — HP
 * itself doesn't discount mobility (see the file comment), but these board
 * effects are real, board-effects-only mobility changes the generator already
 * implements and this component was simply not using.
 */
export function evaluateMobility(
  board: PlacedPiece[],
  defs: Map<PieceType, PieceDefinition>,
  boardEffects: BoardEffectMap,
): number {
  return mobilityScoreFor(board, "white", defs, boardEffects) - mobilityScoreFor(board, "black", defs, boardEffects);
}
