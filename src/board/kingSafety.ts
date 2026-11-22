import type { PlacedPiece } from "./fen";
import type { PieceColor } from "../data/pieceThemes";
import { gamePhaseWeight } from "./pieceSquareTables";
import { hasBoardEffect, type BoardEffectMap } from "./elixirEngine";

/**
 * King safety — component #4 of the eval function (see board/evaluate.ts).
 * Two structural measures only, deliberately: pawn shield and open/semi-open
 * files near the king. Both are O(a few lookups), the same cheap tier as
 * material/PST/pawn structure — no per-piece attack generation, which is
 * where the real cost lives (see the cost discussion: that's for later,
 * once there's a search loop to share move-generation work with).
 *
 * What this intentionally does NOT catch: specific enemy pieces already
 * aimed at the king (attacker pressure). That's a dynamic/tactical signal —
 * search finds forced attacks by actually reading them out; these two
 * measures are the static, structural signal ("this king's position has been
 * weakened") that holds even in a quiet position with nothing forcing yet.
 */
const SHIELD_PENALTY = 10; // per missing pawn directly in front of the king, across its 2-3 home files
const OPEN_FILE_PENALTY = 15; // no pawns of EITHER color on a file near the king
const SEMI_OPEN_FILE_PENALTY = 10; // no FRIENDLY pawn on a file near the king (an enemy pawn's still there)

/**
 * HP Chess: the king's OWN remaining HP, as a danger signal independent of
 * the structural checks above. The king never loses HP from being attacked
 * (HP constrains the attacker, never the defender — same rule as everywhere
 * else) — only from the king itself making a capture, or from standing on an
 * active Poison square (the one board effect that doesn't exempt kings, per
 * Sanctuary's own "non-king" carve-out implying everything else applies).
 * So this isn't "is the king exposed," it's "how close is the king to a
 * single capture — forced, or just careless — ending the game outright."
 * Convex on purpose, steepest from 2 to 1: that step is the one where ANY
 * capture at all becomes fatal, not just an uncomfortable one.
 */
const KING_HP_RISK_PENALTY: Record<number, number> = { 1: 200, 2: 90, 3: 40, 4: 15 }; // 5 (full) falls through to 0
/** Flat, not scaled by current HP — Poison is a GUARANTEED HP loss next round, a different kind of threat than current fragility, so it stacks additively rather than being folded into the table above. */
const POISON_ON_KING_PENALTY = 150;

/**
 * One color's own king-safety quality, in centipawns — positive is good FOR
 * THAT COLOR (mirrors pawnStructureScoreFor's per-color-then-subtract shape).
 * 0 if that color has no king (e.g. Horde's pawn army) — there's nothing to
 * evaluate the safety of.
 */
function kingSafetyScoreFor(board: PlacedPiece[], color: PieceColor): number {
  const king = board.find((p) => p.type === "king" && p.color === color);
  if (!king) return 0;

  const direction = color === "white" ? 1 : -1; // this color's "forward"
  const nearbyFiles = [king.file - 1, king.file, king.file + 1].filter((f) => f >= 0 && f <= 7);
  const shieldRank = king.rank + direction;

  let score = 0;

  for (const file of nearbyFiles) {
    const hasShieldPawn =
      shieldRank >= 0 &&
      shieldRank <= 7 &&
      board.some((p) => p.type === "pawn" && p.color === color && p.file === file && p.rank === shieldRank);
    if (!hasShieldPawn) score -= SHIELD_PENALTY;

    const friendlyPawnOnFile = board.some((p) => p.type === "pawn" && p.color === color && p.file === file);
    const enemyPawnOnFile = board.some((p) => p.type === "pawn" && p.color !== color && p.file === file);
    if (!friendlyPawnOnFile) {
      score -= enemyPawnOnFile ? SEMI_OPEN_FILE_PENALTY : OPEN_FILE_PENALTY;
    }
  }

  return score;
}

/**
 * One color's own king-HP danger, in centipawns — positive is good FOR THAT
 * COLOR (so a king in danger scores NEGATIVE here), same per-color shape as
 * kingSafetyScoreFor. 0 for a non-HP game (currentHp null) or a kingless side.
 */
function kingHpRiskScoreFor(board: PlacedPiece[], color: PieceColor, boardEffects: BoardEffectMap): number {
  const king = board.find((p) => p.type === "king" && p.color === color);
  if (!king || king.currentHp == null) return 0;

  let penalty = KING_HP_RISK_PENALTY[king.currentHp] ?? 0;
  if (hasBoardEffect(boardEffects, king.file, king.rank, "POISON")) penalty += POISON_ON_KING_PENALTY;
  return -penalty;
}

/**
 * White's king safety minus Black's, in centipawns — same sign convention as
 * evaluateMaterial/evaluatePieceSquares/evaluatePawnStructure. Two parts,
 * deliberately combined differently:
 *
 * - The structural checks (shield/open files) are scaled by the same
 *   game-phase weight the king's piece-square table uses (see
 *   gamePhaseWeight): an exposed king is dangerous with pieces on the board
 *   to exploit it and simply irrelevant once the attackers are gone.
 * - The HP-risk checks are NOT phase-weighted — a king at 1 HP is exactly as
 *   one-capture-from-dead in a bare endgame as in a middlegame (arguably
 *   more so, with fewer of its own pieces around to keep it from ever being
 *   forced into one), so this danger doesn't taper with remaining material
 *   the way exposure-to-checkmate does.
 */
export function evaluateKingSafety(board: PlacedPiece[], boardEffects: BoardEffectMap): number {
  const structural = (kingSafetyScoreFor(board, "white") - kingSafetyScoreFor(board, "black")) * gamePhaseWeight(board);
  const hpRisk = kingHpRiskScoreFor(board, "white", boardEffects) - kingHpRiskScoreFor(board, "black", boardEffects);
  return structural + hpRisk;
}
