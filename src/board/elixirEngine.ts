// Elixir, ported client-side for Board Explorer (a 100% local sandbox with no
// backend game session) — mirrors egg-chess-service's engine/GameReplay logic
// exactly, grown one piece at a time: accrual first, then casting (Restoration),
// then enchantments + duration ticking, then board effects + move-gen gating,
// then revive. See the "port elixir into Board Explorer" plan for the staging.

import { ELIXIR_ITEMS, type ElixirItemDef } from "../data/elixirItems";
import type { PlacedPiece } from "./fen";
import type { ActiveEnchantmentDto } from "../api/games";
import type { PieceColor, PieceType } from "../data/pieceThemes";

const ELIXIR_CAP = 10;
type Square = { file: number; rank: number };

/** An active board effect on one square — mirrors the live game's ActiveBoardEffectDto shape. */
export interface ActiveBoardEffect {
  code: string;
  turnsRemaining: number | null;
}

/** Board-effect state, keyed by `${file},${rank}`. Empty until Stage 4 ever puts anything in it. */
export type BoardEffectMap = Map<string, ActiveBoardEffect[]>;

function effectKey(file: number, rank: number): string {
  return `${file},${rank}`;
}

/** Whether a board effect of `code` is active at (file, rank) — the TS `Position.hasBoardEffect`. */
export function hasBoardEffect(boardEffects: BoardEffectMap, file: number, rank: number, code: string): boolean {
  return boardEffects.get(effectKey(file, rank))?.some((e) => e.code === code) ?? false;
}

/** An exhausted piece still eligible for Revive. Populated starting Stage 5. */
export interface ExhaustedPieceLocal {
  code: PieceType;
  color: PieceColor;
  homeSquare: Square;
}

export interface CastResult {
  pieces: PlacedPiece[];
  boardEffects: BoardEffectMap;
  /** Set only on a successful REVIVE — the caller removes it from its own exhausted registry. */
  revived?: ExhaustedPieceLocal;
}

/** An item's elixir cost, or 0 for an unknown/absent code (nothing cast = nothing spent). */
export function costOf(itemCode: string | null | undefined): number {
  return ELIXIR_ITEMS.find((i) => i.code === itemCode)?.cost ?? 0;
}

/**
 * One color's elixir balance after their own turn: spend (if they cast
 * something) first, then +1, capped at 10 — matches GameReplay.java's
 * `elixir = min(CAP, max(0, elixir - spend) + 1)` exactly. Only ever called
 * for the color whose turn it was; the other color's balance is untouched
 * until their own turn.
 */
export function accrueElixir(prevBalance: number, spent: number): number {
  return Math.min(ELIXIR_CAP, Math.max(0, prevBalance - spent) + 1);
}

/** +`amount` HP to the piece at `target`, capped at its own type's max. No-op if there's no piece there, it's already full, or it's a non-HP game (currentHp null). */
function heal(pieces: PlacedPiece[], target: Square, amount: number, hpByType: Partial<Record<PieceType, number>>): PlacedPiece[] {
  return pieces.map((p) => {
    if (p.file !== target.file || p.rank !== target.rank || p.currentHp == null) return p;
    const max = hpByType[p.type] ?? p.maxHp ?? p.currentHp;
    return { ...p, currentHp: Math.min(max, p.currentHp + amount) };
  });
}

/**
 * Moves 1 HP from the piece at `source` to the piece at `dest`. No-op if
 * either square is empty, the source would drop below the floor of 1, or the
 * destination is already at its max — matches Engine.java's `transfuse`.
 */
function transfuse(pieces: PlacedPiece[], source: Square, dest: Square, hpByType: Partial<Record<PieceType, number>>): PlacedPiece[] {
  const src = pieces.find((p) => p.file === source.file && p.rank === source.rank);
  const dst = pieces.find((p) => p.file === dest.file && p.rank === dest.rank);
  if (!src || !dst || src.currentHp == null || dst.currentHp == null) return pieces;
  if (src.currentHp <= 1) return pieces;
  const dstMax = hpByType[dst.type] ?? dst.maxHp ?? dst.currentHp;
  if (dst.currentHp >= dstMax) return pieces;
  return pieces.map((p) => {
    if (p === src) return { ...p, currentHp: p.currentHp! - 1 };
    if (p === dst) return { ...p, currentHp: Math.min(dstMax, p.currentHp! + 1) };
    return p;
  });
}

/** Whether `piece` currently carries an active enchantment of `code`. */
export function hasEnchantment(piece: PlacedPiece, code: string): boolean {
  return piece.enchantments?.some((e) => e.code === code) ?? false;
}

/** `list` with any `code` entry removed (consuming a charge) — undefined, not [], once empty (matches PlacedPiece's own optional-field convention). */
export function withoutEnchantment(
  list: ActiveEnchantmentDto[] | undefined,
  code: string,
): ActiveEnchantmentDto[] | undefined {
  if (!list?.length) return list;
  const next = list.filter((e) => e.code !== code);
  return next.length ? next : undefined;
}

/**
 * Attach/refresh an enchantment on the piece at `target` — replaces any
 * existing same-code entry rather than stacking (recast refreshes the clock,
 * doesn't extend it), matching `Engine.enchant`.
 */
function enchant(pieces: PlacedPiece[], target: Square, code: string, turnsRemaining: number | null): PlacedPiece[] {
  return pieces.map((p) => {
    if (p.file !== target.file || p.rank !== target.rank) return p;
    const next = (p.enchantments ?? []).filter((e) => e.code !== code);
    next.push({ code, turnsRemaining });
    return { ...p, enchantments: next };
  });
}

/**
 * Decrements every TIMED enchantment (Ward, Immunity — `turnsRemaining` not
 * null) on `color`'s own pieces by 1, dropping it at 0. Untimed ones (Sword,
 * Shield, Vengeance) are untouched here — they only ever expire by being
 * consumed at the point of use (see applyMove's combat-cost branch in
 * moves.ts). Called once per move, for the color about to move next — so a
 * Ward cast on your turn blocks exactly one full opponent turn, then expires
 * right as it becomes your turn again. Matches `Engine.tickEnchantments`.
 */
export function tickEnchantments(pieces: PlacedPiece[], color: PieceColor): PlacedPiece[] {
  return pieces.map((p) => {
    if (p.color !== color || !p.enchantments?.length) return p;
    const next = p.enchantments
      .map((e) => (e.turnsRemaining == null ? e : { ...e, turnsRemaining: e.turnsRemaining - 1 }))
      .filter((e) => e.turnsRemaining == null || e.turnsRemaining > 0);
    return { ...p, enchantments: next.length ? next : undefined };
  });
}

/**
 * Attaches `code` to `target`'s square, replacing any existing entry of that
 * same code (refresh, not stack — same rule Enchantments' `enchant` follows).
 * Works on an EMPTY square, unlike `enchant` — that's the whole reason this
 * is keyed on the board rather than a piece. Matches `Engine.applyBoardEffect`.
 */
function applyBoardEffect(
  boardEffects: BoardEffectMap,
  target: Square,
  code: string,
  turnsRemaining: number | null,
): BoardEffectMap {
  const key = effectKey(target.file, target.rank);
  const updated = (boardEffects.get(key) ?? []).filter((e) => e.code !== code);
  updated.push({ code, turnsRemaining });
  const next = new Map(boardEffects);
  next.set(key, updated);
  return next;
}

/**
 * Freeze: the one Board Effect item that targets a piece, not a square — no
 * effect at all against Ward/Immunity (blocked, not consumed); consumes
 * Shield if present instead of landing; otherwise a normal 3-turn enchant.
 * Matches `Engine.applyFreeze`.
 */
function applyFreeze(pieces: PlacedPiece[], target: Square): PlacedPiece[] {
  const piece = pieces.find((p) => p.file === target.file && p.rank === target.rank);
  if (!piece) return pieces;
  if (hasEnchantment(piece, "WARD") || hasEnchantment(piece, "IMMUNITY")) return pieces;
  if (hasEnchantment(piece, "SHIELD")) {
    return pieces.map((p) => (p === piece ? { ...p, enchantments: withoutEnchantment(p.enchantments, "SHIELD") } : p));
  }
  return enchant(pieces, target, "FREEZE", 3);
}

/** 1 HP of Poison damage to whoever's standing on (file, rank) — blocked by Ward/Immunity, consumes Shield, otherwise removes the piece at 0 HP. */
function damagePoison(pieces: PlacedPiece[], file: number, rank: number): PlacedPiece[] {
  const occupant = pieces.find((p) => p.file === file && p.rank === rank);
  if (!occupant || occupant.currentHp == null) return pieces;
  if (hasEnchantment(occupant, "WARD") || hasEnchantment(occupant, "IMMUNITY")) return pieces;
  if (hasEnchantment(occupant, "SHIELD")) {
    return pieces.map((p) =>
      p === occupant ? { ...p, enchantments: withoutEnchantment(p.enchantments, "SHIELD") } : p,
    );
  }
  const hp = occupant.currentHp - 1;
  if (hp <= 0) return pieces.filter((p) => p !== occupant);
  return pieces.map((p) => (p === occupant ? { ...p, currentHp: hp } : p));
}

/**
 * Ticks every timed Board Effect (Poison/Barricade/Quicksand/Sanctuary) down
 * by one ROUND — not one ply, unlike tickEnchantments, since these hit both
 * colors indiscriminately rather than being a self-buff with an obvious
 * owner. Called once a round completes (see BoardExplorerPage's commitMove —
 * anchored to White being the game's own first-to-move color, same as
 * GameState.apply's isNewRound). Healing Rune (null turnsRemaining) is
 * untouched — it only ever expires by being consumed, in applyMove.
 *
 * "Active before decrement" matters here: a 3-round Poison must damage on
 * rounds 1, 2, AND 3 before disappearing, so whether it deals damage is
 * decided before the decrement, not after. Returns which color(s), if any,
 * lost their king to Poison this tick — compared before/after within this
 * one call, same as GameState.apply compares across tickBoardEffects.
 */
export function tickBoardEffects(
  pieces: PlacedPiece[],
  boardEffects: BoardEffectMap,
): { pieces: PlacedPiece[]; boardEffects: BoardEffectMap; kingExhausted: PieceColor[] } {
  if (boardEffects.size === 0) return { pieces, boardEffects, kingExhausted: [] };

  const nextEffects: BoardEffectMap = new Map();
  let nextPieces = pieces;
  for (const [key, list] of boardEffects) {
    const [file, rank] = key.split(",").map(Number);
    const updated: ActiveBoardEffect[] = [];
    let hasPoison = false;
    for (const e of list) {
      if (e.turnsRemaining == null) {
        updated.push(e); // Healing Rune — never ticked here
        continue;
      }
      if (e.code === "POISON") hasPoison = true;
      const remaining = e.turnsRemaining - 1;
      if (remaining > 0) updated.push({ ...e, turnsRemaining: remaining });
    }
    if (updated.length) nextEffects.set(key, updated);
    if (hasPoison) nextPieces = damagePoison(nextPieces, file, rank);
  }

  const kingPresent = (ps: PlacedPiece[], color: PieceColor) => ps.some((p) => p.type === "king" && p.color === color);
  const kingExhausted = (["white", "black"] as PieceColor[]).filter(
    (c) => kingPresent(pieces, c) && !kingPresent(nextPieces, c),
  );

  return { pieces: nextPieces, boardEffects: nextEffects, kingExhausted };
}

/**
 * Returns an exhausted piece to its home square at 1 HP — matches
 * `Engine.revive`. `reviveInfo` is looked up by the CALLER (BoardExplorerPage,
 * against its own running registry), the same split `GameReplay.applyCast`
 * uses, since knowing which exhausted piece a home square belongs to isn't
 * something this function can derive from the board alone. The target square
 * is re-verified empty HERE, live — a second piece may have moved onto it
 * since the registry entry was created.
 */
function revive(
  pieces: PlacedPiece[],
  target: Square,
  reviveInfo: ExhaustedPieceLocal,
  hpByType: Partial<Record<PieceType, number>>,
): PlacedPiece[] | null {
  if (pieces.some((p) => p.file === target.file && p.rank === target.rank)) return null;
  const revived: PlacedPiece = {
    file: target.file,
    rank: target.rank,
    color: reviveInfo.color,
    type: reviveInfo.code,
    currentHp: 1,
    maxHp: hpByType[reviveInfo.code],
    homeSquare: target,
  };
  return [...pieces, revived];
}

/**
 * Apply an elixir cast to a position — the TS port of `Engine.applyItem`,
 * grown stage by stage (see the file header). Every item now has a real
 * effect.
 */
export function applyItem(
  pieces: PlacedPiece[],
  boardEffects: BoardEffectMap,
  itemCode: string,
  caster: PieceColor,
  target1: Square | null,
  target2: Square | null,
  hpByType: Partial<Record<PieceType, number>>,
  reviveInfo: ExhaustedPieceLocal | null,
): CastResult {
  switch (itemCode) {
    case "REVIVE": {
      if (!target1 || !reviveInfo) return { pieces, boardEffects };
      const revived = revive(pieces, target1, reviveInfo, hpByType);
      return revived ? { pieces: revived, boardEffects, revived: reviveInfo } : { pieces, boardEffects };
    }
    case "MEND":
      return target1 ? { pieces: heal(pieces, target1, 1, hpByType), boardEffects } : { pieces, boardEffects };
    case "REJUVENATE":
      return target1 ? { pieces: heal(pieces, target1, 2, hpByType), boardEffects } : { pieces, boardEffects };
    case "ROYAL_REMEDY": {
      const king = pieces.find((p) => p.type === "king" && p.color === caster);
      if (!king) return { pieces, boardEffects };
      return { pieces: heal(pieces, { file: king.file, rank: king.rank }, 1, hpByType), boardEffects };
    }
    case "TRANSFUSION":
      return target1 && target2
        ? { pieces: transfuse(pieces, target1, target2, hpByType), boardEffects }
        : { pieces, boardEffects };
    case "SWORD":
      return target1 ? { pieces: enchant(pieces, target1, "SWORD", null), boardEffects } : { pieces, boardEffects };
    case "SHIELD":
      return target1 ? { pieces: enchant(pieces, target1, "SHIELD", null), boardEffects } : { pieces, boardEffects };
    case "VENGEANCE":
      return target1
        ? { pieces: enchant(pieces, target1, "VENGEANCE", null), boardEffects }
        : { pieces, boardEffects };
    case "WARD":
      return target1 ? { pieces: enchant(pieces, target1, "WARD", 1), boardEffects } : { pieces, boardEffects };
    case "IMMUNITY":
      return target1 ? { pieces: enchant(pieces, target1, "IMMUNITY", 3), boardEffects } : { pieces, boardEffects };
    case "POISON":
      return target1 ? { pieces, boardEffects: applyBoardEffect(boardEffects, target1, "POISON", 3) } : { pieces, boardEffects };
    case "BARRICADE":
      return target1
        ? { pieces, boardEffects: applyBoardEffect(boardEffects, target1, "BARRICADE", 3) }
        : { pieces, boardEffects };
    case "QUICKSAND":
      return target1
        ? { pieces, boardEffects: applyBoardEffect(boardEffects, target1, "QUICKSAND", 3) }
        : { pieces, boardEffects };
    case "SANCTUARY":
      return target1
        ? { pieces, boardEffects: applyBoardEffect(boardEffects, target1, "SANCTUARY", 3) }
        : { pieces, boardEffects };
    case "HEALING_RUNE":
      return target1
        ? { pieces, boardEffects: applyBoardEffect(boardEffects, target1, "HEALING_RUNE", null) }
        : { pieces, boardEffects };
    case "FREEZE":
      return target1 ? { pieces: applyFreeze(pieces, target1), boardEffects } : { pieces, boardEffects };
    default:
      return { pieces, boardEffects };
  }
}

/**
 * Squares a legal next pick for `item` may land on, given the current board
 * and (for Revive) the caster's own exhausted pieces — the TS port of
 * GamePage.tsx's own `elixirValidTargets`, so a click Board Explorer
 * highlights as valid is one the eventual `applyItem` call actually accepts.
 * Covers every item's TARGETING rule already (ownership/emptiness), even for
 * items `applyItem` doesn't act on yet — arming one of those is prevented at
 * the shop (ElixirStore's `isItemUnavailable`), not here.
 */
export function validTargetsFor(
  item: ElixirItemDef,
  board: PlacedPiece[],
  casterColor: PieceColor,
  exhausted: ExhaustedPieceLocal[],
  alreadyPicked: Square[],
): Square[] {
  const isPicked = (f: number, r: number) => alreadyPicked.some((p) => p.file === f && p.rank === r);
  const isFullHp = (p: PlacedPiece) => p.currentHp != null && p.maxHp != null && p.currentHp >= p.maxHp;
  switch (item.code) {
    case "MEND":
    case "REJUVENATE":
      return board
        .filter((p) => p.color === casterColor && p.type !== "king" && !isPicked(p.file, p.rank) && !isFullHp(p))
        .map((p) => ({ file: p.file, rank: p.rank }));
    case "TRANSFUSION":
      return board
        .filter(
          (p) =>
            p.color === casterColor &&
            p.type !== "king" &&
            !isPicked(p.file, p.rank) &&
            (alreadyPicked.length === 0 ? (p.currentHp ?? 0) > 1 : !isFullHp(p)),
        )
        .map((p) => ({ file: p.file, rank: p.rank }));
    case "REVIVE":
      return exhausted
        .filter((e) => e.color === casterColor)
        .map((e) => e.homeSquare)
        .filter((sq) => !isPicked(sq.file, sq.rank) && !board.some((p) => p.file === sq.file && p.rank === sq.rank));
    case "SWORD":
    case "SHIELD":
    case "VENGEANCE":
    case "WARD":
    case "IMMUNITY":
      return board
        .filter((p) => p.color === casterColor && p.type !== "king" && !isPicked(p.file, p.rank))
        .map((p) => ({ file: p.file, rank: p.rank }));
    case "POISON":
    case "BARRICADE":
    case "QUICKSAND":
    case "SANCTUARY":
    case "HEALING_RUNE": {
      const out: Square[] = [];
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          if (!isPicked(f, r) && !board.some((p) => p.file === f && p.rank === r)) out.push({ file: f, rank: r });
        }
      }
      return out;
    }
    case "FREEZE":
      return board
        .filter((p) => p.color !== casterColor && p.type !== "king" && !isPicked(p.file, p.rank))
        .map((p) => ({ file: p.file, rank: p.rank }));
    default:
      return [];
  }
}
