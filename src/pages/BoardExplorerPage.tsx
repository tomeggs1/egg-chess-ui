import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, CircularProgress, Stack, Typography } from "@mui/material";
import { Board, type BoardArrow } from "../board/Board";
import { edgeColor } from "../board/edgeColor";
import { parsePlacement, toPlacement, type PlacedPiece } from "../board/fen";
import { seedStartingHp } from "../board/hp";
import {
  accrueElixir,
  applyItem,
  costOf,
  tickBoardEffects,
  tickEnchantments,
  validTargetsFor,
  type BoardEffectMap,
  type ExhaustedPieceLocal,
} from "../board/elixirEngine";
import { evaluateComponents } from "../board/evaluate";
import { ElixirStore } from "../components/ElixirStore";
import type { ElixirItemDef } from "../data/elixirItems";
import {
  generateMoves,
  generateCastling,
  generateEnPassant,
  legalMoves,
  applyMove,
  isInCheck,
  findKingSquare,
  type MoveTarget,
} from "../board/moves";
import type { CapturedPiece, MoveRecord } from "../board/history";
import { computeSanFigurine, fenAtPly } from "../board/san";
import { fetchExplorer, type ExplorerDb, type ExplorerResult } from "../data/explorer";
import { BoardControls } from "../components/BoardControls";
import { CapturedTray } from "../components/CapturedTray";
import { GameStatus } from "../components/GameStatus";
import { MoveHistory, type Notation } from "../components/MoveHistory";
import { MoveSuggestions } from "../components/MoveSuggestions";
import { PromotionPicker } from "../components/PromotionPicker";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import type { GameDefinition, PieceDefinition } from "../data/types";
import { useGameCatalog } from "../data/GameCatalogContext";
import { findOpening } from "../data/openings";
import { useSound } from "../audio/SoundContext";
import { TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";
import ExplorerEmblem from "../assets/images/board-explorer-large.webp";

// Stable empty board-effects map for the pre-first-move (-1) position — a
// module-level constant, not `new Map()` inline, so it's the same reference
// every render and doesn't spuriously invalidate memoized values that key off it.
const EMPTY_BOARD_EFFECTS: BoardEffectMap = new Map();
const EMPTY_EXHAUSTED: ExhaustedPieceLocal[] = [];

/**
 * Board Explorer — render and experiment with the board outside of real games.
 * Owns the interactive state: the starting layout, the move history, and which
 * ply is being viewed. The current board and side-to-move are derived from those.
 */
function BoardExplorer({ definitions }: { definitions: GameDefinition[] }) {
  // The standard game anchors defaults; falls back to the first definition.
  const standardDef = definitions.find((d) => d.id === "standard") ?? definitions[0];
  const [orientation, setOrientation] = useState<PieceColor>("white");
  const [showCoordinates, setShowCoordinates] = useState(true);
  const [gameId, setGameId] = useState(standardDef.id);
  const [selected, setSelected] = useState<{ file: number; rank: number } | null>(null);
  const [startBoard, setStartBoard] = useState<PlacedPiece[]>(() =>
    seedStartingHp(parsePlacement(standardDef.starting_positions), standardDef.hpByType),
  );
  const [history, setHistory] = useState<MoveRecord[]>([]);
  const [currentPly, setCurrentPly] = useState(-1); // -1 = starting position
  const [notation, setNotation] = useState<Notation>("uci");
  // A pawn move awaiting the player's promotion choice.
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: { file: number; rank: number };
    to: { file: number; rank: number };
    color: PieceColor;
    captured?: PlacedPiece;
  } | null>(null);
  // Opening-explorer move suggestions.
  const [explorerDb, setExplorerDb] = useState<ExplorerDb>("masters");
  const [explorer, setExplorer] = useState<{ data: ExplorerResult | null; loading: boolean; error: boolean }>({
    data: null,
    loading: false,
    error: false,
  });
  // A suggested move being hovered (previewed on the board).
  const [hintMove, setHintMove] = useState<{
    from: { file: number; rank: number };
    to: { file: number; rank: number };
  } | null>(null);
  // Whether to draw the top suggested moves as arrows on the board.
  const [showArrows, setShowArrows] = useState(false);
  // Elixir: the item currently armed (awaiting target picks), and the
  // targets picked so far. Cleared whenever a move/cast is committed, reset,
  // or a different item is armed — mirrors GamePage's own armedItem/armedTargets.
  const [armedItem, setArmedItem] = useState<ElixirItemDef | null>(null);
  const [armedTargets, setArmedTargets] = useState<{ file: number; rank: number }[]>([]);
  // Hit points phase 1: the piece the LATEST move exhausted, held on the board
  // for its removal effect's duration before actually disappearing. Unlike the
  // live game this doesn't need ply-snapshot diffing — commitMove already gets
  // `exhausted` straight from applyMove. Cleared (and its timeout cancelled) by
  // any history navigation, so stepping back onto that ply doesn't replay it.
  const [dyingPiece, setDyingPiece] = useState<PlacedPiece | null>(null);
  const dyingTimeout = useRef<number | null>(null);
  const clearDying = () => {
    if (dyingTimeout.current != null) {
      window.clearTimeout(dyingTimeout.current);
      dyingTimeout.current = null;
    }
    setDyingPiece(null);
  };

  const { play } = useSound();
  // Set when a move is committed so the outcome-driven effect below plays a
  // sound only for real moves — not for history navigation or reset.
  const justMoved = useRef(false);

  const game = definitions.find((g) => g.id === gameId) ?? standardDef;
  const isStandard = game.id === "standard";

  // Figurine SAN per ply (standard game + SAN mode only); null → UCI fallback.
  const sanText = useMemo(
    () => (isStandard && notation === "san" ? computeSanFigurine(history) : null),
    [isStandard, notation, history],
  );

  // Captured pieces up to the viewed ply, split by capturing side.
  const captures = useMemo(() => {
    const byWhite: CapturedPiece[] = []; // black pieces White captured
    const byBlack: CapturedPiece[] = []; // white pieces Black captured
    for (const m of history.slice(0, currentPly + 1)) {
      if (m.captured) (m.captured.color === "black" ? byWhite : byBlack).push(m.captured);
    }
    return { byWhite, byBlack };
  }, [history, currentPly]);

  // Board + side-to-move are derived from the viewed ply.
  const board = currentPly < 0 ? startBoard : history[currentPly].board;
  const turn: PieceColor = currentPly < 0 ? "white" : history[currentPly].turn;
  // Highlight the from/to of the move that produced the viewed position.
  const lastMove =
    currentPly < 0 ? null : { from: history[currentPly].from, to: history[currentPly].to };
  // Elixir balances at the viewed ply (0/0 before any move — see commitMove).
  const elixir = currentPly < 0 ? { white: 0, black: 0 } : history[currentPly].elixir;
  // Board Effects (Poison/Barricade/Quicksand/Sanctuary/Healing Rune) active
  // at the viewed ply — same per-ply snapshot shape as `elixir`.
  const boardEffects: BoardEffectMap = currentPly < 0 ? EMPTY_BOARD_EFFECTS : history[currentPly].boardEffects;
  // Board.tsx's own array shape, converted from the Map once per render.
  const boardEffectsForBoard = useMemo(() => {
    const out: { file: number; rank: number; code: string; turnsRemaining: number | null }[] = [];
    for (const [key, effects] of boardEffects) {
      const [file, rank] = key.split(",").map(Number);
      for (const e of effects) out.push({ file, rank, code: e.code, turnsRemaining: e.turnsRemaining });
    }
    return out;
  }, [boardEffects]);
  // Elixir (Revive): pieces still eligible to come back, at the viewed ply —
  // same per-ply snapshot shape as `elixir`/`boardEffects`.
  const exhaustedPieces: ExhaustedPieceLocal[] = currentPly < 0 ? EMPTY_EXHAUSTED : history[currentPly].exhausted;

  // Detected opening — standard game only (undefined hides the row for variants).
  const opening = useMemo(
    () => (game.id === "standard" ? findOpening(toPlacement(board)) : undefined),
    [board, game],
  );

  // Immutable starting layout — used to gate `initial_only` moves (pawn double step).
  const startPieces = useMemo(() => parsePlacement(game.starting_positions), [game]);
  // type → definition ("Pawn" → "pawn", …).
  const defs = useMemo(() => {
    const map = new Map<PieceType, PieceDefinition>();
    for (const d of game.pieces) map.set(d.name.toLowerCase() as PieceType, d);
    return map;
  }, [game]);

  // The eval function's named terms (see src/board/evaluate.ts) — exposed here
  // to see each one work, and to grow a term at a time (pawn structure, king
  // safety, mobility, ...) without a separate "total" to keep in sync.
  const evaluationComponents = useMemo(
    () => evaluateComponents(board, defs, turn, boardEffects, elixir),
    [board, defs, turn, boardEffects, elixir],
  );

  // Legal targets for a given piece (movement + en passant + castling, then
  // filtered so they don't leave the mover's own king in check).
  const legalTargetsFor = useCallback(
    (piece: PlacedPiece): MoveTarget[] => {
      const startAt = startPieces.find((s) => s.file === piece.file && s.rank === piece.rank);
      const isInitial = !!startAt && startAt.color === piece.color && startAt.type === piece.type;
      const def = defs.get(piece.type);
      const targets = generateMoves(board, piece, defs, isInitial, boardEffects);

      if (def?.enPassant) {
        const lastMove = currentPly >= 0 ? history[currentPly] : undefined;
        targets.push(...generateEnPassant(board, piece, lastMove));
      }
      if (piece.type === "king" && game.castling) {
        const movedFrom = new Set(history.slice(0, currentPly + 1).map((m) => `${m.from.file},${m.from.rank}`));
        const startSet = new Set(startPieces.map((s) => `${s.file},${s.rank}`));
        const unmoved = (f: number, r: number) => startSet.has(`${f},${r}`) && !movedFrom.has(`${f},${r}`);
        targets.push(...generateCastling(board, piece, game.castling, unmoved));
      }
      return legalMoves(board, { file: piece.file, rank: piece.rank }, targets, defs, boardEffects);
    },
    [board, defs, startPieces, game, history, currentPly, boardEffects],
  );

  const moveTargets = useMemo(() => {
    if (!selected) return [];
    const piece = board.find((p) => p.file === selected.file && p.rank === selected.rank);
    return piece ? legalTargetsFor(piece) : [];
  }, [selected, board, legalTargetsFor]);

  // Elixir: squares the armed item's NEXT pick may legally land on — drives
  // both Board's highlighting and handleSquareClick's own validation (see
  // validTargetsFor's doc comment for why the two must agree).
  const armedValidTargets = useMemo(() => {
    if (!armedItem || armedTargets.length >= armedItem.targetCount) return [];
    return validTargetsFor(armedItem, board, turn, exhaustedPieces, armedTargets);
  }, [armedItem, armedTargets, board, turn, exhaustedPieces]);

  const myKing = board.find((p) => p.color === turn && p.type === "king");
  // Royal Remedy has no explicit target (always the caster's own king) —
  // shown as "picked" purely for display; armedTargets itself stays empty
  // since the item's real targetCount is 0.
  const displayPickedSquares =
    armedItem?.code === "ROYAL_REMEDY" && myKing ? [{ file: myKing.file, rank: myKing.rank }] : armedTargets;
  const kingIsFullHp = myKing?.currentHp != null && myKing.maxHp != null && myKing.currentHp >= myKing.maxHp;
  // Revive has nothing to target unless at least one of the mover's own
  // exhausted pieces still has an empty home square to come back to.
  const canRevive = exhaustedPieces.some(
    (e) => e.color === turn && !board.some((p) => p.file === e.homeSquare.file && p.rank === e.homeSquare.rank),
  );
  const isElixirItemUnavailable = (item: ElixirItemDef) => {
    if (item.code === "ROYAL_REMEDY") return !!kingIsFullHp;
    if (item.code === "REVIVE") return !canRevive;
    return false;
  };
  // Revive's targets are all EMPTY squares (an exhausted piece's own home) —
  // without a preview, a valid square just looks like nothing's there. One
  // ghost per exhausted piece whose home is currently a valid or picked
  // target; Board only actually draws it where the square is empty.
  const reviveGhosts =
    armedItem?.code === "REVIVE"
      ? exhaustedPieces
          .filter((e) => e.color === turn)
          .map((e) => ({ file: e.homeSquare.file, rank: e.homeSquare.rank, color: e.color, type: e.code }))
          .filter(
            (g) =>
              armedValidTargets.some((s) => s.file === g.file && s.rank === g.rank) ||
              armedTargets.some((s) => s.file === g.file && s.rank === g.rank),
          )
      : [];
  const elixirTargeting = armedItem
    ? { validSquares: armedValidTargets, pickedSquares: displayPickedSquares, ghostPieces: reviveGhosts }
    : null;

  // Finalized once armedTargets fills to armed.targetCount (0 targets means
  // it's ready the instant it's armed) — applied to whatever move gets
  // committed next, then cleared.
  const readyCast =
    armedItem && armedTargets.length >= armedItem.targetCount
      ? { itemCode: armedItem.code, target1: armedTargets[0], target2: armedTargets[1] }
      : null;

  const clearArmed = () => {
    setArmedItem(null);
    setArmedTargets([]);
  };

  const handleArmItem = (item: ElixirItemDef) => {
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

  // The side to move is in check → highlight its king.
  const checkSquare = useMemo(
    () => (isInCheck(board, turn, defs, boardEffects) ? findKingSquare(board, turn) : null),
    [board, turn, defs, boardEffects],
  );

  // Game outcome for the side to move: no legal move = checkmate (in check) or
  // stalemate; otherwise "check" or null. "kingExhausted" (hit points only) is
  // checked first and is about the move that just landed, not the side to move —
  // unlike the others, it doesn't naturally suppress further legal moves for
  // other pieces, so handleSquareClick guards on it explicitly too. Poison's
  // once-per-round king kill (`boardEffectKingExhausted`) is checked the same
  // way, for whichever color it hit — not necessarily the mover's own king.
  // "hordeEliminated" covers a kingless side (Horde's pawn army) run out of
  // moves — isInCheck() is always false with no king to attack, so without this
  // it would fall through to "stalemate" (a draw) instead of a loss.
  const outcome = useMemo<"check" | "checkmate" | "stalemate" | "kingExhausted" | "hordeEliminated" | null>(() => {
    if (currentPly >= 0 && history[currentPly].kingExhausted) return "kingExhausted";
    if (currentPly >= 0 && history[currentPly].boardEffectKingExhausted) return "kingExhausted";
    const inCheck = isInCheck(board, turn, defs, boardEffects);
    const hasMove = board.some((p) => p.color === turn && legalTargetsFor(p).length > 0);
    if (!hasMove) {
      if (findKingSquare(board, turn) == null) return "hordeEliminated";
      return inCheck ? "checkmate" : "stalemate";
    }
    return inCheck ? "check" : null;
  }, [board, turn, defs, boardEffects, legalTargetsFor, currentPly, history]);

  // Who WON a "kingExhausted" outcome — the other color from whichever
  // king actually ran out of HP, which `color`'s polarity alone can't say
  // for the Poison case (it can kill either side's king, not just the
  // mover's own — see boardEffectKingExhausted on MoveRecord).
  const kingExhaustedLoser: PieceColor | undefined =
    currentPly < 0
      ? undefined
      : history[currentPly].kingExhausted
        ? history[currentPly].color
        : history[currentPly].boardEffectKingExhausted;
  const kingExhaustedWinner: PieceColor | undefined =
    kingExhaustedLoser == null ? undefined : kingExhaustedLoser === "white" ? "black" : "white";

  // Play a subtle sound for each committed move, using the freshly-derived
  // outcome for the new position. Gated by justMoved so stepping through history
  // or resetting stays silent. Priority mirrors the live game: end → check →
  // capture → castle → move.
  useEffect(() => {
    if (!justMoved.current) return;
    justMoved.current = false;
    const last = currentPly >= 0 ? history[currentPly] : undefined;
    if (outcome === "checkmate" || outcome === "stalemate" || outcome === "kingExhausted" || outcome === "hordeEliminated")
      play("gameEnd");
    else if (outcome === "check") play("check");
    else if (last?.captured) play("capture");
    else if (last && last.type === "king" && Math.abs(last.to.file - last.from.file) >= 2) play("castle");
    else play("move");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, currentPly, outcome]);

  // Full FEN of the viewed position (standard game only) — keys the explorer.
  const currentFen = useMemo(
    () => (isStandard ? fenAtPly(history, currentPly) : null),
    [isStandard, history, currentPly],
  );

  // Fetch move stats whenever the position or database changes. Aborts the
  // previous request so out-of-order responses can't clobber the current view.
  useEffect(() => {
    if (!currentFen) {
      setExplorer({ data: null, loading: false, error: false });
      return;
    }
    const controller = new AbortController();
    setExplorer((prev) => ({ ...prev, loading: true, error: false }));
    fetchExplorer(currentFen, explorerDb, controller.signal)
      .then((data) => setExplorer({ data, loading: false, error: false }))
      .catch((err) => {
        if (controller.signal.aborted) return; // superseded — ignore
        setExplorer({ data: null, loading: false, error: true });
        void err;
      });
    return () => controller.abort();
  }, [currentFen, explorerDb]);

  // Parse a UCI move ("e2e4", "e7e8q") into board squares + optional promotion.
  const parseUci = (uci: string) => ({
    from: { file: uci.charCodeAt(0) - 97, rank: Number(uci[1]) - 1 },
    to: { file: uci.charCodeAt(2) - 97, rank: Number(uci[3]) - 1 },
    promo: uci[4] as "q" | "r" | "b" | "n" | undefined,
  });
  const PROMO_TYPE: Record<string, PieceType> = { q: "queen", r: "rook", b: "bishop", n: "knight" };

  // Apply a target move, record it in history and advance. Shared by clicks,
  // promotion, and suggestion playback. Truncates any reviewed future.
  const commitMove = (
    from: { file: number; rank: number },
    target: MoveTarget,
    mover: PlacedPiece,
    promotion?: PieceType,
  ) => {
    // Elixir: a ready cast applies BEFORE the move it rides with (matching
    // GameReplay's own ordering), against the board/board-effects as they
    // stood when the player armed the item.
    const cast = readyCast;
    const prevExhausted = currentPly < 0 ? EMPTY_EXHAUSTED : history[currentPly].exhausted;
    // Looked up BEFORE applyItem so a successful Revive (which the caller —
    // here — removes from its own registry) can be told apart from a cast
    // that found nothing there. Only meaningful for an actual REVIVE cast.
    const reviveInfo =
      cast?.itemCode === "REVIVE" && cast.target1
        ? (prevExhausted.find(
            (e) => e.color === mover.color && e.homeSquare.file === cast.target1!.file && e.homeSquare.rank === cast.target1!.rank,
          ) ?? null)
        : null;
    const {
      pieces: boardAfterCast,
      boardEffects: effectsAfterCast,
      revived,
    } = cast
      ? applyItem(board, boardEffects, cast.itemCode, mover.color, cast.target1 ?? null, cast.target2 ?? null, game.hpByType, reviveInfo)
      : { pieces: board, boardEffects, revived: undefined };
    const exhaustedAfterCast = revived ? prevExhausted.filter((e) => e !== revived) : prevExhausted;

    const {
      pieces: movedBoard,
      captured,
      exhausted,
      boardEffects: effectsAfterMove,
    } = applyMove(boardAfterCast, from, target, promotion, game.hpByType, effectsAfterCast);
    const nextTurn: PieceColor = mover.color === "white" ? "black" : "white";
    // Enchantment durations tick once per move, for the color about to move
    // next (see tickEnchantments) — so a Ward cast on your turn blocks
    // exactly one full opponent turn, then expires right as it's your turn
    // again.
    const enchantedBoard = tickEnchantments(movedBoard, nextTurn);
    // Board Effects tick once per completed ROUND, not per ply — anchored to
    // White always being this app's first-to-move color (every game in the
    // catalog starts White), matching GameState.apply's isNewRound exactly:
    // a round completes the instant the upcoming side is White again.
    const isNewRound = nextTurn === "white";
    const {
      pieces: nextBoard,
      boardEffects: nextBoardEffects,
      kingExhausted: poisonKingExhausted,
    } = isNewRound
      ? tickBoardEffects(enchantedBoard, effectsAfterMove)
      : { pieces: enchantedBoard, boardEffects: effectsAfterMove, kingExhausted: [] as PieceColor[] };
    // Only the mover's own balance changes on their own turn (spend, if a
    // cast rode with this move, then +1, capped at 10). The other color's
    // balance carries forward untouched until their own turn, same as
    // GameReplay.java.
    const prevElixir = currentPly < 0 ? { white: 0, black: 0 } : history[currentPly].elixir;
    const spent = costOf(cast?.itemCode);
    const elixir = { ...prevElixir, [mover.color]: accrueElixir(prevElixir[mover.color], spent) };
    // Elixir (Revive): a piece exhausted by its OWN attack (not Poison — see
    // the port plan's note that Poison deaths aren't revivable, matching the
    // backend exactly) joins the registry, home square and all.
    const nextExhausted =
      exhausted && exhausted.homeSquare
        ? [...exhaustedAfterCast, { code: exhausted.type, color: exhausted.color, homeSquare: exhausted.homeSquare }]
        : exhaustedAfterCast;
    const record: MoveRecord = {
      from: { ...from },
      to: { file: target.file, rank: target.rank },
      color: mover.color,
      type: mover.type,
      captured: captured ? { color: captured.color, type: captured.type } : undefined,
      promotion,
      boardEffects: nextBoardEffects,
      boardEffectKingExhausted: poisonKingExhausted[0],
      exhausted: nextExhausted,
      board: nextBoard,
      turn: nextTurn,
      kingExhausted: exhausted?.type === "king",
      elixir,
      cast: cast ?? undefined,
    };
    setHistory((prev) => [...prev.slice(0, currentPly + 1), record]);
    clearArmed();
    setCurrentPly(currentPly + 1);
    setSelected(null);
    setHintMove(null);
    justMoved.current = true; // let the effect below play the move sound

    if (dyingTimeout.current != null) window.clearTimeout(dyingTimeout.current);
    if (exhausted) {
      setDyingPiece({ ...exhausted, dying: true });
      dyingTimeout.current = window.setTimeout(() => setDyingPiece(null), 900);
    } else {
      setDyingPiece(null);
    }
  };

  // Play a suggested move (UCI). Resolves it to a legal MoveTarget so castling /
  // en passant side-effects are applied correctly.
  const playUci = (uci: string) => {
    const { from, to, promo } = parseUci(uci);
    const mover = board.find((p) => p.file === from.file && p.rank === from.rank);
    if (!mover || mover.color !== turn) return;
    const target = legalTargetsFor(mover).find((t) => t.file === to.file && t.rank === to.rank);
    if (!target) return;
    commitMove(from, target, mover, target.castle ? undefined : promo ? PROMO_TYPE[promo] : undefined);
  };

  // Top explorer moves as board arrows (edge-colored, ranked). Mirrors the
  // panel's sample guard; numbered sequentially 1..N.
  const suggestionArrows = useMemo<BoardArrow[]>(() => {
    if (!showArrows || !explorer.data) return [];
    const out: BoardArrow[] = [];
    for (const m of explorer.data.moves) {
      if (m.total < 50) continue; // skip statistical noise
      const wins = turn === "white" ? m.white : m.black;
      const winPct = m.total ? Math.round((100 * wins) / m.total) : 0;
      const drawPct = m.total ? Math.round((100 * m.draws) / m.total) : 0;
      const lossPct = Math.max(0, 100 - winPct - drawPct);
      const edge = winPct - lossPct;
      const color = edgeColor(edge);
      const { from, to } = parseUci(m.uci);
      out.push({ from, to, color, rank: out.length + 1 });
      if (out.length >= 5) break;
    }
    return out;
  }, [showArrows, explorer.data, turn]);

  // UNGUARDED AND UNRECOVERABLE. This throws away the whole line — there is no
  // undo, and the ←/→ history it clears can be dozens of plies of analysis. The
  // Reset button sits directly beside Flip board, same size, same treatment, so
  // a misclick costs all of it.
  //
  // Deliberately NOT solved by colouring the button red: that decorates the
  // risk without preventing it, and red is reserved for acts with consequences
  // outside this sandbox. The proportionate fix is a confirm when
  // `history.length > 0`, which is not wired up yet.
  const resetTo = (definition: GameDefinition) => {
    setStartBoard(seedStartingHp(parsePlacement(definition.starting_positions), definition.hpByType));
    setHistory([]);
    setCurrentPly(-1);
    setSelected(null);
    setPendingPromotion(null);
    setHintMove(null);
    clearDying();
    clearArmed();
  };

  const handleGameChange = (id: string) => {
    const next = definitions.find((g) => g.id === id) ?? standardDef;
    setGameId(next.id);
    resetTo(next);
  };

  const jumpTo = (ply: number) => {
    setCurrentPly(Math.max(-1, Math.min(history.length - 1, ply)));
    setSelected(null);
    clearDying();
    clearArmed();
  };

  // ←/→ steps through history.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        setSelected(null);
        clearDying();
        clearArmed();
        setCurrentPly((p) => Math.max(-1, p - 1));
      } else if (e.key === "ArrowRight") {
        setSelected(null);
        clearDying();
        clearArmed();
        setCurrentPly((p) => Math.min(history.length - 1, p + 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [history.length]);

  const handleSquareClick = (file: number, rank: number) => {
    // Unlike checkmate/stalemate, king-exhaustion doesn't naturally empty every
    // other piece's legal moves — block input explicitly once it's happened.
    if (outcome === "kingExhausted") {
      setSelected(null);
      return;
    }

    // Target-picking for an armed item takes priority over normal move
    // selection — the next click(s) fill its targets rather than
    // selecting/moving a piece, until it has as many as it needs. Only a
    // square Board is showing as a valid pick is accepted — anything else is
    // a no-op, not a silently-recorded bad target.
    if (armedItem && armedTargets.length < armedItem.targetCount) {
      if (!armedValidTargets.some((s) => s.file === file && s.rank === rank)) return;
      setArmedTargets((prev) => [...prev, { file, rank }]);
      return;
    }

    // Selected piece + legal target → make the move (and record it).
    const target = selected ? moveTargets.find((t) => t.file === file && t.rank === rank) : undefined;
    if (selected && target) {
      const mover = board.find((p) => p.file === selected.file && p.rank === selected.rank);
      if (!mover) return;

      // Promotion: a promoter landing on the far rank pauses for the player's
      // piece choice (finalized in choosePromotion).
      const farRank = mover.color === "white" ? 7 : 0;
      if (defs.get(mover.type)?.promotes && !target.castle && rank === farRank) {
        const captured = board.find((p) => p.file === file && p.rank === rank && p.color !== mover.color);
        setPendingPromotion({ from: { ...selected }, to: { file, rank }, color: mover.color, captured });
        setSelected(null);
        return;
      }

      commitMove(selected, target, mover);
      return;
    }

    const piece = board.find((p) => p.file === file && p.rank === rank);
    // Only the side to move may be selected; anything else clears the selection.
    if (!piece || piece.color !== turn) {
      setSelected(null);
      return;
    }
    setSelected((prev) => (prev && prev.file === file && prev.rank === rank ? null : { file, rank }));
  };

  // Pieces a pawn may promote to (game config, else the game's non-pawn/king pieces).
  const promotionOptions: PieceType[] =
    game.promotionPieces ??
    game.pieces.map((p) => p.name.toLowerCase() as PieceType).filter((t) => t !== "pawn" && t !== "king");

  const choosePromotion = (type: PieceType) => {
    const pp = pendingPromotion;
    if (!pp) return;
    const mover = board.find((p) => p.file === pp.from.file && p.rank === pp.from.rank);
    if (!mover) return;
    commitMove(pp.from, { ...pp.to, kind: "move" }, mover, type);
    setPendingPromotion(null);
  };

  return (
    <section>
      <PageHeader />

      <Stack direction={{ xs: "column", md: "row" }} sx={{ mt: 2, gap: 3, alignItems: "flex-start" }}>
        <Box
          sx={{
            // Board stays put on desktop while the panel column scrolls beside it.
            position: { xs: "relative", md: "sticky" },
            top: { md: "1.5rem" },
            alignSelf: { md: "flex-start" },
            flex: "1 1 auto",
            width: "100%",
            maxWidth: 712,
          }}
        >
          <Board
            position={toPlacement(board)}
            pieces={dyingPiece ? [...board, dyingPiece] : board}
            orientation={orientation}
            showCoordinates={showCoordinates}
            maxSquareSize={85}
            selectedSquare={selected}
            moveTargets={moveTargets}
            checkSquare={checkSquare}
            hintMove={hintMove}
            lastMove={lastMove}
            arrows={suggestionArrows}
            onSquareClick={handleSquareClick}
            // Dragging is disabled while an item is armed — target-picking is
            // click-only, same as the live game's own board during a cast.
            canDragFrom={(file, rank) =>
              !armedItem && board.some((p) => p.file === file && p.rank === rank && p.color === turn)
            }
            elixirTargeting={elixirTargeting}
            boardEffects={boardEffectsForBoard}
          />
          {pendingPromotion && (
            <PromotionPicker
              color={pendingPromotion.color}
              options={promotionOptions}
              onSelect={choosePromotion}
              onCancel={() => setPendingPromotion(null)}
            />
          )}
        </Box>

        <Stack
          direction="column"
          sx={{
            flexShrink: 0,
            width: { xs: "100%", md: 370 },
            gap: 2,
            // Independent scroll on desktop: the panel column scrolls internally
            // (capped to the viewport) so scrolling here never moves the board.
            maxHeight: { md: "calc(100vh - 130px)" },
            overflowY: { md: "auto" },
            pr: { md: 0.5 },
            "&::-webkit-scrollbar": { width: "8px" },
            "&::-webkit-scrollbar-thumb": { backgroundColor: "rgba(255,235,190,0.15)", borderRadius: "4px" },
            "&::-webkit-scrollbar-track": { backgroundColor: "transparent" },
          }}
        >
          <GameStatus
            turn={turn}
            opening={opening}
            outcome={outcome}
            kingExhaustedWinner={kingExhaustedWinner}
            evaluationComponents={evaluationComponents}
          />
          {game.hpEnabled && (
            // Stage 2 of the elixir port: Restoration items are castable;
            // Enchantments/Board Effects are shown but gated unavailable
            // until their own stages land (see isElixirItemUnavailable).
            <ElixirStore
              balance={elixir[turn]}
              disabled={outcome === "kingExhausted"}
              armed={armedItem}
              armedTargetsPicked={armedTargets.length}
              isItemUnavailable={isElixirItemUnavailable}
              onArm={handleArmItem}
              onCancelArm={clearArmed}
            />
          )}
          {/* Opening-explorer stats are meaningless for HP Chess (no database
              of HP games exists to draw them from) — hidden outright rather
              than shown disabled, unlike other non-standard variants. */}
          {!game.hpEnabled && (
            <MoveSuggestions
              turn={turn}
              data={explorer.data}
              loading={explorer.loading}
              error={explorer.error}
              available={isStandard && currentFen != null}
              db={explorerDb}
              onDbChange={setExplorerDb}
              showArrows={showArrows}
              onToggleArrows={setShowArrows}
              onHoverMove={(uci) => setHintMove(uci ? { from: parseUci(uci).from, to: parseUci(uci).to } : null)}
              onPlayMove={playUci}
            />
          )}
          <CapturedTray byWhite={captures.byWhite} byBlack={captures.byBlack} />
          <MoveHistory
            history={history}
            currentPly={currentPly}
            onJump={jumpTo}
            notation={notation}
            onNotationChange={setNotation}
            showNotationToggle={isStandard}
            sanText={sanText}
          />
          <BoardControls
            games={definitions}
            gameId={gameId}
            onGameChange={handleGameChange}
            onFlip={() => setOrientation((o) => (o === "white" ? "black" : "white"))}
            onReset={() => resetTo(game)}
            showCoordinates={showCoordinates}
            onToggleCoordinates={setShowCoordinates}
          />
        </Stack>
      </Stack>
    </section>
  );
}

/**
 * Loads the game catalog from the API, then renders the explorer. Kept as a thin
 * wrapper so the inner component's hooks only run once definitions are available.
 */
/**
 * Page header: emblem + title.
 *
 * Shared by the loaded, loading and error states so the page does not reflow as
 * the catalog resolves. The loading state previously rendered only a spinner,
 * with no title at all.
 */
function PageHeader() {
  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 2 }}>
      {/* Decorative — the heading beside it already names the page. */}
      <Box
        component="img"
        src={ExplorerEmblem}
        alt=""
        aria-hidden
        sx={{ width: 72, height: 72, flexShrink: 0, objectFit: "contain", display: "block" }}
      />
      <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
        Board Explorer
      </Typography>
    </Stack>
  );
}

export default function BoardExplorerPage() {
  const { definitions, loading, error } = useGameCatalog();

  if (loading) {
    return (
      <section>
        <PageHeader />
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, mt: 4 }}>
          <CircularProgress size={20} sx={{ color: TEXT_SECONDARY }} />
          <Typography variant="body1" sx={{ color: TEXT_SECONDARY }}>
            Loading games…
          </Typography>
        </Stack>
      </section>
    );
  }

  if (error || definitions.length === 0) {
    return (
      <section>
        <PageHeader />
        <Typography variant="body1" sx={{ color: TEXT_SECONDARY, mt: 2 }}>
          Couldn't load the game catalog. Is the service running?
        </Typography>
      </section>
    );
  }

  return <BoardExplorer definitions={definitions} />;
}
