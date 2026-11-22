import type { PieceColor, PieceType } from "../data/pieceThemes";
import type { PlacedPiece } from "./fen";
import type { BoardEffectMap, ExhaustedPieceLocal } from "./elixirEngine";

/** A piece that was removed by a capture. */
export interface CapturedPiece {
  color: PieceColor;
  type: PieceType;
}

/** One played move, plus the resulting position (for click-to-jump / review). */
export interface MoveRecord {
  from: { file: number; rank: number };
  to: { file: number; rank: number };
  color: PieceColor;
  type: PieceType;
  /** The piece this move captured, if any. */
  captured?: CapturedPiece;
  /** The piece a pawn promoted to on this move, if any. */
  promotion?: PieceType;
  /** Full board placement AFTER the move (ids preserved, so jumps animate). */
  board: PlacedPiece[];
  /** Side to move AFTER this move. */
  turn: PieceColor;
  /**
   * Hit points phase 1: true when this move exhausted the MOVER's own king
   * (`color` above) — a terminal loss for `color`, distinct from checkmate.
   */
  kingExhausted?: boolean;
  /**
   * Elixir: each color's balance AFTER this ply (0 for a non-HP game, where
   * nothing ever changes it). Mirrors GameReplay's own per-ply snapshot
   * shape, computed the same way — only the mover's own balance changes on
   * their turn (spend, if they cast something, then +1, capped at 10).
   */
  elixir: { white: number; black: number };
  /**
   * The elixir item cast alongside this move, if any — applied BEFORE the
   * move itself (matching GameReplay's own ordering). Never a separate turn.
   */
  cast?: { itemCode: string; target1?: { file: number; rank: number }; target2?: { file: number; rank: number } };
  /** Board Effects (Poison/Barricade/Quicksand/Sanctuary/Healing Rune) active AFTER this ply. */
  boardEffects: BoardEffectMap;
  /**
   * A color that lost its king to Poison's once-per-round damage tick on
   * THIS ply — distinct from `kingExhausted` (which is always about the
   * MOVER's own king, lost to its own attack). Poison can finish off either
   * color's king, not necessarily the mover's, since the round tick hits
   * both colors.
   */
  boardEffectKingExhausted?: PieceColor;
  /**
   * Elixir (Revive): pieces still eligible to come back, AFTER this ply —
   * appended to on a self-attack exhaustion, pruned on a successful Revive.
   * Poison-killed pieces are deliberately NOT added here (matching the
   * backend exactly — see Engine/GameState, which only ever tracks a move's
   * own mover this way, never a board-tick casualty).
   */
  exhausted: ExhaustedPieceLocal[];
}

const FILES = "abcdefgh";

/** Algebraic square name, e.g. (4,1) → "e2". */
export const squareName = (file: number, rank: number) => `${FILES[file]}${rank + 1}`;

/** Coordinate move text, e.g. "e2–e4" or "e2×d5" (capture). Variant-safe. */
export function moveText(m: MoveRecord): string {
  return `${squareName(m.from.file, m.from.rank)}${m.captured ? "×" : "–"}${squareName(m.to.file, m.to.rank)}`;
}
