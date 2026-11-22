import type { PlacedPiece } from "./fen";
import type { PieceColor } from "../data/pieceThemes";
import { hasBoardEffect, hasEnchantment, type BoardEffectMap } from "./elixirEngine";

/**
 * Center & space — component #7 of the eval function (see board/evaluate.ts).
 * Pawn-only for now: a pawn ATTACKING one of the four central squares
 * (d4/e4/d5/e5, not just sitting on one — the piece-square table already
 * rewards occupying them, so rewarding it again here would double-count the
 * same signal) and "space" — how many squares in a color's own advanced
 * territory an enemy pawn can't currently challenge.
 *
 * Piece-based center control (does a knight/bishop/rook/queen also attack one
 * of the four squares) is deliberately left out — it needs per-piece attack
 * squares, which board/mobility.ts generates internally but only exposes as a
 * summed count today. Adding it here would mean a second, duplicate move-
 * generation pass; it belongs alongside a restructure of mobility.ts to share
 * that data, not as new generation logic of its own.
 *
 * Both measures here only ever ask "does an enemy PAWN attack this square" —
 * a 2-diagonal-square check per pawn, not general attack generation — so this
 * stays in the cheap tier alongside pawn structure/king safety/piece activity.
 */
const CENTER_ATTACK_BONUS = 10; // per own pawn attacking (not occupying) a central square
const SPACE_WEIGHT_CP = 2; // per safe square in a color's own advanced territory

const CENTER_SQUARES: ReadonlyArray<{ file: number; rank: number }> = [
  { file: 3, rank: 3 }, // d4
  { file: 4, rank: 3 }, // e4
  { file: 3, rank: 4 }, // d5
  { file: 4, rank: 4 }, // e5
];

/**
 * HP Chess: a pawn standing on Quicksand or carrying Freeze can't move OR
 * capture right now (generateMoves returns nothing for it) — so it isn't
 * actually attacking a center square or denying space the way the geometric
 * checks below would otherwise assume.
 */
function isImmobilized(piece: PlacedPiece, boardEffects: BoardEffectMap): boolean {
  return (
    hasBoardEffect(boardEffects, piece.file, piece.rank, "QUICKSAND") || hasEnchantment(piece, "FREEZE")
  );
}

/** Whether a pawn of `attackerColor` currently attacks (file, rank) — a plain diagonal-capture check. */
function isSquareAttackedByPawn(
  board: PlacedPiece[],
  attackerColor: PieceColor,
  file: number,
  rank: number,
  boardEffects: BoardEffectMap,
): boolean {
  const direction = attackerColor === "white" ? 1 : -1;
  return board.some(
    (p) =>
      p.type === "pawn" &&
      p.color === attackerColor &&
      p.rank + direction === rank &&
      Math.abs(p.file - file) === 1 &&
      !isImmobilized(p, boardEffects),
  );
}

/**
 * One color's own center-and-space score, in centipawns — positive is good
 * FOR THAT COLOR (same per-color-then-subtract shape as the other
 * structural components).
 */
function centerSpaceScoreFor(board: PlacedPiece[], color: PieceColor, boardEffects: BoardEffectMap): number {
  const direction = color === "white" ? 1 : -1;
  let score = 0;

  for (const pawn of board) {
    if (pawn.type !== "pawn" || pawn.color !== color || isImmobilized(pawn, boardEffects)) continue;
    for (const dx of [-1, 1]) {
      const file = pawn.file + dx;
      const rank = pawn.rank + direction;
      if (CENTER_SQUARES.some((sq) => sq.file === file && sq.rank === rank)) {
        score += CENTER_ATTACK_BONUS;
      }
    }
  }

  // Space: this color's own two most-advanced ranks (3rd/4th for White, 6th/5th
  // for Black — mirrored the same way as the piece-square tables), scored one
  // point per file where the opponent can't currently challenge the square
  // with a pawn. Not conditioned on who's actually standing there — it's a
  // measure of claimed territory, not occupancy.
  const opponent = color === "white" ? "black" : "white";
  const zoneRanks = color === "white" ? [2, 3] : [5, 4];
  for (const rank of zoneRanks) {
    for (let file = 0; file < 8; file++) {
      if (!isSquareAttackedByPawn(board, opponent, file, rank, boardEffects)) {
        score += SPACE_WEIGHT_CP;
      }
    }
  }

  return score;
}

/**
 * White's center-and-space score minus Black's, in centipawns — same sign
 * convention as the other components.
 */
export function evaluateCenterSpace(board: PlacedPiece[], boardEffects: BoardEffectMap): number {
  return centerSpaceScoreFor(board, "white", boardEffects) - centerSpaceScoreFor(board, "black", boardEffects);
}
