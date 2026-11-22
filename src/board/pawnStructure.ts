import type { PlacedPiece } from "./fen";
import type { PieceColor } from "../data/pieceThemes";

/**
 * Pawn structure — component #3 of the eval function (see board/evaluate.ts),
 * ADDED alongside material and piece-square placement. Four of the five usual
 * sub-features from the design discussion: doubled, isolated, passed,
 * connected. Backward pawns are deliberately left out — detecting one
 * properly needs "is the stop square controlled by an enemy pawn," which
 * means reasoning about attacks rather than just pawn positions, a step up in
 * complexity from the other four. Worth adding later, not folded in here.
 *
 * All values in centipawns, small relative to material (single digits to
 * low double digits per pawn) — this term shapes pawn play, it doesn't
 * compete with winning a piece.
 */
const DOUBLED_PENALTY = 10; // per EXTRA pawn sharing a file (2 pawns on a file = 1 penalty, 3 = 2, ...)
const ISOLATED_PENALTY = 15; // no friendly pawn on either adjacent file, at any rank
const CONNECTED_BONUS = 8; // defended by a friendly pawn one rank behind, on an adjacent file

/**
 * Bonus for a passed pawn (no enemy pawn on its file or an adjacent file,
 * ahead of it) by how far it's advanced — small early, large near promotion,
 * since a passed pawn's danger grows the closer it gets. Indexed [rank] the
 * same way the piece-square tables are: authored for White (rank 0 = rank 1
 * through rank 7 = rank 8), mirrored for Black via 7 - rank. Index 0 and 7
 * are unreachable by an actual pawn (it starts on rank 2 and promotes off
 * rank 7) and are 0 just to keep the table a full 8 entries.
 */
const PASSED_PAWN_BONUS = [0, 10, 15, 25, 40, 60, 90, 0];

function pawnsOf(board: PlacedPiece[], color: PieceColor): PlacedPiece[] {
  return board.filter((p) => p.type === "pawn" && p.color === color);
}

/**
 * Whether `pawn` is passed: no enemy pawn on its file or an adjacent file is
 * still ahead of it (in `pawn`'s own advancing direction). Exported because
 * "is this pawn passed" is useful well beyond this file's own passed-pawn
 * bonus — e.g. "rook behind a passed pawn" (see board/pieceActivity.ts) needs
 * the same check against a specific pawn, not a board-wide total.
 */
export function isPassedPawn(board: PlacedPiece[], pawn: PlacedPiece): boolean {
  const direction = pawn.color === "white" ? 1 : -1;
  const isAheadOfPawn = (oppRank: number) => (direction === 1 ? oppRank > pawn.rank : oppRank < pawn.rank);
  return !board.some(
    (p) => p.type === "pawn" && p.color !== pawn.color && Math.abs(p.file - pawn.file) <= 1 && isAheadOfPawn(p.rank),
  );
}

/**
 * One color's own pawn-structure quality, in centipawns — positive is good
 * FOR THAT COLOR. evaluatePawnStructure (below) is white's minus black's,
 * the same signed-from-White's-perspective convention every other component
 * uses; keeping the two colors as independent, same-shaped computations here
 * avoids sign-juggling doubled/isolated penalties against passed/connected
 * bonuses in one pass.
 */
function pawnStructureScoreFor(board: PlacedPiece[], color: PieceColor): number {
  const pawns = pawnsOf(board, color);
  const direction = color === "white" ? 1 : -1; // the rank step this color's pawns advance by

  const byFile = new Map<number, number[]>();
  for (const pawn of pawns) {
    const ranks = byFile.get(pawn.file) ?? [];
    ranks.push(pawn.rank);
    byFile.set(pawn.file, ranks);
  }

  let score = 0;

  for (const ranks of byFile.values()) {
    if (ranks.length > 1) score -= DOUBLED_PENALTY * (ranks.length - 1);
  }

  for (const pawn of pawns) {
    if (!byFile.has(pawn.file - 1) && !byFile.has(pawn.file + 1)) {
      score -= ISOLATED_PENALTY;
    }

    const defendingRank = pawn.rank - direction;
    const isConnected = pawns.some((p) => p.rank === defendingRank && Math.abs(p.file - pawn.file) === 1);
    if (isConnected) score += CONNECTED_BONUS;

    if (isPassedPawn(board, pawn)) {
      const lookupRank = color === "white" ? pawn.rank : 7 - pawn.rank;
      score += PASSED_PAWN_BONUS[lookupRank];
    }
  }

  return score;
}

/**
 * White's pawn structure quality minus Black's, in centipawns — same sign
 * convention as evaluateMaterial/evaluatePieceSquares.
 */
export function evaluatePawnStructure(board: PlacedPiece[]): number {
  return pawnStructureScoreFor(board, "white") - pawnStructureScoreFor(board, "black");
}
