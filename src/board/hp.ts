// Hit points phase 1: deriving per-piece HP from GameState.pieces/pieceHistory,
// plus detecting the exact ply a piece was lost to its own HP exhaustion
// (for the death animation). The cumulative "every exhausted piece so far"
// list now comes straight from the server (GameState.exhaustedWhite/Black) —
// it's authoritative and carries homeSquare, which can't be derived client-
// side from pieceHistory (origin squares aren't in it). Nothing here talks to
// the server — it's all pure derivation from data the game state carries.
import type { PieceType } from "../data/pieceThemes";
import type { PieceStateDto, WireMove } from "../api/games";
import { squareName } from "./history";
import type { PlacedPiece } from "./fen";

/**
 * Seed a freshly-parsed starting position with each piece's starting HP, by
 * type — the frontend-local-engine equivalent of the backend's BoardParser
 * seeding currentHp from the roster. Used by Board Explorer, which has no
 * server/pieceHistory to derive HP from the way the live game does; empty/
 * missing hpByType (any non-HP game) leaves every piece's HP unset, as before.
 */
export function seedStartingHp(
  pieces: PlacedPiece[],
  hpByType: Partial<Record<PieceType, number>>,
): PlacedPiece[] {
  return pieces.map((p) => {
    const max = hpByType[p.type];
    // Elixir phase 2 (Revive): a piece's home square is simply wherever it
    // started — seeded here, alongside HP, since this is the one place Board
    // Explorer constructs the game's starting position.
    return max == null ? p : { ...p, currentHp: max, maxHp: max, homeSquare: { file: p.file, rank: p.rank } };
  });
}

/**
 * Starting HP per piece type, read from the game's own start position
 * (pieceHistory[0]) rather than the game definition's roster — every piece
 * present at the start already shows its type's max, so there's no need to
 * thread the roster's startingHp through the frontend catalog separately.
 */
export function maxHpByType(pieceHistory: PieceStateDto[][] | undefined): Partial<Record<PieceType, number>> {
  const start = pieceHistory?.[0] ?? [];
  const out: Partial<Record<PieceType, number>> = {};
  for (const p of start) {
    if (p.currentHp != null) out[p.code as PieceType] = p.currentHp;
  }
  return out;
}

/** Merge each piece's current/max HP and active enchantments onto its
 *  placed-piece entry, by square. */
export function withHp(
  pieces: PlacedPiece[],
  stateAtPly: PieceStateDto[] | undefined,
  maxByType: Partial<Record<PieceType, number>>,
): PlacedPiece[] {
  if (!stateAtPly?.length) return pieces;
  const bySquare = new Map(stateAtPly.map((p) => [p.square, p] as const));
  return pieces.map((p) => {
    const dto = bySquare.get(squareName(p.file, p.rank));
    if (!dto) return p;
    const enchantments = dto.enchantments?.length ? dto.enchantments : undefined;
    if (dto.currentHp == null) return enchantments ? { ...p, enchantments } : p;
    return { ...p, currentHp: dto.currentHp, maxHp: maxByType[p.type], enchantments };
  });
}

/** A piece removed by its own HP exhaustion on one specific ply. */
export interface Exhaustion {
  file: number;
  rank: number;
  color: "white" | "black";
  code: string;
  /** Its HP the instant before the attack that removed it (always 1). */
  hpBeforeRemoval: number | null;
}

/**
 * Whether ply index `i` (0-based, matching moves[i]) exhausted its own mover.
 * Compares consecutive pieceHistory snapshots: after a move, its own
 * destination square should be occupied by the mover (or, on a promoting
 * move, the promoted piece) — if it isn't, the mover spent its last attack and
 * was removed along with whatever it captured.
 */
function exhaustionOnPly(
  i: number,
  moves: WireMove[],
  pieceHistory: PieceStateDto[][],
): Exhaustion | null {
  const move = moves[i];
  const before = pieceHistory[i];
  const after = pieceHistory[i + 1];
  if (!before || !after) return null;

  const fromSquare = squareName(move.fromFile, move.fromRank);
  const toSquare = squareName(move.toFile, move.toRank);
  const mover = before.find((p) => p.square === fromSquare);
  if (!mover) return null;

  const survived = after.some((p) => p.square === toSquare && p.color === mover.color);
  if (survived) return null;

  return {
    file: move.toFile,
    rank: move.toRank,
    color: mover.color,
    code: move.promotion ?? mover.code,
    hpBeforeRemoval: mover.currentHp,
  };
}

/**
 * Whether the LATEST ply exhausted its own mover — for playing the removal
 * effect the instant it happens, rather than the full-game accumulation
 * exhaustedPieces() does for the captured tray.
 */
export function lastMoveExhaustion(
  moves: WireMove[] | undefined,
  pieceHistory: PieceStateDto[][] | undefined,
): Exhaustion | null {
  if (!moves?.length || !pieceHistory) return null;
  return exhaustionOnPly(moves.length - 1, moves, pieceHistory);
}
