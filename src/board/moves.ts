import { MoveMode, MoveType, type CastlingRule, type PieceDefinition } from "../data/types";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import type { PlacedPiece } from "./fen";
import type { MoveRecord } from "./history";
import { hasBoardEffect, hasEnchantment, withoutEnchantment, type BoardEffectMap } from "./elixirEngine";

const opposite = (c: PieceColor): PieceColor => (c === "white" ? "black" : "white");
type DefMap = Map<PieceType, PieceDefinition>;

/**
 * Shared "no board effects" default for every function below that takes one —
 * every call site outside an HP-elixir game (puzzles, the live game's own
 * local hinting) simply omits it and gets today's behavior unchanged.
 */
const NO_BOARD_EFFECTS: BoardEffectMap = new Map();

/** A square a selected piece can move to, and whether it's a capture. */
export interface MoveTarget {
  file: number;
  rank: number;
  kind: "move" | "capture";
  /** Present when this target is a castling move — the rook also relocates. */
  castle?: {
    rookFrom: { file: number; rank: number };
    rookTo: { file: number; rank: number };
  };
  /** Square of the captured piece, when it differs from the destination
   *  (en passant). Absent for normal captures (captured piece is on the target). */
  capturedSquare?: { file: number; rank: number };
}

const onBoard = (n: number) => n >= 0 && n <= 7;

/**
 * Compute the squares a piece can reach, from its data-driven PieceDefinition.
 * Pure: given the current placement, the piece, and a type→definition lookup, it
 * returns the reachable squares (move/capture). No turn/legality/check rules yet
 * — just the raw movement each piece's definition allows.
 *
 * `isInitial` gates `initial_only` moves (e.g. the pawn's double step). For the
 * Board Explorer, positions are the game's start, so every piece is unmoved.
 *
 * `boardEffects` (Elixir phase 2): Quicksand immobilizes whoever's standing on
 * it, same as a Freeze enchantment — both checked up front, before any
 * movement pattern runs, same as Engine.pieceMoves. Barricade is impassable
 * terrain inside the slide loop (blocks landing AND passing through, even for
 * a leap's single step). Sanctuary suppresses a capture OFFER on a
 * non-king-occupied square without lifting the block on sliding past it —
 * the square still stops the slide either way.
 */
export function generateMoves(
  pieces: PlacedPiece[],
  from: PlacedPiece,
  defs: Map<PieceType, PieceDefinition>,
  isInitial = true,
  boardEffects: BoardEffectMap = NO_BOARD_EFFECTS,
): MoveTarget[] {
  const def = defs.get(from.type);
  if (!def) return [];
  if (hasBoardEffect(boardEffects, from.file, from.rank, "QUICKSAND")) return [];
  if (hasEnchantment(from, "FREEZE")) return [];

  const occupied = new Map<string, PlacedPiece>();
  for (const p of pieces) occupied.set(`${p.file},${p.rank}`, p);

  // Positive dy in a definition means "forward": toward rank 8 for white, rank 1
  // for black. Flipping dy makes asymmetric pieces (pawns) work for both colors.
  const forward = from.color === "white" ? 1 : -1;

  const seen = new Set<string>();
  const out: MoveTarget[] = [];
  const add = (f: number, r: number, kind: MoveTarget["kind"]) => {
    const key = `${f},${r}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ file: f, rank: r, kind });
  };

  for (const move of def.moves) {
    if (move.initial_only && !isInitial) continue;
    const maxRange = move.type === MoveType.LEAP ? 1 : Math.max(1, move.range);
    for (const dir of move.directions) {
      for (let step = 1; step <= maxRange; step++) {
        const f = from.file + dir.dx * step;
        const r = from.rank + dir.dy * forward * step;
        if (!onBoard(f) || !onBoard(r)) break;
        if (hasBoardEffect(boardEffects, f, r, "BARRICADE")) break;

        const occupant = occupied.get(`${f},${r}`);
        if (occupant) {
          // Any piece blocks further sliding; capture the square only if enemy,
          // this move can capture, and the occupant isn't Sanctuary-protected.
          const sanctuaried = occupant.type !== "king" && hasBoardEffect(boardEffects, f, r, "SANCTUARY");
          if (occupant.color !== from.color && move.mode !== MoveMode.MOVE && !sanctuaried) add(f, r, "capture");
          break;
        }
        // Empty square: reachable unless this move is capture-only.
        if (move.mode !== MoveMode.CAPTURE) add(f, r, "move");
        // A leap is a single hop; a slide keeps going until blocked/out of range.
        if (move.type === MoveType.LEAP) break;
      }
    }
  }

  return out;
}

/**
 * Castling targets for a king, from the game's castling rules. Requires the king
 * and the specific rook to be unmoved (via `unmoved`) and all squares between
 * them empty. Does NOT yet enforce check-safety (king not in/through/into check).
 */
export function generateCastling(
  pieces: PlacedPiece[],
  king: PlacedPiece,
  rules: CastlingRule[],
  unmoved: (file: number, rank: number) => boolean,
): MoveTarget[] {
  if (!unmoved(king.file, king.rank)) return [];

  const at = new Map<string, PlacedPiece>();
  for (const p of pieces) at.set(`${p.file},${p.rank}`, p);
  const rank = king.rank;
  const out: MoveTarget[] = [];

  for (const rule of rules) {
    const rook = at.get(`${rule.rookFromFile},${rank}`);
    if (!rook || rook.type !== "rook" || rook.color !== king.color) continue;
    if (!unmoved(rule.rookFromFile, rank)) continue;

    // All squares strictly between the king and the rook must be empty.
    const lo = Math.min(king.file, rule.rookFromFile) + 1;
    const hi = Math.max(king.file, rule.rookFromFile) - 1;
    let blocked = false;
    for (let f = lo; f <= hi; f++) {
      if (at.has(`${f},${rank}`)) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    out.push({
      file: rule.kingToFile,
      rank,
      kind: "move",
      castle: {
        rookFrom: { file: rule.rookFromFile, rank },
        rookTo: { file: rule.rookToFile, rank },
      },
    });
  }

  return out;
}

/**
 * En-passant capture for a pawn, based on the immediately preceding move. If the
 * last move was an enemy pawn's two-square advance landing beside this pawn, the
 * pawn may capture diagonally onto the passed-over square, removing that pawn
 * (which sits on the destination's *side*, not on the destination).
 */
export function generateEnPassant(
  pieces: PlacedPiece[],
  pawn: PlacedPiece,
  lastMove: MoveRecord | undefined,
): MoveTarget[] {
  if (!lastMove || lastMove.type !== "pawn" || lastMove.color === pawn.color) return [];
  // Last move must be a straight two-square advance...
  if (lastMove.from.file !== lastMove.to.file || Math.abs(lastMove.to.rank - lastMove.from.rank) !== 2) return [];
  // ...landing directly beside our pawn.
  if (lastMove.to.rank !== pawn.rank || Math.abs(lastMove.to.file - pawn.file) !== 1) return [];

  const forward = pawn.color === "white" ? 1 : -1;
  const targetRank = pawn.rank + forward;
  if ((lastMove.from.rank + lastMove.to.rank) / 2 !== targetRank) return []; // passed square is forward-diagonal

  const at = new Map<string, PlacedPiece>();
  for (const p of pieces) at.set(`${p.file},${p.rank}`, p);
  if (at.has(`${lastMove.to.file},${targetRank}`)) return []; // passed square must be empty
  const victim = at.get(`${lastMove.to.file},${lastMove.to.rank}`);
  if (!victim || victim.color === pawn.color) return [];

  return [
    {
      file: lastMove.to.file,
      rank: targetRank,
      kind: "capture",
      capturedSquare: { file: lastMove.to.file, rank: lastMove.to.rank },
    },
  ];
}

/**
 * Apply a move target to a board, returning the next pieces, any captured
 * piece, and (hit points phase 1) any piece the move itself exhausted. Handles
 * castling (rook also moves), en passant (offset capture) and promotion (type
 * change, and — for HP games — resetting HP to the new type's max). Pure —
 * used for both execution and legality checks.
 *
 * `hpByType` is the active game's per-type starting HP (`GameDefinition.hpByType`,
 * empty for a non-HP game) — only needed to resolve a *promoted* piece's fresh
 * max; a non-promoting move just carries the mover's own currentHp/maxHp
 * forward via the spread below, no lookup required.
 *
 * Note: `legalMoves`' speculative calls never pass `promotion` (a pseudo-legal
 * target doesn't know the eventual choice), so a promoting capture is legality-
 * tested as if the pawn stayed a pawn — a pre-existing simplification (attack
 * patterns already differ pre/post-promotion there too) that this HP work
 * doesn't newly introduce, just extends to HP.
 *
 * `boardEffects` (Elixir phase 2): Healing Rune is the one Board Effect
 * consumed here rather than in the once-per-round tick — the mover lands on
 * the rune's square, heals 1 HP (no overheal, same rule Mend/Rejuvenate
 * follow), and the rune is spent. Returned `boardEffects` only ever differs
 * from the input when that happened; every other caller can ignore it.
 */
export function applyMove(
  pieces: PlacedPiece[],
  from: { file: number; rank: number },
  target: MoveTarget,
  promotion?: PieceType,
  hpByType: Partial<Record<PieceType, number>> = {},
  boardEffects: BoardEffectMap = NO_BOARD_EFFECTS,
): { pieces: PlacedPiece[]; captured?: PlacedPiece; exhausted?: PlacedPiece; boardEffects: BoardEffectMap } {
  const mover = pieces.find((p) => p.file === from.file && p.rank === from.rank);
  if (!mover) return { pieces, boardEffects };

  if (target.castle) {
    const { rookFrom, rookTo } = target.castle;
    const next = pieces.map((p) => {
      if (p.file === from.file && p.rank === from.rank) return { ...p, file: target.file, rank: target.rank };
      if (p.file === rookFrom.file && p.rank === rookFrom.rank) return { ...p, file: rookTo.file, rank: rookTo.rank };
      return p;
    });
    return { pieces: next, boardEffects };
  }

  const capSq = target.capturedSquare ?? { file: target.file, rank: target.rank };
  const captured = pieces.find((p) => p.file === capSq.file && p.rank === capSq.rank && p.color !== mover.color);

  let placed: PlacedPiece | null = {
    ...mover,
    file: target.file,
    rank: target.rank,
    // A promotion is a new piece in every sense HP already tracks — its
    // enchantments reset too rather than carrying over from the pawn.
    ...(promotion ? { type: promotion, currentHp: hpByType[promotion], maxHp: hpByType[promotion], enchantments: undefined } : {}),
  };
  // Hit points phase 1: an attack costs the attacker 1 HP; hitting 0 removes it
  // right after the capture completes (Option A) — the defender still dies
  // normally either way, via the filter below. Elixir phase 2 (Enchantments):
  // Sword cancels this cost outright (and, per the locked rule, also cancels
  // a defending Vengeance's bonus rather than letting the two partially
  // collide — both are spent on this one swing). Otherwise a defending
  // Vengeance adds +1 cost, absorbed by the attacker's own Shield (consumed)
  // or blocked without being consumed by Ward/Immunity — matches
  // Engine.apply's exact priority order.
  let exhausted: PlacedPiece | undefined;
  if (captured && placed.currentHp != null) {
    // Captured up front: the enchantment rewrite below reassigns `placed`,
    // which drops the non-null narrowing the condition above just established.
    const hp = placed.currentHp;
    let cost = 1;
    let enchantments = placed.enchantments;
    if (hasEnchantment(placed, "SWORD")) {
      cost = 0;
      enchantments = withoutEnchantment(enchantments, "SWORD");
    } else if (hasEnchantment(captured, "VENGEANCE")) {
      if (hasEnchantment(placed, "SHIELD")) {
        enchantments = withoutEnchantment(enchantments, "SHIELD");
      } else if (!hasEnchantment(placed, "WARD") && !hasEnchantment(placed, "IMMUNITY")) {
        cost += 1;
      }
    }
    placed = { ...placed, enchantments };
    const remaining = hp - cost;
    if (remaining <= 0) {
      exhausted = placed;
      placed = null;
    } else {
      placed = { ...placed, currentHp: remaining };
    }
  }

  // Board Effects, Healing Rune: the one true on-entry trigger (every other
  // Board Effect is governed by the once-per-round tick in tickBoardEffects
  // instead) — heals whoever lands here, no-overheal, then the rune is spent.
  let nextBoardEffects = boardEffects;
  if (placed && placed.currentHp != null && hasBoardEffect(boardEffects, target.file, target.rank, "HEALING_RUNE")) {
    const max = hpByType[placed.type] ?? placed.maxHp ?? placed.currentHp;
    placed = { ...placed, currentHp: Math.min(max, placed.currentHp + 1) };
    const key = `${target.file},${target.rank}`;
    const remaining = (boardEffects.get(key) ?? []).filter((e) => e.code !== "HEALING_RUNE");
    nextBoardEffects = new Map(boardEffects);
    if (remaining.length) nextBoardEffects.set(key, remaining);
    else nextBoardEffects.delete(key);
  }

  const next = pieces
    .filter((p) => !(p.file === capSq.file && p.rank === capSq.rank && p.color !== mover.color))
    .flatMap((p) => (p.file !== from.file || p.rank !== from.rank ? [p] : placed ? [placed] : []));
  return { pieces: next, captured, exhausted, boardEffects: nextBoardEffects };
}

/**
 * Whether `attacker` attacks `target`, treating capture-capable moves as
 * attacks. Barricade blocks this too (the same wall it is everywhere else),
 * which is what lets a king stand safely beside a slider with a Barricade
 * between them. Unlike `generateMoves`, this does NOT check Quicksand/Freeze
 * on the attacker — a frozen/mired piece still THREATENS its squares (still
 * gives check, still defends them), it just can't actually move there —
 * matches Engine's own `attacks`.
 */
function attacksSquare(
  attacker: PlacedPiece,
  target: { file: number; rank: number },
  occupied: Set<string>,
  defs: DefMap,
  boardEffects: BoardEffectMap,
): boolean {
  const def = defs.get(attacker.type);
  if (!def) return false;
  const forward = attacker.color === "white" ? 1 : -1;
  for (const move of def.moves) {
    if (move.mode === MoveMode.MOVE) continue; // only capture-capable moves attack
    const maxRange = move.type === MoveType.LEAP ? 1 : Math.max(1, move.range);
    for (const dir of move.directions) {
      for (let step = 1; step <= maxRange; step++) {
        const f = attacker.file + dir.dx * step;
        const r = attacker.rank + dir.dy * forward * step;
        if (!onBoard(f) || !onBoard(r)) break;
        if (hasBoardEffect(boardEffects, f, r, "BARRICADE")) break;
        if (f === target.file && r === target.rank) return true;
        if (occupied.has(`${f},${r}`)) break; // blocked (target itself is caught above)
        if (move.type === MoveType.LEAP) break;
      }
    }
  }
  return false;
}

/** Whether any piece of `byColor` attacks the square. */
export function isSquareAttacked(
  pieces: PlacedPiece[],
  square: { file: number; rank: number },
  byColor: PieceColor,
  defs: DefMap,
  boardEffects: BoardEffectMap = NO_BOARD_EFFECTS,
): boolean {
  const occupied = new Set(pieces.map((p) => `${p.file},${p.rank}`));
  return pieces.some((p) => p.color === byColor && attacksSquare(p, square, occupied, defs, boardEffects));
}

/**
 * The pieces of `byColor` that attack the square — e.g. the piece(s) giving
 * check to a king. Returns all attackers, so a double check yields both (and a
 * discovered check finds the real attacker, not whichever piece just moved).
 */
export function attackersOf(
  pieces: PlacedPiece[],
  square: { file: number; rank: number },
  byColor: PieceColor,
  defs: DefMap,
  boardEffects: BoardEffectMap = NO_BOARD_EFFECTS,
): PlacedPiece[] {
  const occupied = new Set(pieces.map((p) => `${p.file},${p.rank}`));
  return pieces.filter((p) => p.color === byColor && attacksSquare(p, square, occupied, defs, boardEffects));
}

/** The square of `color`'s king, or null. */
export function findKingSquare(pieces: PlacedPiece[], color: PieceColor): { file: number; rank: number } | null {
  const king = pieces.find((p) => p.type === "king" && p.color === color);
  return king ? { file: king.file, rank: king.rank } : null;
}

/** Whether `color`'s king is currently attacked. */
export function isInCheck(
  pieces: PlacedPiece[],
  color: PieceColor,
  defs: DefMap,
  boardEffects: BoardEffectMap = NO_BOARD_EFFECTS,
): boolean {
  const king = findKingSquare(pieces, color);
  return king != null && isSquareAttacked(pieces, king, opposite(color), defs, boardEffects);
}

/**
 * Filter pseudo-legal targets to those that don't leave the mover's own king in
 * check. Castling additionally requires the king to be safe on every square it
 * passes over (not in/through/into check).
 */
export function legalMoves(
  pieces: PlacedPiece[],
  from: { file: number; rank: number },
  targets: MoveTarget[],
  defs: DefMap,
  boardEffects: BoardEffectMap = NO_BOARD_EFFECTS,
): MoveTarget[] {
  const mover = pieces.find((p) => p.file === from.file && p.rank === from.rank);
  if (!mover) return targets;
  const enemy = opposite(mover.color);

  return targets.filter((t) => {
    if (t.castle) {
      const step = Math.sign(t.file - from.file) || 1;
      for (let f = from.file; ; f += step) {
        if (isSquareAttacked(pieces, { file: f, rank: from.rank }, enemy, defs, boardEffects)) return false;
        if (f === t.file) break;
      }
      return true;
    }
    const { pieces: next } = applyMove(pieces, from, t, undefined, {}, boardEffects);
    return !isInCheck(next, mover.color, defs, boardEffects);
  });
}

/**
 * The square of whichever king is in check, or null — the OPPONENT's checked first.
 *
 * The order matters for puzzles: half the Academy's motifs end in a check or a mate, so the
 * interesting king is almost always the opponent's, and flagging the solver's first would highlight
 * the wrong one in the positions that matter most.
 *
 * Shared by the puzzle surfaces (session, review) rather than re-derived per page: it is two calls
 * and a ternary, which is exactly the size of thing that gets copied with the sides swapped.
 */
export function checkedKingSquare(
  pieces: PlacedPiece[],
  solverColor: PieceColor,
  defs: DefMap,
  boardEffects: BoardEffectMap = NO_BOARD_EFFECTS,
): { file: number; rank: number } | null {
  const opponent: PieceColor = solverColor === "white" ? "black" : "white";
  if (isInCheck(pieces, opponent, defs, boardEffects)) {
    return findKingSquare(pieces, opponent);
  }
  if (isInCheck(pieces, solverColor, defs, boardEffects)) {
    return findKingSquare(pieces, solverColor);
  }
  return null;
}
