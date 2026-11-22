import type { PlacedPiece } from "./fen";
import type { PieceColor } from "../data/pieceThemes";
import { isPassedPawn } from "./pawnStructure";
import { hasBoardEffect, type BoardEffectMap } from "./elixirEngine";

/**
 * Piece activity — component #6 of the eval function (see board/evaluate.ts).
 * Hand-identified patterns rather than one general rule, unlike the earlier
 * components — each of the six is its own small, specific check. All six are
 * either a flat board scan or lean on something already computed elsewhere
 * (isPassedPawn), so the whole component stays in the cheap tier: no move
 * generation, same order of cost as pawn structure or king safety.
 *
 * All values in centipawns, the same small-relative-to-material scale as the
 * other structural terms.
 */
const ROOK_OPEN_FILE_BONUS = 15; // no pawns of either color on the rook's file
const ROOK_SEMI_OPEN_FILE_BONUS = 8; // no FRIENDLY pawn on the rook's file (an enemy pawn's still there)
const ROOK_SEVENTH_RANK_BONUS = 15; // rook on the opponent's second rank
const ROOK_BEHIND_PASSED_PAWN_BONUS = 10; // supporting a friendly passed pawn's march from behind
const BISHOP_PAIR_BONUS = 30; // still have both bishops — covers both square colors between them
const BAD_BISHOP_PAWN_PENALTY = 4; // per own pawn on the bishop's own square color, cramping its diagonals
const KNIGHT_OUTPOST_BONUS = 15; // defended by a pawn, on a square no enemy pawn can ever challenge

/**
 * HP Chess: a non-king piece standing on an active Sanctuary square can't be
 * captured at all — a stronger, more absolute guarantee than a knight
 * outpost's "no enemy pawn can ever challenge" (a piece can still take an
 * outpost; nothing can take a Sanctuary-held square). Flat like the other
 * bonuses here, applied to any piece type the effect actually covers.
 */
const SANCTUARY_STANDING_BONUS = 20;

function pieceColor(file: number, rank: number): 0 | 1 {
  return ((file + rank) % 2) as 0 | 1;
}

/**
 * Whether an enemy pawn could EVER capture onto (file, rank) — not just
 * right now. A pawn only ever moves forward and captures diagonally forward,
 * so once it's advanced past a rank it can never threaten a square on that
 * rank again; `enemyColor`'s own advancing direction decides which side of
 * `rank` still counts as "not yet past."
 */
function canEverBeAttackedByPawn(board: PlacedPiece[], enemyColor: PieceColor, file: number, rank: number): boolean {
  const enemyDirection = enemyColor === "white" ? 1 : -1;
  return board.some(
    (p) =>
      p.type === "pawn" &&
      p.color === enemyColor &&
      Math.abs(p.file - file) === 1 &&
      (enemyDirection === 1 ? p.rank <= rank : p.rank >= rank),
  );
}

/**
 * One color's own piece-activity bonus, in centipawns — positive is good FOR
 * THAT COLOR (same per-color-then-subtract shape as the other structural
 * components).
 */
function pieceActivityScoreFor(
  board: PlacedPiece[],
  color: PieceColor,
  boardEffects: BoardEffectMap,
): number {
  const opponent = color === "white" ? "black" : "white";
  const direction = color === "white" ? 1 : -1;
  const ownPawns = board.filter((p) => p.type === "pawn" && p.color === color);
  const seventhRank = color === "white" ? 6 : 1; // rank index for "the opponent's home side", mirrored like the PSTs

  let score = 0;

  for (const piece of board) {
    if (piece.color !== color) continue;

    if (piece.type !== "king" && hasBoardEffect(boardEffects, piece.file, piece.rank, "SANCTUARY")) {
      score += SANCTUARY_STANDING_BONUS;
    }

    if (piece.type === "rook") {
      const friendlyPawnOnFile = ownPawns.some((p) => p.file === piece.file);
      const enemyPawnOnFile = board.some((p) => p.type === "pawn" && p.color === opponent && p.file === piece.file);
      if (!friendlyPawnOnFile) {
        score += enemyPawnOnFile ? ROOK_SEMI_OPEN_FILE_BONUS : ROOK_OPEN_FILE_BONUS;
      }
      if (piece.rank === seventhRank) score += ROOK_SEVENTH_RANK_BONUS;

      const passedPawnOnFile = ownPawns.find((p) => p.file === piece.file && isPassedPawn(board, p));
      if (passedPawnOnFile) {
        const isBehind = direction === 1 ? piece.rank < passedPawnOnFile.rank : piece.rank > passedPawnOnFile.rank;
        if (isBehind) score += ROOK_BEHIND_PASSED_PAWN_BONUS;
      }
    }

    if (piece.type === "bishop") {
      const sameColorPawns = ownPawns.filter((p) => pieceColor(p.file, p.rank) === pieceColor(piece.file, piece.rank));
      score -= BAD_BISHOP_PAWN_PENALTY * sameColorPawns.length;
    }

    if (piece.type === "knight") {
      const defendingRank = piece.rank - direction;
      const isDefended = ownPawns.some((p) => p.rank === defendingRank && Math.abs(p.file - piece.file) === 1);
      if (isDefended && !canEverBeAttackedByPawn(board, opponent, piece.file, piece.rank)) {
        score += KNIGHT_OUTPOST_BONUS;
      }
    }
  }

  const bishopCount = board.filter((p) => p.type === "bishop" && p.color === color).length;
  if (bishopCount >= 2) score += BISHOP_PAIR_BONUS;

  return score;
}

/**
 * White's piece activity minus Black's, in centipawns — same sign convention
 * as the other components.
 */
export function evaluatePieceActivity(board: PlacedPiece[], boardEffects: BoardEffectMap): number {
  return (
    pieceActivityScoreFor(board, "white", boardEffects) - pieceActivityScoreFor(board, "black", boardEffects)
  );
}
