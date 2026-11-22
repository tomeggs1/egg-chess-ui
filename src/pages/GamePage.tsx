import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { Box, CircularProgress, IconButton, Stack, Typography } from "@mui/material";
import { Board, SLIDE_MS } from "../board/Board";
import { parsePlacement, reconcilePieceIds, type PlacedPiece } from "../board/fen";
import { maxHpByType, withHp, lastMoveExhaustion } from "../board/hp";
import { elixirValidTargets } from "../board/elixir";
import { type MoveTarget } from "../board/moves";
import { PromotionPicker } from "../components/PromotionPicker";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PlayerBadge } from "../components/PlayerBadge";
import { SmallIcon } from "../components/SmallIcon";
import { PlayerAvatar } from "../components/PlayerAvatar";
import { FramedAvatar } from "../components/FramedAvatar";
import { GamePanel } from "../components/GamePanel";
import { GameMovesPanel } from "../components/GameMovesPanel";
import { PieceGroup, TrayDivider, materialValue } from "../components/PieceGroup";
import { ElixirStore } from "../components/ElixirStore";
import { PieceStatCard } from "../components/PieceStatCard";
import { HpOnboardingWizard } from "../components/HpOnboardingWizard";
import { type ElixirItemDef } from "../data/elixirItems";
import { WinConfetti } from "../components/WinConfetti";
import StartGameDialog from "../components/StartGameDialog";
import { GameButton } from "../components/GameButton";
import { GemCost } from "../components/GemCost";
import ScrollImage from "../assets/images/long-scroll.webp";
import { uiPieceSrc } from "../data/pieceAssets";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  useAcceptDraw,
  useClaimTimeout,
  useDeclineDraw,
  useGame,
  useHint,
  useOfferDraw,
  useResign,
  useSubmitMove,
  useUndo,
} from "../hooks/useGame";
import { useGameChannel } from "../hooks/useGameChannel";
import { useRematchBotGame } from "../hooks/useBots";
import { xpKey } from "../hooks/useXp";
import { useGems, useInvalidateGems } from "../hooks/useGems";
import type { XpAward } from "../api/xp";
import { useFriends } from "../hooks/useFriends";
import { useSound } from "../audio/SoundContext";
import { useOnceFlag, ONCE_FLAGS } from "../hooks/useOnceFlag";
import { Icon } from "../icons";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import { OpponentType } from "../data/types";
import { HINT_PER_LEVEL, gameHintWillCharge } from "../gems/prices";
import type { PlayerSummary } from "../api/friends";
import ResignEmblem from "../assets/images/resign-large.webp";
import {
  COLOR_DRAW,
  COLOR_ERROR,
  COLOR_SUCCESS,
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  BORDER_WIDTH,
  ELIXIR,
  FONT,
  RADIUS,
  RESULT_ACCENT,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

type Square = { file: number; rank: number };

/** "e2" -> { file: 4, rank: 1 }. The hint API speaks algebraic; the board doesn't. */
function parseSquare(name: string): Square {
  return { file: name.charCodeAt(0) - 97, rank: Number(name[1]) - 1 };
}

/**
 * Whether the given move was a castle: a king stepping two or more files
 * sideways. The mover's type is read from the position just before the move
 * (placements[p] is the position after ply p, with [0] the start), so this is
 * correct regardless of which ply the user is currently reviewing.
 */
function isCastle(state: import("../api/games").GameState, move: import("../api/games").WireMove | undefined): boolean {
  if (!move || Math.abs(move.toFile - move.fromFile) < 2) return false;
  const before = state.placements?.[state.moves.length - 1];
  if (!before) return false;
  const mover = parsePlacement(before).find((p) => p.file === move.fromFile && p.rank === move.fromRank);
  return mover?.type === "king";
}

/**
 * Ceremonial result text for the game-over scroll: a headline (how it ended)
 * and a subline (who won, or the draw method). Neutral framing — WHITE / BLACK,
 * not viewer-relative — since it reads like a proclamation.
 */
function scrollResult(state: import("../api/games").GameState): { headline: string; sub: string } {
  const r = state.result;
  if (r === "1-0" || r === "0-1") {
    const winner = r === "1-0" ? "WHITE WINS" : "BLACK WINS";
    const headline =
      state.endReason === "RESIGNATION"
        ? "RESIGNATION"
        : state.endReason === "TIMEOUT"
          ? "TIME OUT"
          : state.endReason === "CHECKMATE" || state.outcome === "CHECKMATE"
            ? "CHECKMATE!"
            : state.endReason === "KING_EXHAUSTED"
              ? "KING EXHAUSTED!"
              : "VICTORY";
    return { headline, sub: winner };
  }
  if (r === "1/2-1/2") {
    const sub =
      state.endReason === "STALEMATE"
        ? "STALEMATE"
        : state.endReason === "AGREEMENT"
          ? "BY AGREEMENT"
          : state.endReason === "THREEFOLD_REPETITION"
            ? "BY REPETITION"
            : state.endReason === "INSUFFICIENT_MATERIAL"
              ? "INSUFFICIENT MATERIAL"
              : state.endReason === "TIMEOUT"
                ? "BY TIMEOUT"
                : "";
    return { headline: "DRAW", sub };
  }
  return { headline: "GAME OVER", sub: "" };
}

/**
 * Live game screen. Server-authoritative: the board renders the position the
 * service sends, selection/targets come from the server's legal-move list, and
 * moves are submitted over REST while updates arrive over the game's STOMP topic.
 */
/**
 * Remounts the game screen whenever the game changes.
 *
 * <p>React Router renders the same element for {@code /game/:gameId} whatever the
 * id, so moving from one game to another — which the bot Rematch button makes a
 * single click — reconciles the SAME component instance and keeps every piece of
 * its state. The visible symptom was win confetti replaying at the start of a
 * rematch, because `celebrate` latches true and nothing had reset it; the board's
 * animation baseline, the sound baseline, the reviewed ply and the XP snapshot
 * were all carrying over too.
 *
 * <p>Keying on the id throws all of it away at once. The alternative — resetting
 * each piece in an effect — is the same bug waiting for the next person who adds
 * state and doesn't know they have to.
 */
export default function GamePage() {
  const { gameId } = useParams();
  return <LiveGame key={gameId ?? "none"} />;
}

function LiveGame() {
  const { gameId } = useParams();
  const id = gameId ?? "";
  const { player } = useAuth();
  const queryClient = useQueryClient();
  const invalidateGems = useInvalidateGems();
  const { data: state, isLoading, error } = useGame(id);
  useGameChannel(id);
  const submit = useSubmitMove(id);
  const resign = useResign(id);
  const claimTimeout = useClaimTimeout(id);
  const offerDraw = useOfferDraw(id);
  const acceptDraw = useAcceptDraw(id);
  const declineDraw = useDeclineDraw(id);
  const undo = useUndo(id);
  const { play } = useSound();

  const [selected, setSelected] = useState<Square | null>(null);
  const [resignOpen, setResignOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const { seen: hasSeenOnboarding, markSeen: markOnboardingSeen } = useOnceFlag(ONCE_FLAGS.hpOnboarding);
  // Mirrors the real isHpVariant computed below (after the loading/error
  // guards) — duplicated here, defensively null-checked, because this effect
  // has to sit above those guards along with every other hook in the
  // component. Auto-opens once per device, for anyone viewing an HP-variant
  // game (not gated on being a player — a spectator benefits from the same
  // explainer). Closing (Skip, Done, or the corner close — HpOnboardingWizard
  // funnels all three through the same onClose) marks it seen, which is what
  // stops this from reopening on its own.
  useEffect(() => {
    if (!hasSeenOnboarding && state?.pieces.some((p) => p.currentHp != null)) {
      setOnboardingOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSeenOnboarding, state]);
  // Elixir Store: the item currently armed (awaiting target picks on the
  // board) and the squares picked so far for it. `armedTargets` fills up to
  // armed.targetCount, then the cast is ready to attach to the next move
  // submitted — buying is a separate action from moving, but not a separate
  // turn (locked elixir-item-set-v1 design).
  const [armedItem, setArmedItem] = useState<ElixirItemDef | null>(null);
  const [armedTargets, setArmedTargets] = useState<Square[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: PieceColor;
    options: PieceType[];
  } | null>(null);
  // Which ply is being reviewed; null = follow the live position.
  const [reviewPly, setReviewPly] = useState<number | null>(null);

  // Review navigation: the viewed ply, whether we're at the live position, and
  // the placement to render. Jumping to/past the last ply resumes following live.
  const latestPly = state ? state.moves.length - 1 : -1;
  const viewedPly = reviewPly ?? latestPly;
  const atLive = viewedPly >= latestPly;
  const displayedPlacement = !state
    ? ""
    : atLive
      ? state.placement
      : (state.placements?.[viewedPly + 1] ?? state.placement);
  const setViewedPly = (ply: number) => setReviewPly(ply >= latestPly ? null : Math.max(-1, ply));

  // Pieces with stable ids so moves animate: reconcile the new position against
  // the previous one, so a moved piece keeps its id and CSS-transitions to its
  // new square (same single-commit derivation the board explorer uses). The
  // previous-position baseline is stored in a ref updated after commit.
  const prevPieces = useRef<PlacedPiece[]>([]);
  const idCounter = useRef(0);
  // Hit points phase 1: each type's starting HP, derived once from the game's
  // own start position rather than threaded through the catalog — see
  // maxHpByType's own doc comment.
  const maxByType = useMemo(() => maxHpByType(state?.pieceHistory), [state?.pieceHistory]);
  // Per-piece HP for whichever ply is displayed (live or under review),
  // mirroring how displayedPlacement itself is picked.
  const displayedPieceStates = !state
    ? undefined
    : atLive
      ? state.pieces
      : (state.pieceHistory?.[viewedPly + 1] ?? state.pieces);
  // The piece the LATEST move exhausted (Option A self-removal), held on the
  // board for its removal effect's duration before actually disappearing.
  // Live only — reviewing history shouldn't replay it on every step back.
  const [dyingPiece, setDyingPiece] = useState<PlacedPiece | null>(null);
  const dyingTimeout = useRef<number | null>(null);
  useEffect(() => {
    if (dyingTimeout.current != null) {
      window.clearTimeout(dyingTimeout.current);
      dyingTimeout.current = null;
    }
    if (!atLive) {
      setDyingPiece(null);
      return;
    }
    const exhaustion = lastMoveExhaustion(state?.moves, state?.pieceHistory);
    if (!exhaustion) {
      setDyingPiece(null);
      return;
    }
    setDyingPiece({
      id: `dying${state?.moves.length}`,
      file: exhaustion.file,
      rank: exhaustion.rank,
      color: exhaustion.color,
      type: exhaustion.code as PieceType,
      currentHp: exhaustion.hpBeforeRemoval,
      maxHp: maxByType[exhaustion.code as PieceType],
      dying: true,
    });
    // Comfortably longer than the effect's own animation (~0.7s).
    dyingTimeout.current = window.setTimeout(() => setDyingPiece(null), 900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.moves.length, atLive]);
  const board = useMemo(() => {
    const parsed = displayedPlacement ? parsePlacement(displayedPlacement) : [];
    const reconciled = reconcilePieceIds(prevPieces.current, parsed, () => `lg${idCounter.current++}`);
    const withHpApplied = withHp(reconciled, displayedPieceStates, maxByType);
    return dyingPiece ? [...withHpApplied, dyingPiece] : withHpApplied;
  }, [displayedPlacement, displayedPieceStates, maxByType, dyingPiece]);
  useEffect(() => {
    prevPieces.current = board;
  }, [board]);
  // Pieces lost to their own HP exhaustion, over the whole game so far (not
  // scoped to viewedPly — capturedByWhite/Black aren't either) — the server's
  // authoritative signal, not re-derived client-side. Locked decision: shown
  // the same as captures, in the opponent's tray, for now.
  const exhaustedWhite = state?.exhaustedWhite ?? [];
  const exhaustedBlack = state?.exhaustedBlack ?? [];

  // A hint belongs to one position; the moment the game moves on it is stale.
  useEffect(() => {
    setHintMove(null);
    hint.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.moves.length]);

  const me = player?.username;
  const myColor: PieceColor | null =
    state && me === state.whiteUsername ? "white" : state && me === state.blackUsername ? "black" : null;
  const isMyTurn = !!state && state.status === "ACTIVE" && myColor != null && state.sideToMove === myColor;
  // Whether the opponent is a bot. Independent of which side you are: a bot game
  // has exactly one bot in it either way.
  const versusBot = !!state && (state.whiteIsBot || state.blackIsBot);
  const navigate = useNavigate();
  const rematchBot = useRematchBotGame();
  const hint = useHint(id);
  const { data: gemBalance } = useGems();
  // The revealed hint for the CURRENT ply. Held here rather than on the server:
  // only the level is persisted, so a reload forgets the squares — which is fine,
  // the next click re-reveals at the level already paid for.
  const [hintMove, setHintMove] = useState<{
    from: Square;
    to: Square | null;
  } | null>(null);

  // The XP each side earned from this game arrives ONLY on the settling response;
  // a later refetch of an over game carries none. Snapshot it so the quiet "+XP"
  // on the crest persists, and refresh the XP query so the nav card syncs.
  const [settleXp, setSettleXp] = useState<{ white: XpAward | null; black: XpAward | null } | null>(null);
  useEffect(() => {
    setSettleXp(null); // a different game — drop the previous snapshot
  }, [id]);
  const liveWhiteXp = state?.whiteXpAward ?? null;
  const liveBlackXp = state?.blackXpAward ?? null;
  useEffect(() => {
    if (liveWhiteXp || liveBlackXp) {
      setSettleXp({ white: liveWhiteXp, black: liveBlackXp });
      queryClient.invalidateQueries({ queryKey: xpKey });
      // A settle can cross an XP level, and a level-up pays Gems. INVALIDATED rather
      // than seeded, unlike the daily and the Academy: the game response carries no
      // gem figure, deliberately — game over is kept quiet, so there is no "+N gems"
      // moment here, only a balance that has to be correct when the player next looks
      // at it. Fires on any settle; a settle that crossed no level refetches the same
      // number, which is cheaper than threading gems through the game DTOs to find out.
      invalidateGems();
    }
    // invalidateGems is stable for the query client's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveWhiteXp, liveBlackXp, queryClient]);

  // The opponent, resolved from the friends list (human games are friends-only,
  // so this is present for a normal game and absent for a bot game) — used to
  // pre-target the rematch challenge.
  const { data: friendships } = useFriends();
  const [rematchOpen, setRematchOpen] = useState(false);
  const opponent = useMemo<PlayerSummary | null>(() => {
    if (!state || !player || myColor == null || !friendships) return null;
    const oppName = myColor === "white" ? state.blackUsername : state.whiteUsername;
    for (const f of friendships) {
      const other = f.requester.id === player.id ? f.addressee : f.requester;
      if (other.username === oppName) return other;
    }
    return null;
  }, [state, player, myColor, friendships]);

  // Clear any local selection whenever the position changes (either side moved).
  useEffect(() => {
    setSelected(null);
    setPendingPromotion(null);
  }, [state?.placement]);

  // Fires the win confetti once, set only on the live active→over transition
  // below (so opening an already-won game from history doesn't re-celebrate).
  const [celebrate, setCelebrate] = useState(false);

  // Play a subtle sound when the game advances — for either side's move (so an
  // opponent's move doubles as a "your turn" cue) and once when the game ends.
  // Baselined on the first state we see, so loading into a game is silent.
  // The move count we were on when we knocked for our own move at commit time, so
  // the arrival effect can tell that move's sound has already been played. A count
  // rather than a flag because a rejected move never arrives: the next commit
  // overwrites it, and a stale value can never match a later move's baseline.
  const sounded = useRef<number | null>(null);
  const soundBaseline = useRef<{ moves: number; captured: number; over: boolean } | null>(null);
  useEffect(() => {
    if (!state) return;
    const capturedTotal = state.capturedByWhite.length + state.capturedByBlack.length;
    const over = state.status !== "ACTIVE";
    const prev = soundBaseline.current;
    soundBaseline.current = { moves: state.moves.length, captured: capturedTotal, over };
    if (!prev) return; // first state — establish baseline without playing

    // A move arriving here is about to slide across the board, so its sound is
    // scheduled to land as the piece does rather than as it sets off. Endings that
    // aren't moves (resignation, timeout, an accepted draw) animate nothing and so
    // are not held back.
    const byMove = state.moves.length > prev.moves;
    const settles = byMove ? SLIDE_MS / 1000 : 0;
    // Our own move was already knocked at commit time — see `sounded` below.
    const preSounded = byMove && sounded.current === prev.moves;
    if (byMove) sounded.current = null;

    if (!prev.over && over) {
      // Any ending (checkmate, resignation, timeout, draw, stalemate).
      play("gameEnd", settles);
      // Celebrate a win from the viewer's perspective (not loss/draw/spectator).
      const iWon =
        !!state.winnerUsername &&
        myColor != null &&
        state.winnerUsername === (myColor === "white" ? state.whiteUsername : state.blackUsername);
      if (iWon) setCelebrate(true);
    } else if (byMove) {
      // Check is the server's call, so it is announced here even for our own move —
      // the chime is an annotation on top of the knock we already played, not a
      // second knock, so the two don't read as a stutter.
      if (state.outcome === "CHECK") play("check", settles);
      else if (preSounded) return; // knock already played as the piece was dropped
      else if (capturedTotal > prev.captured) play("capture", settles);
      else if (isCastle(state, state.moves[state.moves.length - 1])) play("castle", settles);
      else play("move", settles);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.moves.length, state?.status, state?.capturedByWhite.length, state?.capturedByBlack.length]);

  // No selecting while reviewing an earlier position.
  useEffect(() => {
    if (!atLive) {
      setSelected(null);
      setPendingPromotion(null);
    }
  }, [atLive]);

  // When the side-to-move's clock is due to run out, ask the server to settle it.
  // The server verifies independently, so a slightly-early client is harmless.
  // The clock doesn't run until the first move, so there's nothing to claim yet.
  useEffect(() => {
    if (!state || state.status !== "ACTIVE" || state.moves.length === 0) return;
    const runningMs = state.sideToMove === "white" ? state.whiteMs : state.blackMs;
    if (runningMs == null) return; // untimed
    const timer = setTimeout(() => claimTimeout.mutate(), Math.max(0, runningMs) + 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.serverNow, state?.status, state?.sideToMove, state?.moves.length]);

  // Targets for the selected piece, from the server's legal moves (deduped so a
  // promotion square shows one dot).
  const moveTargets = useMemo<MoveTarget[]>(() => {
    if (!state || !selected || !atLive) return [];
    const seen = new Set<string>();
    const out: MoveTarget[] = [];
    for (const m of state.legalMoves) {
      if (m.fromFile !== selected.file || m.fromRank !== selected.rank) continue;
      const key = `${m.toFile},${m.toRank}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ file: m.toFile, rank: m.toRank, kind: m.kind === "CAPTURE" ? "capture" : "move" });
    }
    return out;
  }, [state, selected]);

  // Highlight the king when the side to move is in check / mated.
  const checkSquare = useMemo<Square | null>(() => {
    if (!state || !atLive || (state.outcome !== "CHECK" && state.outcome !== "CHECKMATE")) return null;
    const king = board.find((p) => p.type === "king" && p.color === state.sideToMove);
    return king ? { file: king.file, rank: king.rank } : null;
  }, [state, board]);

  // Highlight the from/to of the move that produced the shown position — the
  // latest move when live, or the reviewed move when stepping through history.
  const lastMove = useMemo(() => {
    const m = state && viewedPly >= 0 ? state.moves[viewedPly] : undefined;
    return m ? { from: { file: m.fromFile, rank: m.fromRank }, to: { file: m.toFile, rank: m.toRank } } : null;
  }, [state, viewedPly]);

  // Once the game is over, tint the board frame from the viewer's perspective:
  // green win, warm-red loss, slate draw (matching the game-history accents). Active
  // games (and spectators, who have no win/loss perspective) keep the gray frame.
  const boardAccent = useMemo(() => {
    if (!state || state.status === "ACTIVE") return null;
    if (state.result === "1/2-1/2") return RESULT_ACCENT.draw;
    if (state.winnerUsername && myColor) {
      const myName = myColor === "white" ? state.whiteUsername : state.blackUsername;
      return state.winnerUsername === myName ? RESULT_ACCENT.win : RESULT_ACCENT.loss;
    }
    return null;
  }, [state, myColor]);

  /**
   * Knock for our own move the instant we commit it, rather than waiting for the
   * server's confirmation to come back. The piece is already where we dropped it by
   * then (Board pins it there), so a sound tied to the response arrived after the
   * move visibly finished — late by however long the round trip took, which is both
   * variable and unbounded.
   *
   * Capture and castle are decided from the position we are moving out of; check is
   * the server's to report and follows separately. A move the server rejects has
   * simply made a sound for nothing, which is the right trade against making every
   * accepted move — effectively all of them — feel laggy.
   */
  const knockForOwnMove = (from: Square, to: Square) => {
    if (!state) return;
    const mover = board.find((p) => p.file === from.file && p.rank === from.rank);
    const target = board.find((p) => p.file === to.file && p.rank === to.rank);
    sounded.current = state.moves.length;
    // A pawn leaving its file onto an empty square is taking en passant.
    const enPassant = mover?.type === "pawn" && from.file !== to.file && !target;
    if (target != null || enPassant) play("capture");
    else if (mover?.type === "king" && Math.abs(to.file - from.file) >= 2) play("castle");
    else play("move");
  };

  // Finalized once armedTargets fills to armed.targetCount (0 targets means
  // it's ready the instant it's armed) — attached to whatever move gets
  // submitted next, then cleared.
  const readyCast =
    armedItem && armedTargets.length >= armedItem.targetCount
      ? {
          itemCode: armedItem.code,
          target1File: armedTargets[0]?.file,
          target1Rank: armedTargets[0]?.rank,
          target2File: armedTargets[1]?.file,
          target2Rank: armedTargets[1]?.rank,
        }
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

  // Squares the armed item's NEXT pick may legally land on — drives both the
  // board's valid/dim highlighting and handleSquareClick's own validation
  // below (see elixirValidTargets's doc comment for why they must agree).
  const armedValidTargets = useMemo(() => {
    if (!armedItem || !myColor || armedTargets.length >= armedItem.targetCount) return [];
    return elixirValidTargets(
      armedItem,
      board,
      myColor,
      myColor === "white" ? exhaustedWhite : exhaustedBlack,
      armedTargets,
      state?.boardWidth ?? 8,
      state?.boardHeight ?? 8,
    );
  }, [armedItem, armedTargets, board, myColor, exhaustedWhite, exhaustedBlack, state?.boardWidth, state?.boardHeight]);

  const myKing = myColor ? board.find((p) => p.color === myColor && p.type === "king") : undefined;

  // Royal Remedy has no explicit target (it's always your own king) — show
  // it "picked" the instant it's armed, purely as display: armedTargets
  // itself stays empty, since the item's real targetCount is 0 and readyCast
  // must not send a target1File/Rank it isn't expecting.
  const displayPickedSquares =
    armedItem?.code === "ROYAL_REMEDY" && myKing
      ? [{ file: myKing.file, rank: myKing.rank }]
      : armedTargets;

  const kingIsFullHp = myKing?.currentHp != null && myKing.maxHp != null && myKing.currentHp >= myKing.maxHp;
  // Revive has nothing to target unless at least one of my own exhausted
  // pieces still has an empty home square to come back to — same "empty
  // square" check elixirValidTargets' own REVIVE case uses.
  const myExhausted = myColor === "white" ? exhaustedWhite : exhaustedBlack;
  const canRevive = myExhausted.some((e) => {
    const home = parseSquare(e.homeSquare);
    return !board.some((p) => p.file === home.file && p.rank === home.rank);
  });
  // Extra per-item gates beyond cost/turn/other-armed: Royal Remedy has
  // nothing to restore once the king's already at full HP, and Revive has
  // nothing to target without an exhausted piece whose home is free.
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
    armedItem?.code === "REVIVE" && myColor
      ? (myColor === "white" ? exhaustedWhite : exhaustedBlack)
          .map((e) => ({ ...parseSquare(e.homeSquare), color: myColor, type: e.code as PieceType }))
          .filter(
            (g) =>
              armedValidTargets.some((s) => s.file === g.file && s.rank === g.rank) ||
              armedTargets.some((s) => s.file === g.file && s.rank === g.rank),
          )
      : [];

  // No isHpVariant guard needed — armedItem is only ever set via ElixirStore,
  // which only renders in an HP-variant game to begin with.
  const elixirTargeting = armedItem
    ? { validSquares: armedValidTargets, pickedSquares: displayPickedSquares, ghostPieces: reviveGhosts }
    : null;

  // Board Effects (elixir phase 2's square-targeted items) — part of the game
  // state itself, shown whether or not an item is currently armed, same as a
  // piece's own HP/enchantment badges.
  const boardEffectsForBoard = (state?.boardEffects ?? []).map((e) => ({
    ...parseSquare(e.square),
    code: e.code,
    turnsRemaining: e.turnsRemaining,
  }));

  // Piece stat card: the currently move-selected piece, shown in the sidebar
  // (see prototypes/piece-hover-info.html) — never while an item is armed,
  // since that's a different selection mechanism with its own sidebar status
  // line already, and showing both would compete for the same space.
  // currentHp != null is itself the isHpVariant gate — a non-HP game never
  // has it set, same signal Board.tsx's own heart badge already reads.
  const selectedPiece =
    selected && !armedItem ? board.find((p) => p.file === selected.file && p.rank === selected.rank) : undefined;
  const showPieceStatCard = selectedPiece != null && selectedPiece.currentHp != null;

  const handleSquareClick = (file: number, rank: number) => {
    if (!state || !isMyTurn || !atLive) return;

    // Target-picking for an armed item takes priority over normal move
    // selection — the next click(s) fill its targets rather than
    // selecting/moving a piece, until it has as many as it needs. Only a
    // square the board is showing as a valid pick is accepted — anything
    // else is a no-op, not a silently-recorded bad target.
    if (armedItem && armedTargets.length < armedItem.targetCount) {
      if (!armedValidTargets.some((s) => s.file === file && s.rank === rank)) return;
      setArmedTargets((prev) => [...prev, { file, rank }]);
      return;
    }

    if (selected) {
      const matches = state.legalMoves.filter(
        (m) => m.fromFile === selected.file && m.fromRank === selected.rank && m.toFile === file && m.toRank === rank,
      );
      if (matches.length > 0) {
        // Multiple matches for one square = promotion choice.
        if (matches.length > 1) {
          const options = matches.map((m) => m.promotion).filter((p): p is string => !!p) as PieceType[];
          setPendingPromotion({ from: selected, to: { file, rank }, color: myColor!, options });
          setSelected(null);
          return;
        }
        const only = matches[0];
        knockForOwnMove(selected, { file, rank });
        submit.mutate({
          fromFile: selected.file,
          fromRank: selected.rank,
          toFile: file,
          toRank: rank,
          promotion: only.promotion ?? undefined,
          ...(readyCast ?? {}),
        });
        setSelected(null);
        clearArmed();
        return;
      }
    }

    // (Re)select one of your own pieces; anything else clears.
    const piece = board.find((p) => p.file === file && p.rank === rank);
    if (!piece || piece.color !== myColor) {
      setSelected(null);
      return;
    }
    setSelected((prev) => (prev && prev.file === file && prev.rank === rank ? null : { file, rank }));
  };

  const choosePromotion = (type: PieceType) => {
    const pp = pendingPromotion;
    if (!pp) return;
    knockForOwnMove(pp.from, pp.to);
    submit.mutate({
      fromFile: pp.from.file,
      fromRank: pp.from.rank,
      toFile: pp.to.file,
      toRank: pp.to.rank,
      promotion: type,
      ...(readyCast ?? {}),
    });
    clearArmed();
    setPendingPromotion(null);
  };

  if (isLoading) {
    return (
      <section>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, mt: 4 }}>
          <CircularProgress size={20} sx={{ color: TEXT_SECONDARY }} />
          <Typography sx={{ color: TEXT_SECONDARY }}>Loading game…</Typography>
        </Stack>
      </section>
    );
  }
  if (error || !state) {
    return (
      <section>
        <Typography variant="h5" sx={{ color: TEXT_PRIMARY, mt: 2 }}>
          Game unavailable
        </Typography>
        <Typography sx={{ color: TEXT_SECONDARY, mt: 1 }}>
          This game couldn't be loaded. It may not exist, or the service is unavailable.
        </Typography>
      </section>
    );
  }

  const orientation: PieceColor = myColor ?? "white";
  const topColor: PieceColor = orientation === "white" ? "black" : "white";
  const bottomColor: PieceColor = orientation;
  const usernameFor = (c: PieceColor) => (c === "white" ? state.whiteUsername : state.blackUsername);
  const avatarKeyFor = (c: PieceColor) => (c === "white" ? state.whiteAvatarKey : state.blackAvatarKey);
  // XP Title, populated only once the game is over (drives the crest frame).
  const titleFor = (c: PieceColor) => (c === "white" ? state.whiteTitle : state.blackTitle);
  const ratingFor = (c: PieceColor) => (c === "white" ? state.whiteRating : state.blackRating);
  // Signed rating delta from this game; null while active / casual (shown once settled).
  const ratingChangeFor = (c: PieceColor) => (c === "white" ? state.whiteRatingChange : state.blackRatingChange);
  // XP earned from this game — read from the persisted settle snapshot so the
  // quiet "+XP" line survives any later refetch of the finished game.
  const xpAwardFor = (c: PieceColor) => (c === "white" ? settleXp?.white ?? null : settleXp?.black ?? null);
  const clockMsFor = (c: PieceColor) => (c === "white" ? state.whiteMs : state.blackMs);
  const elixirFor = (c: PieceColor) => (c === "white" ? state.elixirWhite : state.elixirBlack);
  // Pieces a player has genuinely captured (their opponent's, rendered in the
  // opponent's own color) — real captures only. Exhausted pieces are NOT
  // merged in here: nobody captured them, so counting them toward this
  // player's material tray/advantage would credit a capture that didn't
  // happen. They're shown separately, in the owner's own row (below).
  const capturedFor = (c: PieceColor) => (c === "white" ? state.capturedByWhite : state.capturedByBlack);
  // This side's own pieces lost to their own HP exhaustion — Option A
  // self-removal, not a capture. Shown in the OWNER's row, not the
  // opponent's, since nobody on the other side did anything to cause it.
  const exhaustedFor = (c: PieceColor) => (c === "white" ? exhaustedWhite : exhaustedBlack).map((e) => e.code);
  // Net material for a side: value of its genuine captures minus the
  // opponent's. Positive means that side is up; only the leading side shows a
  // "+N" badge.
  const advantageFor = (c: PieceColor) =>
    materialValue(capturedFor(c)) - materialValue(capturedFor(c === "white" ? "black" : "white"));
  // Captions ("Captured" / "Exhausted") only mean anything where exhaustion is
  // possible at all — a non-HP game has no exhausted category to disambiguate
  // "Captured" from, so the caption (and the whole exhausted slot) is omitted
  // there entirely, not just hidden empty. currentHp is present (non-null) on
  // every piece only in an HP game, regardless of whether anything has
  // exhausted yet.
  const isHpVariant = state.pieces.some((p) => p.currentHp != null);
  const over = state.status !== "ACTIVE";
  const started = state.moves.length > 0; // clocks don't run until the first move

  return (
    <section>
      <Stack
        direction={{ xs: "column", md: "row" }}
        sx={{ gap: 3, height: { md: "calc(100dvh - 4rem)" }, alignItems: { md: "flex-start" } }}
      >
        {/* Board + player rows, pinned left (the main padding is the gap from
            the navbar). Sized by the viewport height so the square board fills
            it, shrinking to fit the width left beside the panel. */}
        <Stack
          direction="column"
          sx={{
            gap: 1,
            flexShrink: { md: 1 },
            minWidth: 0,
            width: { xs: "100%", md: "calc(100dvh - 4rem - 140px)" },
          }}
        >
          <PlayerRow
            username={usernameFor(topColor)}
            avatarKey={avatarKeyFor(topColor)}
            rating={ratingFor(topColor)}
            ratingChange={ratingChangeFor(topColor)}
            captured={capturedFor(topColor)}
            exhausted={exhaustedFor(topColor)}
            isHpVariant={isHpVariant}
            elixir={elixirFor(topColor)}
            advantage={advantageFor(topColor)}
            clockMs={clockMsFor(topColor)}
            color={topColor}
            toMove={state.sideToMove === topColor && !over}
            clockRunning={state.sideToMove === topColor && !over && started}
          />

          <Box sx={{ position: "relative", width: "100%" }}>
            <Board
              position={displayedPlacement}
              pieces={board}
              orientation={orientation}
              maxSquareSize={160}
              hintMove={
                hintMove ? { from: hintMove.from, to: hintMove.to ?? hintMove.from } : null
              }
              selectedSquare={selected}
              moveTargets={moveTargets}
              elixirTargeting={elixirTargeting}
              boardEffects={boardEffectsForBoard}
              checkSquare={checkSquare}
              lastMove={lastMove}
              outcomeAccent={boardAccent}
              onSquareClick={handleSquareClick}
              canDragFrom={(file, rank) =>
                isMyTurn &&
                atLive &&
                // Still picking an armed item's targets: clicks (not drags) are
                // the only accepted input until it's ready — see handleSquareClick.
                !(armedItem && armedTargets.length < armedItem.targetCount) &&
                board.some((p) => p.file === file && p.rank === rank && p.color === myColor)
              }
            />
            {pendingPromotion && (
              <PromotionPicker
                color={pendingPromotion.color}
                options={pendingPromotion.options}
                onSelect={choosePromotion}
                onCancel={() => setPendingPromotion(null)}
              />
            )}
            <WinConfetti celebrate={celebrate} />
          </Box>

          <PlayerRow
            username={usernameFor(bottomColor)}
            avatarKey={avatarKeyFor(bottomColor)}
            rating={ratingFor(bottomColor)}
            ratingChange={ratingChangeFor(bottomColor)}
            captured={capturedFor(bottomColor)}
            exhausted={exhaustedFor(bottomColor)}
            isHpVariant={isHpVariant}
            elixir={elixirFor(bottomColor)}
            advantage={advantageFor(bottomColor)}
            clockMs={clockMsFor(bottomColor)}
            color={bottomColor}
            toMove={state.sideToMove === bottomColor && !over}
            clockRunning={state.sideToMove === bottomColor && !over && started}
          />
        </Stack>

        <Stack
          direction="column"
          sx={{
            position: "relative",
            flexShrink: 0,
            width: { xs: "100%", md: 320 },
            gap: 2,
            height: { md: "100%" },
            minHeight: 0,
          }}
        >
          <Box sx={{ position: "relative" }}>
            <GamePanel inset={2} surface={SURFACE_BLACK} sx={{ borderRadius: 0, textAlign: "center" }}>
              <StatusLine state={state} myColor={myColor} isMyTurn={isMyTurn} />
            </GamePanel>
            {/* Reopens the same walkthrough the first-visit auto-show uses —
                see HpOnboardingWizard and the effect above that triggers it. */}
            {isHpVariant && (
              <IconButton
                aria-label="How to play"
                onClick={() => setOnboardingOpen(true)}
                size="small"
                sx={{
                  position: "absolute",
                  top: 4,
                  right: 4,
                  padding: 0.5,
                  color: TEXT_MUTED,
                  "&:hover": { color: TEXT_PRIMARY },
                }}
              >
                <Icon name="help" fontSize="small" />
              </IconButton>
            )}
          </Box>

          <GameMovesPanel
            moves={state.moves}
            viewedPly={viewedPly}
            onSelect={setViewedPly}
            standard={state.gameDefinitionId === "standard"}
          />

          {isHpVariant && !over && myColor && (
            <ElixirStore
              balance={elixirFor(myColor)}
              disabled={!isMyTurn}
              armed={armedItem}
              armedTargetsPicked={armedTargets.length}
              isItemUnavailable={isElixirItemUnavailable}
              onArm={handleArmItem}
              onCancelArm={clearArmed}
            />
          )}

          {!over && myColor && (
            <GameControls
              versusBot={versusBot}
              onHint={() =>
                hint.mutate(undefined, {
                  onSuccess: (revealed) =>
                    setHintMove({
                      from: parseSquare(revealed.fromSquare),
                      to: revealed.toSquare ? parseSquare(revealed.toSquare) : null,
                    }),
                })
              }
              hintPending={hint.isPending}
              // Past the per-game cap hints are free, so an empty balance stops
              // being a reason to block: only a BILLABLE hint needs funds. Being
              // broke greys the button rather than failing the click, and the
              // price on it explains why.
              hintPriced={gameHintWillCharge(state.hintsUsed)}
              hintDisabled={
                !isMyTurn ||
                (gameHintWillCharge(state.hintsUsed) && (gemBalance?.balance ?? 0) < HINT_PER_LEVEL)
              }
              hintLevel={hintMove ? (hintMove.to ? 2 : 1) : 0}
              drawOfferedToMe={!!state.drawOfferBy && state.drawOfferBy !== myColor}
              drawOfferedByMe={state.drawOfferBy === myColor}
              onOfferDraw={() => offerDraw.mutate()}
              onAcceptDraw={() => acceptDraw.mutate()}
              onDeclineDraw={() => declineDraw.mutate()}
              onResign={() => setResignOpen(true)}
              onUndo={() => undo.mutate()}
              undoPending={undo.isPending}
              // Mirrors the server's own gate (LiveGameService.undo): only once
              // it's my turn again, and only after the bot has actually replied
              // to something — the bot's own opening move alone isn't undoable.
              undoDisabled={!isMyTurn || state.moves.length < 2}
              armed={!!armedItem}
            />
          )}
          {over && (
            <Box sx={{ position: "relative", width: "300px", mx: "auto" }}>
              <Box
                component="img"
                src={ScrollImage}
                alt=""
                sx={{
                  width: "300px",
                  height: "auto",
                  objectFit: "contain",
                  display: "block",
                }}
              />
              {/* Proclamation over the parchment: below the emblem, above the
                  bottom roller. Inked brown with a faint emboss for legibility. */}
              {(() => {
                const { headline, sub } = scrollResult(state);
                return (
                  <Box
                    sx={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: "30%",
                      bottom: "14%",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 0.75,
                      px: 3,
                      textAlign: "center",
                    }}
                  >
                    <Typography
                      sx={{
                        fontWeight: 800,
                        letterSpacing: "0.04em",
                        lineHeight: 1.05,
                        color: "#4a3113",
                        // Long headlines ("KING EXHAUSTED!") get a smaller size so
                        // they wrap/fit within the scroll's fixed proclamation band
                        // instead of overflowing it — short ones are unaffected.
                        fontSize: headline.length > 11 ? "1.15rem" : "1.5rem",
                        textShadow: "0 1px 0 rgba(255,255,255,0.35)",
                      }}
                    >
                      {headline}
                    </Typography>
                    {sub && (
                      <Typography
                        sx={{
                          fontWeight: 700,
                          letterSpacing: "0.1em",
                          lineHeight: 1.15,
                          color: "#6b4a1e",
                          fontSize: "0.85rem",
                          textShadow: "0 1px 0 rgba(255,255,255,0.3)",
                        }}
                      >
                        {sub}
                      </Typography>
                    )}
                    {/* Crest: the winner (or both players on a draw), with the
                        settled rating + delta for rated games. */}
                    {(() => {
                      const winnerColor: PieceColor | null =
                        state.winnerUsername === state.whiteUsername
                          ? "white"
                          : state.winnerUsername === state.blackUsername
                            ? "black"
                            : null;
                      const crest = (c: PieceColor, size: number) => {
                        const change = ratingChangeFor(c);
                        const crestTitle = titleFor(c);
                        return (
                          <Stack sx={{ alignItems: "center", gap: 0.25 }}>
                            {crestTitle ? (
                              // Full Title frame. `size` is the face; FramedAvatar's
                              // size is the whole medallion footprint (face = HOLE_RATIO
                              // of it), so scale up so the face matches the other crests.
                              <FramedAvatar
                                username={usernameFor(c)}
                                avatarKey={avatarKeyFor(c)}
                                title={crestTitle}
                                size={Math.round(size / 0.476)}
                                glow
                              />
                            ) : (
                              // Defensive: no Title (shouldn't happen once over) → gilt rim.
                              <PlayerAvatar username={usernameFor(c)} avatarKey={avatarKeyFor(c)} size={size} rim />
                            )}
                            <Typography
                              sx={{ fontWeight: 700, color: "#4a3113", fontSize: "1rem", lineHeight: 1.25 }}
                            >
                              {usernameFor(c)}
                            </Typography>
                            {change != null && (
                              <Typography
                                sx={{ fontSize: "0.9rem", color: "#6b4a1e", fontVariantNumeric: "tabular-nums" }}
                              >
                                {ratingFor(c)}{" "}
                                <Box
                                  component="span"
                                  sx={{ fontWeight: 700, color: change >= 0 ? "#2e7d32" : "#a12a2a" }}
                                >
                                  {change >= 0 ? `+${change}` : change}
                                </Box>
                              </Typography>
                            )}
                          </Stack>
                        );
                      };
                      // The viewer's OWN XP (whatever the crest depicts) — quiet, and
                      // clearly theirs, so a loser sees their real +40 rather than the
                      // winner's number.
                      const myAward = myColor ? xpAwardFor(myColor) : null;
                      return (
                        <>
                          {winnerColor ? (
                            <Box sx={{ mt: 0.5 }}>{crest(winnerColor, 56)}</Box>
                          ) : (
                            <Stack direction="row" sx={{ gap: 2, mt: 0.5 }}>
                              {crest("white", 38)}
                              {crest("black", 38)}
                            </Stack>
                          )}
                          {myAward && myAward.amount > 0 && (
                            <Typography
                              sx={{
                                mt: 0.75,
                                fontSize: "0.78rem",
                                fontWeight: 600,
                                color: "#6b4a1e",
                                opacity: 0,
                                // Fades in a beat after the crest so it isn't lost in the reveal.
                                "@keyframes xpQuietIn": {
                                  from: { opacity: 0, transform: "translateY(3px)" },
                                  to: { opacity: 0.9, transform: "translateY(0)" },
                                },
                                animation: "xpQuietIn 0.5s ease-out 0.7s forwards",
                              }}
                            >
                              You earned +{myAward.amount} XP
                            </Typography>
                          )}
                        </>
                      );
                    })()}
                  </Box>
                );
              })()}
            </Box>
          )}
          {over && (opponent || versusBot) && (
            <Box sx={{ textAlign: "center", width: "100%" }}>
              {/* The one primary on this screen, and only once the game is
                  over — playing again is the forward action from a finished
                  board. Natural width now: the 150px it used to be carried the
                  presence a flat fill needed, which the plaque supplies.

                  Against a bot there is nothing to negotiate, so this starts the
                  next game outright instead of reopening the start dialog: same
                  opponent, same variant, same clock, same colours. */}
              <GameButton
                id="rematch"
                variant="primary"
                disabled={rematchBot.isPending}
                onClick={() => {
                  if (versusBot) {
                    rematchBot.mutate(state.id, {
                      onSuccess: (next) => navigate(`/game/${next.id}`),
                    });
                    return;
                  }
                  setRematchOpen(true);
                }}
              >
                {rematchBot.isPending ? "Starting…" : "Rematch"}
              </GameButton>
              {rematchBot.isError && (
                <Typography sx={{ mt: 0.75, fontSize: "0.8rem", color: COLOR_ERROR }}>
                  {rematchBot.error instanceof ApiError && rematchBot.error.detail
                    ? rematchBot.error.detail
                    : "Could not start a rematch."}
                </Typography>
              )}
            </Box>
          )}

          {/* Piece stat card: a sibling of the panels above, positioned OUT of
              their flow (absolute) so opening/closing it never reflows the
              move list / Elixir Shop / controls, and vertically centered in
              the sidebar's own box — never the board. See
              prototypes/piece-hover-info.html for the interaction this backs. */}
          {showPieceStatCard && selectedPiece && (
            <>
              <Box
                onClick={() => setSelected(null)}
                sx={{
                  position: "absolute",
                  inset: 0,
                  background: "rgba(0,0,0,.55)",
                  zIndex: 29,
                }}
              />
              <Box
                sx={{
                  position: "absolute",
                  top: "50%",
                  left: 0,
                  right: 0,
                  transform: "translateY(-50%)",
                  zIndex: 30,
                }}
              >
                <PieceStatCard piece={selectedPiece} onClose={() => setSelected(null)} />
              </Box>
            </>
          )}
        </Stack>
      </Stack>

      <ConfirmDialog
        open={resignOpen}
        title="Resign this game?"
        message="Your opponent will be awarded the win."
        confirmLabel="Resign"
        // Not "Cancel". ConfirmDialog gives the primary to the SAFE action, so
        // this is the gilt button — and a dismissal word carrying the emphasis
        // reads as "the attractive option is: stop". "Keep Playing" describes
        // what pressing it gets you, which is the reason it holds the primary,
        // and it pairs as a verb against "Resign" rather than a verb against a
        // null.
        cancelLabel="Keep Playing"
        emblem={ResignEmblem}
        onConfirm={() => {
          resign.mutate();
          setResignOpen(false);
        }}
        onCancel={() => setResignOpen(false)}
      />

      <HpOnboardingWizard
        open={onboardingOpen}
        onClose={() => {
          setOnboardingOpen(false);
          markOnboardingSeen();
        }}
      />

      {/* Rematch: re-challenge the opponent, reusing the start-game flow (timer /
          rated / color), pre-targeted to them. */}
      <StartGameDialog
        open={rematchOpen}
        onClose={() => setRematchOpen(false)}
        opponentType={OpponentType.HUMAN}
        presetFriend={opponent}
        presetGameType={state.gameDefinitionId}
      />
    </section>
  );
}

function PlayerRow({
  username,
  avatarKey,
  rating,
  ratingChange,
  captured,
  exhausted,
  isHpVariant,
  elixir,
  advantage,
  clockMs,
  color,
  toMove,
  clockRunning,
}: {
  username: string;
  avatarKey: string | null;
  rating: number;
  /** Signed rating delta from this game; null while active / casual. */
  ratingChange: number | null;
  /** Codes of the opponent's pieces this player has genuinely captured. */
  captured: string[];
  /** Codes of this side's OWN pieces lost to their own HP exhaustion. */
  exhausted: string[];
  /**
   * Whether HP exists in this game at all — gates the "Captured"/"Exhausted"
   * captions and the exhausted slot entirely. A non-HP game has no exhausted
   * category to disambiguate from, so none of that renders there; it isn't
   * just hidden when empty, it's structurally absent.
   */
  isHpVariant: boolean;
  /** This side's current elixir balance. Rendered only when isHpVariant. */
  elixir: number;
  /** Net material for this side; a positive value shows as a "+N" badge. */
  advantage: number;
  /** Remaining clock in ms, or null if untimed. */
  clockMs: number | null;
  color: PieceColor;
  toMove: boolean;
  /** Whether this clock is actively counting down (turn + game in motion). */
  clockRunning: boolean;
}) {
  const opponentColor: PieceColor = color === "white" ? "black" : "white";
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: "center",
        justifyContent: "space-between",
        gap: 1.5,
        p: 1,
        borderRadius: "12px",
        backgroundColor: SURFACE_BLACK,
        border: `1px solid ${toMove ? ACCENT_BRIGHT : SURFACE_BORDER}`,
      }}
    >
      {/* Left zone: avatar/name/rating/delta block, PLUS elixir (HP games only)
          20px to the right of that WHOLE block — its own non-space-between
          Stack so that 20px is measured from the block's actual end, not
          stretched apart by this row's own space-between. */}
      <Stack direction="row" sx={{ alignItems: "center" }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1, minWidth: 0 }}>
          <PlayerBadge username={username} avatarKey={avatarKey} rating={rating} size={40} rim sx={{ minWidth: 0 }} />
          {ratingChange != null && (
            <Typography
              sx={{
                flexShrink: 0,
                fontWeight: 700,
                fontSize: "0.85rem",
                fontVariantNumeric: "tabular-nums",
                color: ratingChange >= 0 ? COLOR_SUCCESS : COLOR_ERROR,
              }}
            >
              {ratingChange >= 0 ? `+${ratingChange}` : ratingChange}
            </Typography>
          )}
        </Stack>
        {isHpVariant && (
          <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, ml: "20px", flexShrink: 0 }}>
            <SmallIcon name="elixir" size={24} />
            <Typography
              sx={{
                fontFamily: FONT.numeric,
                fontWeight: 700,
                fontSize: "0.85rem",
                fontVariantNumeric: "tabular-nums",
                color: ELIXIR.text,
              }}
            >
              {elixir}
            </Typography>
          </Stack>
        )}
      </Stack>

      {/* Right: captured (+ exhausted, HP games only) pinned next to the clock. */}
      <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, flexShrink: 0 }}>
        <PieceGroup
          codes={captured}
          color={opponentColor}
          advantage={advantage}
          label={isHpVariant ? "Captured" : undefined}
        />
        {isHpVariant && captured.length > 0 && exhausted.length > 0 && <TrayDivider />}
        {isHpVariant && <PieceGroup codes={exhausted} color={color} label="Exhausted" />}
        {clockMs !== null && <Clock ms={clockMs} running={clockRunning} color={color} active={toMove} />}
      </Stack>
    </Stack>
  );
}

// mm:ss, switching to tenths of a second under 10s.
function formatClock(ms: number): string {
  const total = Math.max(0, ms);
  const seconds = total / 1000;
  if (seconds < 10) return seconds.toFixed(1);
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/**
 * A player's clock. `ms` is the remaining time as of the last server state;
 * when `running` it ticks down locally from receipt. Untimed games don't render
 * this at all (see the `clockMs !== null` guard at the call site).
 */
function Clock({
  ms,
  running,
  color,
  active,
}: {
  ms: number;
  running: boolean;
  color: PieceColor;
  active: boolean;
}) {
  const isWhite = color === "white";
  const [display, setDisplay] = useState(ms);

  useEffect(() => {
    setDisplay(ms);
    if (!running) return;
    const start = performance.now();
    const from = ms;
    const id = setInterval(() => setDisplay(Math.max(0, from - (performance.now() - start))), 100);
    return () => clearInterval(id);
  }, [ms, running]);

  return (
    <Box
      sx={{
        flexShrink: 0,
        px: 1.5,
        py: 0.5,
        borderRadius: "8px",
        // White/black clock face indicates which side the player is.
        backgroundColor: isWhite ? "#ececec" : "#161616",
        border: `1px solid ${active ? ACCENT_BRIGHT : isWhite ? "#c9c9c9" : "#3a3a3f"}`,
      }}
    >
      <Typography
        sx={{
          fontFamily: "monospace",
          fontSize: "1.15rem",
          fontWeight: 700,
          letterSpacing: "0.06em",
          color: isWhite ? "#161616" : "#ececec",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {formatClock(display)}
      </Typography>
    </Box>
  );
}

/**
 * In-game actions: offer a draw or resign. When the opponent has an outstanding
 * offer, the draw control becomes an Accept/Decline pair instead.
 *
 * <p>Against a bot the draw control is replaced by Hint. A bot has nobody to
 * answer an offer — the server rejects one outright — while a hint is the thing
 * that only makes sense when you're playing alone.
 */
function GameControls({
  versusBot,
  onHint,
  hintPending,
  hintDisabled,
  hintPriced,
  hintLevel,
  drawOfferedToMe,
  drawOfferedByMe,
  onOfferDraw,
  onAcceptDraw,
  onDeclineDraw,
  onResign,
  onUndo,
  undoPending,
  undoDisabled,
  armed,
}: {
  versusBot: boolean;
  onHint: () => void;
  hintPending: boolean;
  hintDisabled: boolean;
  hintPriced: boolean;
  hintLevel: number;
  drawOfferedToMe: boolean;
  drawOfferedByMe: boolean;
  onOfferDraw: () => void;
  onAcceptDraw: () => void;
  onDeclineDraw: () => void;
  onResign: () => void;
  onUndo: () => void;
  undoPending: boolean;
  undoDisabled: boolean;
  /** An elixir item is armed — only the board and its own Cancel are live. */
  armed?: boolean;
}) {
  // Sound is the one channel that costs no gaze, which is the whole problem
  // here — the player is looking at the board, not at this panel.
  //
  // Fires on the transition INTO the offer, so a re-broadcast of the same
  // standing offer stays silent (offerDraw is idempotent server-side and
  // re-sends on every call). The ref starts false so arriving into a game that
  // already has an offer standing — a refresh mid-game — still announces it.
  const { play } = useSound();
  const wasOffered = useRef(false);
  useEffect(() => {
    if (drawOfferedToMe && !wasOffered.current) play("drawOffer");
    wasOffered.current = drawOfferedToMe;
  }, [drawOfferedToMe, play]);

  // A bot never offers a draw (the server refuses one in either direction), so
  // this prompt can't legitimately appear — but if some stale state ever said so,
  // showing an offer with nobody behind it would be worse than ignoring it.
  if (drawOfferedToMe && !versusBot) {
    return (
      <Stack
        direction="column"
        sx={{
          gap: 1,
          p: 1.25,
          borderRadius: `${RADIUS.md}px`,
          border: `${BORDER_WIDTH}px solid ${ACCENT_PRIMARY}`,
          backgroundColor: "rgba(201, 162, 39, 0.10)",
          // Entrance, then two slow pulses. This is the part that was missing:
          // the offer used to arrive as a silent text swap in a side panel, and
          // peripheral vision responds to MOTION ONSET, not to static text
          // appearing outside the fovea. A player looking at the board could
          // not see it.
          "@keyframes drawOfferIn": {
            from: { opacity: 0, transform: "translateY(6px)" },
            to: { opacity: 1, transform: "translateY(0)" },
          },
          "@keyframes drawOfferPulse": {
            "0%, 100%": { boxShadow: "0 0 0 0 rgba(201, 162, 39, 0)" },
            "35%": { boxShadow: "0 0 0 4px rgba(201, 162, 39, 0.28)" },
          },
          animation: "drawOfferIn 220ms ease-out, drawOfferPulse 1100ms ease-out 180ms 2",
          // The gilt, the sound and the copy still do their job without it.
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      >
        <Typography sx={{ color: ACCENT_BRIGHT, fontSize: "0.9rem", fontWeight: 600, textAlign: "center" }}>
          Your opponent offers a draw
        </Typography>
        {/* Accept takes the primary as the affirmative answer to a direct
            question. Declining is not destructive — and it is not even
            required: the server treats your next move as an implicit decline
            (LiveGameService.applyMove), which is exactly why this prompt can
            sit here quietly instead of blocking the board with a modal. */}
        <Stack direction="row" sx={{ gap: 1 }}>
          <GameButton id="accept-draw" variant="primary" onClick={onAcceptDraw} sx={{ flex: 1 }}>
            Accept
          </GameButton>
          <GameButton id="decline-draw" variant="secondary" onClick={onDeclineDraw} sx={{ flex: 1 }}>
            Decline
          </GameButton>
        </Stack>
      </Stack>
    );
  }
  return (
    <Stack direction="row" sx={{ gap: 1 }}>
      {/* Both secondary: during play the board is where the game happens, so
          neither of these is the thing the player came to do.

          flex:1 shares the row, but the two do not end up equal — "Draw
          offered" is 148px against Resign's 85px, and with nowrap in force each
          keeps its own label's width and splits only the slack. Equal halves
          would put "Draw offered" on two lines in this 320px panel. */}
      {versusBot ? (
        // Takes the draw control's slot rather than being added beside it: a
        // draw offer is meaningless against a bot, and a hint only makes sense
        // when there is no opponent to be unfair to. Disabled until the hint
        // itself is built — it will spend a gem, so it needs that flow first.
        <GameButton
          id="hint"
          variant="secondary"
          onClick={onHint}
          disabled={hintDisabled || hintPending || hintLevel >= 2 || armed}
          sx={{ flex: 1 }}
        >
          {hintLevel >= 2 ? "Hint shown" : hintPending ? "…" : hintLevel === 1 ? "Hint: Move" : "Hint"}
          {/* Only while it will actually bill: past the game's charged levels
              hints are free, and showing a price then would be a lie. */}
          {hintLevel < 2 && hintPriced && <GemCost amount={HINT_PER_LEVEL} />}
        </GameButton>
      ) : (
        <GameButton
          id="offer-draw"
          variant="secondary"
          disabled={drawOfferedByMe || armed}
          onClick={onOfferDraw}
          sx={{ flex: 1 }}
        >
          {drawOfferedByMe ? "Draw offered" : "Offer draw"}
        </GameButton>
      )}
      {/* Only against a bot, and only once it's my turn again — see the
          server's own gate in LiveGameService.undo. A human opponent has
          nothing analogous: taking back a move against a person needs their
          agreement, which is a different feature from this one. */}
      {versusBot && (
        <GameButton
          id="undo"
          variant="secondary"
          onClick={onUndo}
          disabled={undoDisabled || undoPending || armed}
          sx={{ flex: 1 }}
        >
          {undoPending ? "…" : "Undo"}
        </GameButton>
      )}
      {/* Danger tints the label only, and it is secondary because it has to be:
          no red clears AA on the gilt fill. The real guard is the confirmation
          this opens, where Cancel holds the primary. */}
      <GameButton id="resign" variant="secondary" danger onClick={onResign} disabled={armed} sx={{ flex: 1 }}>
        Resign
      </GameButton>
    </Stack>
  );
}

// Human-readable "how it ended" line, from the server's endReason. Falls back to
// the engine outcome for older games settled before endReason was recorded.
function endReasonDetail(
  reason: import("../api/games").GameState["endReason"],
  isDraw: boolean,
  outcome: import("../api/games").GameState["outcome"],
): string | null {
  switch (reason) {
    case "CHECKMATE":
      return "by checkmate";
    case "RESIGNATION":
      return "by resignation";
    case "TIMEOUT":
      return isDraw ? "by timeout" : "on time";
    case "STALEMATE":
      return "by stalemate";
    case "AGREEMENT":
      return "by agreement";
    case "INSUFFICIENT_MATERIAL":
      return "by insufficient material";
    case "THREEFOLD_REPETITION":
      return "by threefold repetition";
    case "KING_EXHAUSTED":
      return "by king exhaustion";
    default:
      return outcome === "CHECKMATE" ? "by checkmate" : null;
  }
}

function StatusLine({
  state,
  myColor,
  isMyTurn,
}: {
  state: import("../api/games").GameState;
  myColor: PieceColor | null;
  isMyTurn: boolean;
}) {
  if (state.status !== "ACTIVE") {
    const isDraw = state.result === "1/2-1/2";
    let text: string;
    // Color the result from the viewer's perspective, matching the board frame /
    // history accents: green win, warm-red loss, slate draw. Spectator / unresolved
    // lines stay neutral.
    let color: string = TEXT_PRIMARY;
    if (isDraw) {
      text = "Draw";
      color = COLOR_DRAW;
    } else if (state.winnerUsername && myColor) {
      const iWon = state.winnerUsername === (myColor === "white" ? state.whiteUsername : state.blackUsername);
      text = iWon ? "You won" : "You lost";
      color = iWon ? COLOR_SUCCESS : COLOR_ERROR;
    } else {
      text = state.winnerUsername ? `${state.winnerUsername} won` : "Game over";
    }
    const detail = endReasonDetail(state.endReason, isDraw, state.outcome);
    return (
      <Stack sx={{ gap: 0.5 }}>
        <Typography variant="h6" sx={{ color, fontWeight: 700 }}>
          {text}
        </Typography>
        {detail && (
          <Typography variant="body2" sx={{ color: TEXT_SECONDARY }}>
            {detail}
          </Typography>
        )}
      </Stack>
    );
  }

  const check = state.outcome === "CHECK";
  return (
    <Typography sx={{ color: check ? COLOR_ERROR : TEXT_SECONDARY, fontWeight: check ? 700 : 500 }}>
      {isMyTurn ? "Your move" : "Waiting for opponent"}
      {check ? " · Check!" : ""}
    </Typography>
  );
}
