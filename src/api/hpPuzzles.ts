// HP-chess puzzle list, board, and move submission — see HpPuzzleController.
import { api } from "./client";
import type { GemAward } from "./gems";
import type { XpAward } from "./xp";
import type { BoardEffectStateDto, ExhaustedPieceDto, PieceStateDto, WireMove } from "./games";

export interface HpPuzzleSummary {
  puzzleId: string;
  name: string;
  rating: number;
  themes: string[];
}

export type HpPuzzleStatus = "NOT_STARTED" | "IN_PROGRESS" | "SOLVED" | "FAILED";

/** One puzzle's current board, plus the caller's progress if authenticated (mirrors HpPuzzleResponse). */
export interface HpPuzzle {
  puzzleId: string;
  name: string;
  description: string;
  pieces: PieceStateDto[];
  sideToMove: "white" | "black";
  rating: number;
  themes: string[];
  status: HpPuzzleStatus;
  wrongMoves: number;
  solveMs: number | null;
  /**
   * Each piece CODE's starting HP in this puzzle's game definition (a roster
   * constant, e.g. {"rook": 4}) — NOT derived from `pieces`' own currentHp,
   * since a puzzle position is deliberately mid-game and a piece's starting
   * currentHp here is often already below its true max (that's the whole
   * point of e.g. "this rook has 1 attack left out of 4"). Keyed by piece
   * code; cast to `PieceType` at the call site same as `pieces[].code` is.
   */
  maxHp: Record<string, number>;
  /** Legal moves for the side to move; empty once solved. For highlighting, not trusted client-side. */
  legalMoves: WireMove[];
  /**
   * Each side's current elixir balance, e.g. {"white": 3, "black": 0} — today
   * simply the puzzle's own authored starting balance (see HpPuzzleResponse's
   * own doc comment: no multi-ply puzzle exists yet to need a resumed,
   * mid-puzzle balance).
   */
  elixir: { white: number; black: number };
  /**
   * Board-Effect elixir items sitting on squares (Healing Rune, Poison, ...).
   * A board effect lives on a SQUARE — often an empty one — so unlike an
   * enchantment it can't ride along on `pieces`, and without this the client
   * has no way to know it's there. hp-00032's rune healed correctly but drew
   * nothing until this was added.
   */
  boardEffects: BoardEffectStateDto[];
  /**
   * The solver's own exhausted pieces still eligible for Revive, each with the
   * home square it would return to. A puzzle can author these up front, so a
   * Revive puzzle can open on a position where a comeback is already available
   * rather than spending plies killing a piece first.
   */
  revivable: ExhaustedPieceDto[];
}

/** Outcome of one submitted move (mirrors HpPuzzleMoveResultResponse). */
export interface HpPuzzleMoveResult {
  result: "illegal" | "wrong" | "correct" | "solved";
  solved: boolean;
  opponentReply: string | null; // UCI; present only on "correct"
  exhausted: ExhaustedPieceDto | null; // a piece the SOLVER's own move removed via HP
  pieces: PieceStateDto[] | null; // the resulting board; null on "illegal"/"wrong"
  wrongMoves: number;
  solveMs: number | null; // present only on "solved"
  legalMoves: WireMove[] | null; // null on "illegal"/"wrong" (board unchanged); empty once solved
  boardEffects: BoardEffectStateDto[] | null; // same nullability as `pieces`
  revivable: ExhaustedPieceDto[] | null; // same nullability as `pieces`
  /**
   * XP this solve paid, or null when it paid none — a re-solve, a puzzle
   * outside the tutorial curriculum, or any result other than "solved".
   * Show-once: the server will not send it again.
   */
  xpAward: XpAward | null;
  /** Gems this solve paid, or null when it paid none. Same show-once contract. */
  gemAward: GemAward | null;
}

export const fetchHpPuzzles = () => api.get<HpPuzzleSummary[]>("/api/hp-puzzles");

export const fetchHpPuzzle = (puzzleId: string) => api.get<HpPuzzle>(`/api/hp-puzzles/${puzzleId}`);

/** An elixir cast riding along with a move — buying is a separate action from moving, but never a separate turn. */
export interface HpPuzzleCast {
  itemCode: string;
  target1?: string; // algebraic square, e.g. "b1" -- absent for Royal Remedy, which has no target to pick
  target2?: string; // only Transfusion uses a second target
}

export const submitHpPuzzleMove = (puzzleId: string, move: string, cast?: HpPuzzleCast) =>
  api.post<HpPuzzleMoveResult>(`/api/hp-puzzles/${puzzleId}/move`, {
    move,
    itemCode: cast?.itemCode,
    target1: cast?.target1,
    target2: cast?.target2,
  });

/**
 * The solver's legal moves with a staged cast resolved into the position. A
 * cast and the move it rides with are ONE turn and the cast lands first, so
 * arming an item changes what is legal: it can add moves (walling a pinning
 * ray frees a pinned piece) and remove them (a Barricade is impassable). The
 * puzzle page's own `legalMoves` is the uncast list, so it has to ask for this
 * one the moment an armed item has all of its targets.
 */
export const fetchHpPuzzleLegalMoves = (puzzleId: string, cast?: HpPuzzleCast) => {
  const params = new URLSearchParams();
  if (cast?.itemCode) params.set("itemCode", cast.itemCode);
  if (cast?.target1) params.set("target1", cast.target1);
  if (cast?.target2) params.set("target2", cast.target2);
  const query = params.toString();
  return api.get<WireMove[]>(`/api/hp-puzzles/${puzzleId}/legal-moves${query ? `?${query}` : ""}`);
};

/** Wipe the caller's progress on this puzzle and return it fresh. For testing/practice. */
export const resetHpPuzzle = (puzzleId: string) => api.post<HpPuzzle>(`/api/hp-puzzles/${puzzleId}/reset`);
