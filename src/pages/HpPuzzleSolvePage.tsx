import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import { Box, Chip, CircularProgress, Stack, Typography } from "@mui/material";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import { Board, SLIDE_MS } from "../board/Board";
import { elixirValidTargets } from "../board/elixir";
import { reconcilePieceIds, type PlacedPiece } from "../board/fen";
import type { MoveTarget } from "../board/moves";
import { PROMO_CHAR, PROMO_OPTIONS, squareToUci, uciFrom, type Square } from "../board/uci";
import { GamePanel } from "../components/GamePanel";
import { GameButton } from "../components/GameButton";
import { XpGain } from "../components/XpGain";
import { HpLessonBar } from "../components/HpLessonBar";
import { PromotionPicker } from "../components/PromotionPicker";
import { ElixirStore } from "../components/ElixirStore";
import { PieceGroup, TrayDivider, materialValue } from "../components/PieceGroup";
import { type ElixirItemDef } from "../data/elixirItems";
import { useAuth } from "../auth/AuthContext";
import {
  useHpPuzzle,
  useHpPuzzleLegalMoves,
  useResetHpPuzzle,
  useSubmitHpPuzzleMove,
} from "../hooks/useHpPuzzles";
import { hpTutorialKeys, useHpTutorialLesson } from "../hooks/useHpTutorial";
import { gemsKey } from "../hooks/useGems";
import { xpKey } from "../hooks/useXp";
import type { HpPuzzleCast, HpPuzzleStatus } from "../api/hpPuzzles";
import type { XpAward } from "../api/xp";
import type { GemAward } from "../api/gems";
import type { BoardEffectStateDto, ExhaustedPieceDto } from "../api/games";
import type { PieceStateDto, WireMove } from "../api/games";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import { hpThemeLabel } from "../data/hpPuzzleThemes";
import {
  ACCENT_COOL,
  ACCENT_PRIMARY,
  COLOR_ERROR,
  COLOR_SUCCESS,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

/**
 * A plain, non-HP-aware relocation of one piece — just enough to show the
 * move landing immediately, the same way the Daily Puzzle optimistically
 * applies a move before the server confirms it. Not authoritative: on
 * "correct"/"solved" this is immediately superseded by the server's real
 * resulting board (HP decremented, exhaustion applied, etc.); on "wrong" it's
 * reverted a beat later so the piece visibly slides there and back.
 */
function optimisticallyMove(
  pieces: PieceStateDto[],
  from: Square,
  to: Square,
  promotion?: { code: PieceType; startingHp?: number },
): PieceStateDto[] {
  const fromSquare = squareToUci(from);
  const toSquare = squareToUci(to);
  const moving = pieces.find((p) => p.square === fromSquare);
  if (!moving) return pieces;
  const rest = pieces.filter((p) => p.square !== fromSquare && p.square !== toSquare);
  if (!promotion) {
    return rest.concat({ ...moving, square: toSquare });
  }
  // A promotion is a NEW piece, and its hit points come from the piece it
  // promoted into rather than from the pawn (Engine.apply builds it at the
  // promoted spec's startingHp, then charges the capture to it) -- so the
  // placeholder has to say so. Showing the pawn's own HP here, or the new
  // piece's full HP after a capturing promotion, would be a visibly wrong
  // number on exactly the puzzle that turns on it (hp-00053).
  const captured = pieces.some((p) => p.square === toSquare);
  const hp =
    promotion.startingHp == null
      ? moving.currentHp
      : Math.max(0, promotion.startingHp - (captured ? 1 : 0));
  return rest.concat({ ...moving, square: toSquare, code: promotion.code, currentHp: hp });
}

function toPlacedPieces(pieces: PieceStateDto[], maxByType: Partial<Record<PieceType, number>>): PlacedPiece[] {
  return pieces.map((p) => {
    const sq = uciFrom(p.square);
    return {
      file: sq.file,
      rank: sq.rank,
      color: p.color,
      type: p.code as PieceType,
      currentHp: p.currentHp,
      maxHp: p.currentHp != null ? maxByType[p.code as PieceType] : undefined,
      enchantments: p.enchantments?.length ? p.enchantments : undefined,
    };
  });
}

const opponentOf = (color: PieceColor): PieceColor => (color === "white" ? "black" : "white");

/** How many of `color`'s pieces, by code, are present in `list`. */
function countByCode(list: { code: string; color: PieceColor }[], color: PieceColor): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of list) {
    if (p.color !== color) continue;
    out[p.code] = (out[p.code] ?? 0) + 1;
  }
  return out;
}

/** A code repeated once per missing count, e.g. {pawn: 2} -> ["pawn", "pawn"]. */
function expandCodes(counts: Record<string, number>): string[] {
  const out: string[] = [];
  for (const [code, n] of Object.entries(counts)) {
    for (let i = 0; i < n; i++) out.push(code);
  }
  return out;
}

/**
 * The puzzle API has no server-side "captured" list the way a live game does
 * (GameStateResponse's own capturedByWhite) -- a puzzle is scored purely by
 * comparing UCI strings, so nothing on the server tracks removal history.
 * This derives it client-side by diffing the puzzle's STARTING roster
 * against the current board: a piece of `color` present at the start but
 * missing now, and not (still) owed a Revive, is gone for good -- genuinely
 * captured by the opponent. `revivable` is subtracted out here rather than
 * read as the exhausted tray itself, because a piece authored as ALREADY
 * exhausted (board_state.revivable, e.g. hp-00033's rook) never had a
 * `pieces` entry to begin with -- it can't be "missing" from a roster it was
 * never part of, so diffing alone would never find it. Counted by code only
 * -- a puzzle never needs to know WHICH rook went missing, only how many.
 */
function capturedPiecesByCode(
  startingPieces: PieceStateDto[],
  currentPieces: PieceStateDto[],
  revivable: ExhaustedPieceDto[],
  color: PieceColor,
): Record<string, number> {
  const startCounts = countByCode(startingPieces, color);
  const currentCounts = countByCode(currentPieces, color);
  const revivableCounts = countByCode(revivable, color);
  const captured: Record<string, number> = {};
  for (const [code, startCount] of Object.entries(startCounts)) {
    const missing = startCount - (currentCounts[code] ?? 0);
    const stillOwedRevive = Math.min(missing, revivableCounts[code] ?? 0);
    const cap = missing - stillOwedRevive;
    if (cap > 0) captured[code] = cap;
  }
  return captured;
}

/** Height of one tray row. Reserved whether or not the row has anything in it. */
const TRAY_ROW_HEIGHT = 64;

/**
 * One side's material status beside the board, mirroring the live game's
 * PlayerRow trays (minus avatar/rating/clock, which a puzzle has no use for):
 * pieces this side has captured from the opponent, and this side's own pieces
 * lost to self-exhaustion.
 *
 * <p>This ALWAYS occupies {@link TRAY_ROW_HEIGHT}, empty or not. A puzzle's
 * first capture can happen on any ply, so a row that sized itself to its
 * contents would resize the board mid-solve -- which is exactly what it used
 * to do, and the board is height-constrained here, so that resize was large
 * and very visible. Paying the space up front costs the same pixels and
 * nobody notices them at load. The FRAME, though, is drawn only when there's
 * something to frame: a puzzle that never captures anything shouldn't stare
 * back with two empty boxes.
 *
 * <p>The exhausted tray earns its keep on its own: nothing on the board can
 * tell you a piece self-destructed under Option A rather than being captured,
 * and in hp-00039 that distinction is the entire lesson.
 */
function PuzzleSideStatus({
  color,
  capturedCodes,
  exhaustedCodes,
  advantage,
}: {
  color: PieceColor;
  /** Opponent pieces this side has genuinely captured, rendered in the opponent's own color. */
  capturedCodes: string[];
  /** This side's own pieces lost to exhaustion, rendered in this side's own color. */
  exhaustedCodes: string[];
  advantage: number;
}) {
  const hasContent = capturedCodes.length > 0 || exhaustedCodes.length > 0;
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: "center",
        gap: 1.5,
        px: 1.5,
        py: 1,
        height: TRAY_ROW_HEIGHT,
        borderRadius: "12px",
        backgroundColor: hasContent ? SURFACE_BLACK : "transparent",
        border: `1px solid ${hasContent ? SURFACE_BORDER : "transparent"}`,
      }}
    >
      <PieceGroup codes={capturedCodes} color={opponentOf(color)} advantage={advantage} label="Captured" />
      {capturedCodes.length > 0 && exhaustedCodes.length > 0 && <TrayDivider />}
      <PieceGroup codes={exhaustedCodes} color={color} label="Exhausted" />
    </Stack>
  );
}

export default function HpPuzzleSolvePage() {
  // `theme` is present only on the tutorial route
  // (/learn/hp-tutorial/:theme/:puzzleId). The standalone /puzzles/hp/:puzzleId
  // route renders the same page with no theme, which is what keeps the flat
  // authoring list working unchanged.
  const { puzzleId, theme } = useParams();
  return <HpPuzzleSolve key={puzzleId ?? "none"} puzzleId={puzzleId ?? ""} tutorialTheme={theme ?? null} />;
}

function HpPuzzleSolve({ puzzleId, tutorialTheme }: { puzzleId: string; tutorialTheme: string | null }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Only fetched on the tutorial route; `useHpTutorialLesson` no-ops on "".
  const { data: lesson } = useHpTutorialLesson(tutorialTheme ?? "");
  const { isAuthenticated } = useAuth();
  const { data: puzzle, isLoading, isError } = useHpPuzzle(puzzleId);
  const submitMove = useSubmitHpPuzzleMove(puzzleId);
  const resetPuzzle = useResetHpPuzzle(puzzleId);

  // Local, server-confirmed board + progress — seeded once from the initial
  // fetch, then advanced directly from each move response (same split as the
  // Daily Puzzle: the query provides the starting point, local state tracks
  // the session from there, no refetching).
  const [initialized, setInitialized] = useState(false);
  const [pieces, setPieces] = useState<PieceStateDto[]>([]);
  const [status, setStatus] = useState<HpPuzzleStatus>("NOT_STARTED");
  const [wrongMoves, setWrongMoves] = useState(0);
  // Rewards from THIS solve, shown once. The server sends them on the solving
  // move only — reloading a solved puzzle pays and shows nothing.
  const [xpAward, setXpAward] = useState<XpAward | null>(null);
  const [gemAward, setGemAward] = useState<GemAward | null>(null);
  const [legalMoves, setLegalMoves] = useState<WireMove[]>([]);
  // Board Effects (square-targeted elixir items) are part of the board state,
  // not of any piece -- a Healing Rune sits on an EMPTY square, so it has to
  // be tracked and drawn separately from `pieces`.
  const [boardEffects, setBoardEffects] = useState<BoardEffectStateDto[]>([]);
  // How many of the solver's turns have been confirmed, used ONLY to scope the
  // post-cast legal-move cache below to the position a cast would land in --
  // the same (item, target) pair means different legal moves on a later ply.
  const [turnsPlayed, setTurnsPlayed] = useState(0);
  // The solver's exhausted pieces still owed a Revive -- drives both whether
  // Revive is offerable at all and which home squares it may target.
  const [revivable, setRevivable] = useState<ExhaustedPieceDto[]>([]);
  const maxByType = useRef<Partial<Record<PieceType, number>>>({});
  // The puzzle's starting roster -- a fixed reference point for the captured/
  // exhausted trays below, which diff the CURRENT board against this rather
  // than tracking removal history themselves (the puzzle API has none; see
  // missingPiecesByCode). Reset to the same starting roster on "Reset Puzzle"
  // too, since that always replays from the same starting position.
  const startingPieces = useRef<PieceStateDto[]>([]);
  useEffect(() => {
    if (!puzzle || initialized) return;
    setPieces(puzzle.pieces);
    setStatus(puzzle.status);
    setWrongMoves(puzzle.wrongMoves);
    setLegalMoves(puzzle.legalMoves);
    setBoardEffects(puzzle.boardEffects ?? []);
    setRevivable(puzzle.revivable ?? []);
    maxByType.current = puzzle.maxHp as Partial<Record<PieceType, number>>;
    startingPieces.current = puzzle.pieces;
    setInitialized(true);
  }, [puzzle, initialized]);

  const [selected, setSelected] = useState<Square | null>(null);
  // A promotion the solver has started but not yet chosen a piece for. The
  // choice is part of the move here, never defaulted to a queen: the whole
  // point of a theme like fork_on_a_budget is that the piece you promote into
  // is the decision (its starting HP is the fork's budget).
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square; options: PieceType[] } | null>(
    null,
  );
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; tone: "good" | "bad" | "info" } | null>(null);
  // The elixir item currently armed and awaiting target picks on the board,
  // and however many of its targets have been picked so far — same shape as
  // GamePage's own armed-item state.
  const [armedItem, setArmedItem] = useState<ElixirItemDef | null>(null);
  const [armedTargets, setArmedTargets] = useState<Square[]>([]);
  // True from the moment a move is submitted until its outcome has fully
  // settled on screen — covers both the request round trip and, on a wrong
  // move, the extra beat before the snap-back plays, so a second click can't
  // land mid-animation.
  const [busy, setBusy] = useState(false);

  // Hit-points removal effect: held on the board briefly after a move
  // exhausts the solver's own piece (Option A), then it's gone for good.
  const [dyingPiece, setDyingPiece] = useState<PlacedPiece | null>(null);
  const dyingTimeout = useRef<number | null>(null);
  const revertTimeout = useRef<number | null>(null);
  // Staging timers for the opponent's auto-played reply — see the choreography
  // in handleSquareClick's onSuccess.
  const replyTimeouts = useRef<number[]>([]);
  const clearReplyTimeouts = () => {
    replyTimeouts.current.forEach((t) => window.clearTimeout(t));
    replyTimeouts.current = [];
  };
  /**
   * Hold a removed piece on its square for a beat so the player sees it die
   * rather than simply never appear — used both for the solver's own Option A
   * exhaustion and for an opponent piece that spends its last hit point
   * arriving (capturing into Vengeance, say).
   */
  const showDyingPiece = (at: Square, code: string, color: PieceColor) => {
    if (dyingTimeout.current != null) window.clearTimeout(dyingTimeout.current);
    setDyingPiece({
      id: "hpz-dying",
      file: at.file,
      rank: at.rank,
      color,
      type: code as PieceType,
      currentHp: 0,
      maxHp: maxByType.current[code as PieceType],
      dying: true,
    });
    dyingTimeout.current = window.setTimeout(() => setDyingPiece(null), 900);
  };
  useEffect(() => () => {
    if (dyingTimeout.current != null) window.clearTimeout(dyingTimeout.current);
    if (revertTimeout.current != null) window.clearTimeout(revertTimeout.current);
    replyTimeouts.current.forEach((t) => window.clearTimeout(t));
  }, []);

  const prevPieces = useRef<PlacedPiece[]>([]);
  const idCounter = useRef(0);
  const board = useMemo(() => {
    const raw = toPlacedPieces(pieces, maxByType.current);
    const reconciled = reconcilePieceIds(prevPieces.current, raw, () => `hpz${idCounter.current++}`);
    return dyingPiece ? [...reconciled, dyingPiece] : reconciled;
  }, [pieces, dyingPiece]);
  useEffect(() => {
    prevPieces.current = board.filter((p) => !p.dying);
  }, [board]);

  // Finalized once armedTargets fills to armed.targetCount (0 targets means
  // it's ready the instant it's armed) — attached to whatever move gets
  // submitted next, then cleared.
  const readyCast: HpPuzzleCast | null =
    armedItem && armedTargets.length >= armedItem.targetCount
      ? {
          itemCode: armedItem.code,
          target1: armedTargets[0] ? squareToUci(armedTargets[0]) : undefined,
          target2: armedTargets[1] ? squareToUci(armedTargets[1]) : undefined,
        }
      : null;

  // A cast and the move it rides with are ONE turn, and the cast resolves
  // FIRST — so the moment an item is fully targeted the uncast legal-move list
  // is the wrong list. It can be missing moves the cast creates (hp-00064
  // "Break the Pin": walling the pinning ray is what makes Rf2-f8 legal at
  // all, so the pre-cast list has no rook moves in it whatsoever and the board
  // simply refused the drag) and offering moves the cast destroys (a Barricade
  // is impassable terrain). The HP rules engine is server-authoritative here,
  // so the post-cast list is asked for rather than computed.
  const castLegalMoves = useHpPuzzleLegalMoves(puzzleId, turnsPlayed, readyCast);
  // While that request is in flight there is nothing legal to offer yet, which
  // is the honest state. If it FAILS, fall back to the uncast list rather than
  // locking the solver out of moving at all — the server validates the move
  // either way, so the worst case is a rejected drag, not a bad move.
  const activeLegalMoves = readyCast
    ? (castLegalMoves.data ?? (castLegalMoves.isError ? legalMoves : []))
    : legalMoves;

  // Destinations for the selected piece, from the server's own legal moves —
  // not computed client-side, since the HP rules engine isn't duplicated here.
  const moveTargets = useMemo<MoveTarget[]>(() => {
    if (!selected) return [];
    const seen = new Set<string>();
    const out: MoveTarget[] = [];
    for (const m of activeLegalMoves) {
      if (m.fromFile !== selected.file || m.fromRank !== selected.rank) continue;
      const key = `${m.toFile},${m.toRank}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ file: m.toFile, rank: m.toRank, kind: m.kind === "CAPTURE" ? "capture" : "move" });
    }
    return out;
  }, [activeLegalMoves, selected]);

  const boardEffectsForBoard = useMemo(
    () => boardEffects.map((e) => ({ ...uciFrom(e.square), code: e.code, turnsRemaining: e.turnsRemaining })),
    [boardEffects],
  );

  // Captured/exhausted trays, one per color -- see capturedPiecesByCode's own
  // doc comment for why captured diffs the board instead of reading a server
  // list. Exhausted is simpler: `revivable` already IS the server's live list
  // of pieces still owed a comeback, so it's read directly rather than
  // diffed -- a pre-authored exhausted piece (board_state.revivable) never
  // had a `pieces` entry to diff against in the first place.
  const capturedByColor = useMemo(
    () => ({
      white: capturedPiecesByCode(startingPieces.current, pieces, revivable, "white"),
      black: capturedPiecesByCode(startingPieces.current, pieces, revivable, "black"),
    }),
    [pieces, revivable],
  );
  const capturedCodesFor = (color: PieceColor) => expandCodes(capturedByColor[opponentOf(color)]);
  const exhaustedCodesFor = (color: PieceColor) =>
    revivable.filter((e) => e.color === color).map((e) => e.code);
  const advantageFor = (color: PieceColor) =>
    materialValue(capturedCodesFor(color)) - materialValue(capturedCodesFor(opponentOf(color)));

  const solverColor: PieceColor | undefined = puzzle?.sideToMove;
  const opponentColor = opponentOf(solverColor ?? "white");
  const solved = status === "SOLVED";

  /**
   * Where "Next" goes inside a lesson.
   *
   * Taken from the lesson's own puzzle list rather than its `resume`: `resume`
   * is only as fresh as the last fetch, and the puzzle just solved is usually
   * still SOLVED=false in it. Skipping the current id explicitly is what makes
   * the button point forward on the very first click after a solve.
   */
  const nextInLesson = useMemo(
    () =>
      lesson?.puzzles.find((p) => p.puzzleId !== puzzleId && p.status !== "SOLVED") ?? null,
    [lesson, puzzleId],
  );
  const interactive =
    initialized && isAuthenticated && !solved && !busy && !resetPuzzle.isPending && !pendingPromotion;

  const elixirBalance = (solverColor && puzzle?.elixir[solverColor]) ?? 0;

  // Squares the armed item's NEXT pick may legally land on — same board-rule
  // function GamePage uses.
  const armedValidTargets = useMemo(() => {
    if (!armedItem || !solverColor || armedTargets.length >= armedItem.targetCount) return [];
    return elixirValidTargets(armedItem, board, solverColor, revivable, armedTargets, 8, 8);
  }, [armedItem, armedTargets, board, solverColor, revivable]);

  // Revive's targets are all EMPTY squares (an exhausted piece's own home) —
  // without a preview, a valid square just looks like nothing's there. One
  // faded ghost per exhausted piece whose home is currently a valid or
  // picked target, same as GamePage's own reviveGhosts.
  const reviveGhosts =
    armedItem?.code === "REVIVE" && solverColor
      ? revivable
          .filter((e) => e.color === solverColor)
          .map((e) => ({ ...uciFrom(e.homeSquare), color: solverColor, type: e.code as PieceType }))
          .filter(
            (g) =>
              armedValidTargets.some((s) => s.file === g.file && s.rank === g.rank) ||
              armedTargets.some((s) => s.file === g.file && s.rank === g.rank),
          )
      : [];

  const myKing = solverColor ? board.find((p) => p.color === solverColor && p.type === "king") : undefined;
  const kingIsFullHp = myKing?.currentHp != null && myKing.maxHp != null && myKing.currentHp >= myKing.maxHp;
  // Revive needs an exhausted piece of the solver's own whose home square is
  // actually FREE -- the same "empty square" test elixirValidTargets' own
  // REVIVE case applies, and the same one GamePage's canRevive uses. Checking
  // only "is anything exhausted" (as this did) let Revive look available while
  // its home square was blocked, so arming it highlighted nothing and the
  // player got no signal why. hp-00034 is built entirely on that distinction.
  const canRevive = revivable.some(
    (e) =>
      e.color === solverColor &&
      !board.some((p) => {
        const home = uciFrom(e.homeSquare);
        return p.file === home.file && p.rank === home.rank;
      }),
  );
  // Royal Remedy has nothing to restore once the king's already full.
  const isElixirItemUnavailable = (item: ElixirItemDef) => {
    if (item.code === "ROYAL_REMEDY") return !!kingIsFullHp;
    if (item.code === "REVIVE") return !canRevive;
    return false;
  };

  const clearArmed = () => {
    setArmedItem(null);
    setArmedTargets([]);
  };

  const handleArmItem = (item: ElixirItemDef) => {
    if (!interactive) return;
    // Clicking the already-armed item again cancels it, rather than re-arming
    // from scratch with any targets already picked kept around confusingly.
    if (armedItem?.code === item.code) {
      clearArmed();
      return;
    }
    setArmedItem(item);
    setArmedTargets([]);
    setSelected(null); // arming supersedes any in-progress move selection
  };

  // For testing/practice: wipe this player's progress and start the puzzle
  // over. Not a normal puzzle action — a real puzzle has no "try again" once
  // solved, same as the daily puzzle.
  const handleReset = () => {
    if (dyingTimeout.current != null) window.clearTimeout(dyingTimeout.current);
    if (revertTimeout.current != null) window.clearTimeout(revertTimeout.current);
    // A reset mid-reply must not let a staged frame land on the fresh board.
    clearReplyTimeouts();
    setSelected(null);
    setPendingPromotion(null);
    setLastMove(null);
    setFeedback(null);
    setDyingPiece(null);
    setBusy(false);
    clearArmed();
    resetPuzzle.mutate(undefined, {
      onSuccess: (fresh) => {
        setPieces(fresh.pieces);
        setStatus(fresh.status);
        setWrongMoves(fresh.wrongMoves);
        setLegalMoves(fresh.legalMoves);
        setBoardEffects(fresh.boardEffects ?? []);
        setRevivable(fresh.revivable ?? []);
        setTurnsPlayed(0);
        maxByType.current = fresh.maxHp as Partial<Record<PieceType, number>>;
      },
      onError: () => setFeedback({ text: "Couldn't reset — try again.", tone: "bad" }),
    });
  };

  /**
   * Submit one solver move. `promotion` is the piece a promoting pawn was
   * chosen to become — part of the UCI the server matches against the
   * puzzle's own solution line ("e7d8n"), so it can never be assumed: a
   * four-character "e7d8" matches no legal move at all when every move to
   * that square promotes, and comes back "illegal".
   */
  const commitMove = (from: Square, to: Square, promotion?: PieceType) => {
    const promo = promotion
      ? { code: promotion, startingHp: maxByType.current[promotion] }
      : undefined;
    const uci = squareToUci(from) + squareToUci(to) + (promotion ? (PROMO_CHAR[promotion] ?? "") : "");
    const snapshotPieces = pieces;
    const snapshotLastMove = lastMove;
    const cast = readyCast;
    setSelected(null);
    setBusy(true);
    setFeedback(null);
    clearArmed();
    // Show the move landing immediately, same as the Daily Puzzle — not
    // HP-aware (no decrement/exhaustion/heal, beyond a promotion's own
    // starting HP), just a placeholder until the server's authoritative
    // board supersedes it below.
    setPieces(optimisticallyMove(pieces, from, to, promo));
    setLastMove({ from, to });

    submitMove.mutate({ move: uci, cast: cast ?? undefined }, {
      onSuccess: (result) => {
        if (result.result === "illegal") {
          // Shouldn't happen — handleSquareClick only submits moves already
          // confirmed legal — but kept as a defensive fallback.
          setFeedback({ text: "That move isn't possible here.", tone: "bad" });
          setPieces(snapshotPieces);
          setLastMove(snapshotLastMove);
          setBusy(false);
          return;
        }
        if (result.result === "wrong") {
          setWrongMoves(result.wrongMoves);
          setFeedback({ text: "Not quite — try again.", tone: "bad" });
          // Let the optimistic move land on screen for a beat, then snap
          // back — mirrors the Daily Puzzle's own wrong-move animation.
          revertTimeout.current = window.setTimeout(() => {
            setPieces(snapshotPieces);
            setLastMove(snapshotLastMove);
            setBusy(false);
          }, 550);
          return;
        }
        // "correct" or "solved". result.pieces is the board AFTER the
        // opponent's auto-played reply, so dropping it straight in would
        // erase the solver's own move before it has drawn a single frame —
        // they'd see their piece vanish rather than move. Land the pieces
        // in order instead, one slide at a time.
        setWrongMoves(result.wrongMoves);

        const settle = () => {
          if (result.pieces) setPieces(result.pieces);
          if (result.legalMoves) setLegalMoves(result.legalMoves);
          if (result.boardEffects) setBoardEffects(result.boardEffects);
          if (result.revivable) setRevivable(result.revivable);
          setTurnsPlayed((n) => n + 1);
          setBusy(false);
          // The solver's OWN piece exhausting itself on this move (Option A).
          if (result.exhausted) {
            showDyingPiece(to, result.exhausted.code, result.exhausted.color);
          }
        };

        const reply = result.result === "correct" ? result.opponentReply : null;
        if (!reply || reply.length < 4) {
          // Nothing auto-plays, so the optimistic board already shows the
          // same position result.pieces does — swapping it in is invisible.
          settle();
        } else {
          const replyFrom = uciFrom(reply.slice(0, 2));
          const replyTo = uciFrom(reply.slice(2, 4));
          const optimistic = optimisticallyMove(pieces, from, to, promo);
          const mover = optimistic.find((p) => p.square === reply.slice(0, 2));
          // Does the opponent's piece survive its own arrival? If it captured
          // into Vengeance (or spent its last hit point) the server's board
          // has nothing on the destination, so slide it in and let it die
          // there rather than never showing it at all.
          const survives = result.pieces?.some((p) => p.square === reply.slice(2, 4)) ?? true;

          clearReplyTimeouts();
          replyTimeouts.current.push(
            // 1. the solver's move has landed; now play the reply.
            window.setTimeout(() => {
              setPieces(optimisticallyMove(optimistic, replyFrom, replyTo));
              setLastMove({ from: replyFrom, to: replyTo });
            }, SLIDE_MS + 90),
            // 2. the reply has landed; hand over to the real board.
            window.setTimeout(() => {
              if (!survives && mover) {
                showDyingPiece(replyTo, mover.code, mover.color);
              }
              settle();
            }, SLIDE_MS * 2 + 180),
          );
        }

        if (result.result === "solved") {
          setStatus("SOLVED");
          setFeedback({ text: "Solved!", tone: "good" });
          // Lesson counts and the course's Continue target are derived
          // server-side from solve rows, so there is nothing to patch
          // optimistically — drop the cache and let them refetch.
          setXpAward(result.xpAward);
          setGemAward(result.gemAward);
          // Lesson counts and the course's Continue target are derived
          // server-side from solve rows, so there is nothing to patch
          // optimistically — drop the cache and let them refetch. The gem
          // balance in the nav rail moves on this solve too.
          queryClient.invalidateQueries({ queryKey: hpTutorialKeys.all });
          queryClient.invalidateQueries({ queryKey: gemsKey });
          queryClient.invalidateQueries({ queryKey: xpKey });
        } else {
          setFeedback({ text: "Correct! Keep going.", tone: "good" });
        }
      },
      onError: () => {
        setPieces(snapshotPieces);
        setLastMove(snapshotLastMove);
        setBusy(false);
        setFeedback({ text: "Couldn't reach the server — try again.", tone: "bad" });
      },
    });
  };

  const handleSquareClick = (file: number, rank: number) => {
    if (!interactive || !solverColor) return;

    // Target-picking for an armed item takes priority over normal move
    // selection — the next click(s) fill its targets rather than
    // selecting/moving a piece, until it has as many as it needs. Only a
    // square the board is showing as a valid pick is accepted.
    if (armedItem && armedTargets.length < armedItem.targetCount) {
      if (!armedValidTargets.some((s) => s.file === file && s.rank === rank)) return;
      setArmedTargets((prev) => [...prev, { file, rank }]);
      return;
    }

    if (selected) {
      const isLegalTarget = activeLegalMoves.some(
        (m) => m.fromFile === selected.file && m.fromRank === selected.rank && m.toFile === file && m.toRank === rank,
      );
      if (isLegalTarget) {
        const from = selected;
        const to = { file, rank };
        // Which piece to promote into is the solver's choice, so a promoting
        // destination opens the picker and the move is submitted from there.
        const promotions = activeLegalMoves
          .filter(
            (m) =>
              m.fromFile === from.file &&
              m.fromRank === from.rank &&
              m.toFile === to.file &&
              m.toRank === to.rank &&
              m.promotion,
          )
          .map((m) => m.promotion as PieceType);
        if (promotions.length > 0) {
          // The pawn stays selected while the picker is up, so cancelling
          // drops the solver back where they were rather than deselecting.
          setPendingPromotion({
            from,
            to,
            options: PROMO_OPTIONS.filter((t) => promotions.includes(t)),
          });
          return;
        }
        commitMove(from, to);
        return;
      }
      // Falls through: not a legal destination for the selected piece —
      // reselect (or deselect) below, same as clicking any other square.
    }

    if (selected && selected.file === file && selected.rank === rank) {
      setSelected(null);
      return;
    }
    const piece = board.find((p) => p.file === file && p.rank === rank);
    if (!piece || piece.color !== solverColor) {
      setSelected(null);
      return;
    }
    setSelected({ file, rank });
  };

  const feedbackColor =
    feedback?.tone === "good" ? COLOR_SUCCESS : feedback?.tone === "bad" ? COLOR_ERROR : TEXT_SECONDARY;

  const areaRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  // The captured/exhausted trays sit above and below the board itself (see
  // PuzzleSideStatus) -- their natural height has to come out of the vertical
  // budget the same way the side panel's width already comes out of the
  // horizontal one, or the board would overflow the fixed-height page once a
  // tray actually has something to show.
  const topStatusRef = useRef<HTMLDivElement | null>(null);
  const bottomStatusRef = useRef<HTMLDivElement | null>(null);
  const [boardSize, setBoardSize] = useState(0);
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const GAP = 16;
    const GAP_V = 8;
    const measure = () => {
      const w = area.clientWidth;
      const h = area.clientHeight;
      const pw = panelRef.current?.offsetWidth ?? 0;
      const topH = topStatusRef.current?.offsetHeight ?? 0;
      const bottomH = bottomStatusRef.current?.offsetHeight ?? 0;
      // The column Stack always has 3 children (top row, board, bottom row) and
      // a fixed `gap`, so CSS reserves BOTH gaps unconditionally -- even a
      // zero-height row still has a real gap on either side of it. Making this
      // conditional on topH/bottomH being non-zero (as an earlier version did)
      // undercounted those gaps and let the bottom row's last few pixels spill
      // past the page's own overflow:hidden boundary.
      const reservedV = topH + bottomH + GAP_V * 2;
      setBoardSize(Math.max(0, Math.min(h - reservedV, w - (pw ? pw + GAP : 0))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(area);
    if (panelRef.current) ro.observe(panelRef.current);
    if (topStatusRef.current) ro.observe(topStatusRef.current);
    if (bottomStatusRef.current) ro.observe(bottomStatusRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [initialized, isLoading, isError]);

  if (isLoading) {
    return (
      <Stack sx={{ alignItems: "center", py: 8 }}>
        <CircularProgress size={28} sx={{ color: ACCENT_PRIMARY }} />
      </Stack>
    );
  }
  if (isError || !puzzle) {
    return (
      <Typography sx={{ color: TEXT_SECONDARY, textAlign: "center", py: 8 }}>
        Couldn't load this puzzle. Please try again.
      </Typography>
    );
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "calc(100dvh - 64px)",
        // Capped, not centered — flush left under .main's own padding, same
        // as every other page (e.g. HpPuzzlesPage's own maxWidth). `mx: "auto"`
        // here added equal left/right margins on anything wider than 1200px,
        // which read as extra space on the left specifically because no other
        // page in the app centers its content.
        maxWidth: 1200,
        overflow: "hidden",
      }}
    >
      <Box sx={{ flexShrink: 0 }}>
        {tutorialTheme ? (
          <HpLessonBar
            theme={tutorialTheme}
            lesson={lesson ?? null}
            puzzleId={puzzleId}
            onOpenPuzzle={(id) => navigate(`/learn/hp-tutorial/${tutorialTheme}/${id}`)}
          />
        ) : (
          <Typography
            component={RouterLink}
            to="/puzzles/hp"
            sx={{ color: ACCENT_COOL, textDecoration: "none", fontSize: "0.85rem", fontWeight: 600 }}
          >
            ← HP Chess Puzzles
          </Typography>
        )}
        {tutorialTheme ? (
          // Name and hint on ONE wrapped line. They were a heading plus a
          // paragraph, which read as a page title above an abstract — but this
          // is a caption for the board underneath it, and two stacked blocks
          // cost the board ~24px to say so.
          <Typography variant="body2" sx={{ color: TEXT_SECONDARY, mt: 1 }}>
            <Box component="span" sx={{ color: TEXT_PRIMARY, fontWeight: 700 }}>
              {puzzle.name}
            </Box>
            {" — "}
            {puzzle.description}
          </Typography>
        ) : (
          <>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, mt: 0.5, flexWrap: "wrap" }}>
              <Typography variant="h5" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
                {puzzle.name}
              </Typography>
              {puzzle.themes.map((theme) => (
                <Chip
                  key={theme}
                  label={hpThemeLabel(theme)}
                  size="small"
                  sx={{ backgroundColor: "rgba(79,195,247,0.14)", color: ACCENT_COOL, fontWeight: 600 }}
                />
              ))}
              <Typography sx={{ color: TEXT_MUTED, fontWeight: 600 }}>{puzzle.rating}</Typography>
            </Stack>
            <Typography variant="body2" sx={{ color: TEXT_SECONDARY, mt: 0.5 }}>
              {puzzle.description}
            </Typography>
          </>
        )}

        {!isAuthenticated && (
          <Typography sx={{ color: TEXT_SECONDARY }}>Log in to solve this puzzle.</Typography>
        )}
      </Box>

      <Box
        ref={areaRef}
        sx={{
          flex: 1,
          minHeight: 0,
          mt: 1,
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          gap: 2,
          // Stretch (not flex-start) so the panel column's height is bounded
          // by this row's REAL available space, not a guessed vh offset — the
          // board is unaffected since it already sets an explicit pixel height.
          alignItems: "stretch",
          justifyContent: "flex-start",
        }}
      >
        <Stack direction="column" sx={{ gap: 1, width: boardSize, flexShrink: 0 }}>
          <Box ref={topStatusRef}>
            <PuzzleSideStatus
              color={opponentColor}
              capturedCodes={capturedCodesFor(opponentColor)}
              exhaustedCodes={exhaustedCodesFor(opponentColor)}
              advantage={advantageFor(opponentColor)}
            />
          </Box>

          <Box sx={{ position: "relative", width: boardSize, height: boardSize }}>
            <Board
              pieces={board}
              orientation={solverColor ?? "white"}
              showCoordinates
              maxSquareSize={200}
              selectedSquare={selected}
              moveTargets={moveTargets}
              lastMove={lastMove}
              boardEffects={boardEffectsForBoard}
              elixirTargeting={
                armedItem ? { validSquares: armedValidTargets, pickedSquares: armedTargets, ghostPieces: reviveGhosts } : null
              }
              onSquareClick={interactive ? handleSquareClick : undefined}
              canDragFrom={(file, rank) =>
                interactive && !armedItem && board.some((p) => p.file === file && p.rank === rank && p.color === solverColor)
              }
            />
            {pendingPromotion && (
              <PromotionPicker
                color={solverColor ?? "white"}
                options={pendingPromotion.options}
                onSelect={(type) => {
                  const p = pendingPromotion;
                  setPendingPromotion(null);
                  commitMove(p.from, p.to, type);
                }}
                onCancel={() => setPendingPromotion(null)}
              />
            )}
          </Box>

          <Box ref={bottomStatusRef}>
            <PuzzleSideStatus
              color={solverColor ?? "white"}
              capturedCodes={capturedCodesFor(solverColor ?? "white")}
              exhaustedCodes={exhaustedCodesFor(solverColor ?? "white")}
              advantage={advantageFor(solverColor ?? "white")}
            />
          </Box>
        </Stack>

        <Box
          ref={panelRef}
          sx={{
            width: { xs: "100%", md: 320 },
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            gap: 2,
            // Independent scroll on desktop: bounded by the ROW's own stretched
            // height (see alignItems: "stretch" above), not a guessed vh offset
            // — minHeight: 0 is required too, or a flex item won't shrink below
            // its content's natural height and overflow would never kick in.
            minHeight: 0,
            overflowY: { md: "auto" },
            pr: { md: 0.5 },
            "&::-webkit-scrollbar": { width: "8px" },
            "&::-webkit-scrollbar-thumb": { backgroundColor: "rgba(255,235,190,0.15)", borderRadius: "4px" },
            "&::-webkit-scrollbar-track": { backgroundColor: "transparent" },
          }}
        >
          <GamePanel>
            <Box sx={{ p: 1.5 }}>
              {/* To-move and misses on ONE line. They were two stacked lines
                  plus a third for "Puzzle solved!", and this column has to fit
                  the elixir store under it without scrolling. */}
              <Stack direction="row" sx={{ alignItems: "baseline", gap: 1.5, flexWrap: "wrap" }}>
                <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem" }}>
                  {solved ? "Solved" : `${solverColor === "black" ? "Black" : "White"} to move`}
                </Typography>
                <Typography sx={{ color: TEXT_MUTED, fontSize: "0.8rem" }}>{wrongMoves} misses</Typography>
              </Stack>
              {/* Feedback lives here rather than in the page header, where it
                  reserved 28px of permanent empty space above the board for a
                  line that is absent most of the time. */}
              {feedback && (
                <Typography sx={{ fontWeight: 600, color: feedbackColor, fontSize: "0.9rem", mt: 1 }}>
                  {feedback.tone === "good" && solved && (
                    <CheckCircleRoundedIcon fontSize="small" sx={{ verticalAlign: "text-bottom", mr: 0.5 }} />
                  )}
                  {feedback.text}
                </Typography>
              )}
              {xpAward && (
                <Box sx={{ mt: 2 }}>
                  <XpGain
                    award={xpAward}
                    gems={gemAward}
                    onDismiss={() => {
                      setXpAward(null);
                      setGemAward(null);
                    }}
                  />
                </Box>
              )}
              {/* In the tutorial, the next step comes FIRST and Reset drops to
                  a quiet secondary. On the flat list there is no next step, so
                  Reset stays the only control — that page is for authoring. */}
              {solved && tutorialTheme && (
                <Stack sx={{ gap: 1, mt: 2 }}>
                  {nextInLesson ? (
                    <GameButton
                      onClick={() => navigate(`/learn/hp-tutorial/${tutorialTheme}/${nextInLesson.puzzleId}`)}
                      sx={{ width: "100%" }}
                    >
                      {`Next — puzzle ${nextInLesson.index} of ${lesson?.total ?? 5}`}
                    </GameButton>
                  ) : (
                    <Typography sx={{ color: ACCENT_PRIMARY, fontWeight: 700 }}>
                      Lesson complete.
                    </Typography>
                  )}
                </Stack>
              )}
              {solved && (
                <GameButton
                  variant="secondary"
                  onClick={handleReset}
                  disabled={resetPuzzle.isPending}
                  sx={{ mt: tutorialTheme ? 1 : 2, width: "100%" }}
                >
                  Reset Puzzle
                </GameButton>
              )}
            </Box>
          </GamePanel>

          {isAuthenticated && (
            <ElixirStore
              balance={elixirBalance}
              disabled={!interactive}
              armed={armedItem}
              armedTargetsPicked={armedTargets.length}
              isItemUnavailable={isElixirItemUnavailable}
              onArm={handleArmItem}
              onCancelArm={clearArmed}
            />
          )}
        </Box>
      </Box>
    </Box>
  );
}
