import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, CircularProgress, Stack, Typography } from "@mui/material";
import { Link as RouterLink, Navigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import { AcademyBreadcrumbs } from "../components/AcademyBreadcrumbs";
import { AcademyPuzzleReview } from "../components/AcademyPuzzleReview";
import { AcademyReportCard } from "../components/AcademyReportCard";
import { Board } from "../board/Board";
import { parsePlacement, type PlacedPiece } from "../board/fen";
import type { MoveRecord } from "../board/history";
import {
  applyMove,
  checkedKingSquare,
  generateCastling,
  generateEnPassant,
  generateMoves,
  legalMoves,
  type MoveTarget,
} from "../board/moves";
import {
  PROMO_CHAR,
  PROMO_OPTIONS,
  applyUci,
  lastMoveOf,
  squareToUci,
  uciFrom,
  uciTo,
  type Square,
} from "../board/uci";
import { DifficultyLevel } from "../components/DifficultyLevel";
import { GameButton } from "../components/GameButton";
import { GemCost } from "../components/GemCost";
import { HINT_PER_LEVEL } from "../gems/prices";
import { useGems, useInvalidateGems } from "../hooks/useGems";
import { GamePanel } from "../components/GamePanel";
import { PromotionPicker } from "../components/PromotionPicker";
import { PuzzleSessionStatus } from "../components/PuzzleSessionStatus";
import SmallDivider from "../assets/images/small-divider.webp";
import { useAuth } from "../auth/AuthContext";
import { useGameCatalog } from "../data/GameCatalogContext";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import type { PieceDefinition } from "../data/types";
import {
  academyKeys,
  useAcademyHint,
  useAcademySessionById,
  useActiveAcademySession,
  useSkipAcademyPuzzle,
  useStartAcademySession,
  useSubmitAcademyMove,
} from "../hooks/useAcademy";
import { ONCE_FLAGS, useOnceFlag } from "../hooks/useOnceFlag";
import { rankingKeys } from "../hooks/useRankings";
import { PuzzleRatingCostDialog } from "../components/PuzzleRatingCostDialog";
import { ACADEMY_PATH, enterLabel, hallForPhase } from "../data/academyHalls";
import type {
  AcademyMoveResult,
  AcademyPuzzleOutcome,
  AcademyReportCard as ReportCardData,
  AcademySession,
  AcademySessionPuzzle,
} from "../api/academy";
import {
  ACCENT_BRIGHT,
  COLOR_ERROR,
  COLOR_SUCCESS,
  FONT,
  SURFACE_800,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

/** Board plus a side panel. Matches the halls, so the Academy pages share one width. */
const PAGE_MAX_WIDTH = 1000;

/**
 * Board geometry.
 *
 * SQUARE_SIZE is Board's own maximum, so the session board is as large as the component
 * will draw. BOARD_WIDTH must be given to the WRAPPER explicitly: Board is `width: 100%`
 * capped by `maxSquareSize * 8 + framePad * 2`, and its cells are percentage-sized, so
 * inside an auto-width flex item it has no intrinsic width to resolve against and
 * collapses to a fraction of its intended size. The 32 is Board's default 16px stone
 * frame on each side.
 */
const SQUARE_SIZE = 80;
const BOARD_WIDTH = SQUARE_SIZE * 8 + 32;

/** Keeps the side panel readable once it is beside a 672px board. */
const PANEL_MIN_WIDTH = 260;

/**
 * The divider art is 218px wide, so it is capped there rather than stretched: an ornament scaled
 * past its native width goes soft, and its filigree is the first thing to blur.
 */
const DIVIDER_MAX_WIDTH = 218;

/**
 * Height held for the goal/feedback slot, so swapping one for the other cannot nudge the board.
 *
 * Sized for the GOAL, the taller of the two at a label plus a line of text; a verdict is one line
 * and leaves a little slack.
 */
const MESSAGE_MIN_HEIGHT = 52;

/**
 * Beats between board changes, in ms.
 *
 * SETUP  — how long the pre-setup position is held before the opponent's move plays, so
 *          the player SEES the move that poses the problem rather than being dropped into
 *          a position. Matches the daily puzzle.
 * REVERT — how long a wrong move stays on the board before it is taken back. Long enough
 *          to see what was played and why it fails; short enough not to feel punitive.
 * REPLY  — before the opponent's answer to a correct move.
 * ADVANCE— after the last move of a puzzle, before the next one loads. Long, because the solved
 *          position is the answer the player just worked out and it is worth a beat to look at;
 *          the alternative is the board changing under them the instant they finish.
 * FINISH — the same beat at the END of the session, before the board is replaced by the report
 *          card. Longer still: that transition is much bigger than loading another puzzle, and
 *          without it the final position is on screen for only a few frames.
 */
const SETUP_MS = 550;
const REVERT_MS = 700;
const REPLY_MS = 450;
const ADVANCE_MS = 1200;
const FINISH_MS = 1800;

type Feedback = { text: string; tone: "good" | "bad" | "info" };

/**
 * Home squares that still hold castling rights, read from a FEN's rights field.
 *
 * A puzzle position is mid-game, so "has this king moved?" cannot be answered from a
 * move history the client does not have — but the FEN states it outright, which is what
 * the field is for. Returned as the square set `generateCastling` wants.
 *
 * If the king or rook moves DURING the puzzle line the rights here go stale, and that
 * is safe: generateCastling asks whether the king's CURRENT square is in this set, and a
 * king that has moved is no longer on its home square. (A rook that left and returned
 * would fool it — three moves of a line that is at most four, and it would only offer a
 * castle the server then rejects as wrong.)
 */
function castlingRights(fen: string): Set<string> {
  const field = fen.split(" ")[2] ?? "-";
  const squares = new Set<string>();
  if (field === "-") {
    return squares;
  }
  // e1 = (4,0), h1 = (7,0), a1 = (0,0); rank 7 for black.
  if (field.includes("K") || field.includes("Q")) squares.add("4,0");
  if (field.includes("k") || field.includes("q")) squares.add("4,7");
  if (field.includes("K")) squares.add("7,0");
  if (field.includes("Q")) squares.add("0,0");
  if (field.includes("k")) squares.add("7,7");
  if (field.includes("q")) squares.add("0,7");
  return squares;
}

/**
 * The last move, in the form generateEnPassant needs: it only inspects from/to/type/
 * colour, so the board and turn a real MoveRecord carries are irrelevant here.
 *
 * Tracked rather than read from the FEN's en-passant field, because a double pawn push
 * can happen INSIDE the puzzle line — the setup move especially — and the starting FEN
 * knows nothing about that.
 */
function recordOf(pieces: PlacedPiece[], uci: string): MoveRecord | undefined {
  const from = uciFrom(uci);
  const to = uciTo(uci);
  const mover = pieces.find((p) => p.file === from.file && p.rank === from.rank);
  return mover ? ({ from, to, color: mover.color, type: mover.type } as MoveRecord) : undefined;
}

/** What stays true for a whole session. See `shell`. */
type SessionShell = Pick<
  AcademySession,
  "sessionId" | "themeKey" | "themeLabel" | "phase" | "difficulty" | "difficultyLabel" | "size"
>;

/**
 * A training session: ten puzzles from one theme at one difficulty.
 *
 * Reached at {@code /puzzles/academy/session} — a URL with no session id, because the
 * server holds exactly ONE active session per player. That is what makes a refresh, a
 * bookmark and a second tab all resolve to the same place.
 *
 * HOW THE LOOP RUNS
 * -----------------
 * The session is fetched ONCE, and after that every advance comes out of a mutation
 * response: submitting a move returns the opponent's reply, or the next puzzle, or the
 * report card. So the ten puzzles cost one GET and one POST per move, and — more
 * importantly — the board is never rebuilt by a refetch landing mid-animation.
 *
 * That is why progress lives in local state rather than being read off the query. The
 * fetched session seeds it once, keyed on sessionId; a later refetch of the same session
 * must not clobber where the player has got to.
 *
 * MOVES ARE VALIDATED SERVER-SIDE, ALWAYS
 * ----------------------------------------
 * The client generates legal moves only to know what to highlight and what to let the
 * player drag. Whether a move is the SOLUTION is the server's answer alone — it never
 * sends the solution line, and reveals each opponent reply only after a correct move, so
 * an in-flight solver cannot read ahead. Every move therefore round-trips, and the
 * optimistic placement is taken back when the answer is "wrong".
 */
export default function AcademySessionPage() {
  // The route is wrapped in RequireAuth, so a session is guaranteed here.
  const { isAuthenticated } = useAuth();
  const { data: session, isLoading, isError, isFetching: sessionFetching } = useActiveAcademySession(isAuthenticated);
  const { definitions, loading: catalogLoading } = useGameCatalog();
  const queryClient = useQueryClient();

  const start = useStartAcademySession();
  const submit = useSubmitAcademyMove();
  const skip = useSkipAcademyPuzzle();
  const hint = useAcademyHint();
  const invalidateGems = useInvalidateGems();
  const { data: gems } = useGems(true);
  // Every enabled reveal in the Academy bills (its hint level is per puzzle and stops
  // at 2), so unlike the daily there is no free-hint case to exempt.
  const canAffordHint = (gems?.balance ?? 0) >= HINT_PER_LEVEL;

  // --- board state -----------------------------------------------------------------
  const [pieces, setPieces] = useState<PlacedPiece[]>([]);
  const [selected, setSelected] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square } | null>(null);
  /** Feeds en-passant generation; see recordOf. */
  const [lastRecord, setLastRecord] = useState<MoveRecord | undefined>(undefined);
  /** Home squares that still hold castling rights for THIS puzzle; see castlingRights. */
  const [rights, setRights] = useState<Set<string>>(() => new Set());
  const [hintLevel, setHintLevel] = useState(0);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; target: MoveTarget } | null>(null);
  // Blocks input: a request is out, a wrong move is being taken back, or the opponent
  // is moving. Without it a second click lands a move for a position the server has
  // already left.
  const [busy, setBusy] = useState(false);
  const [setupAnimating, setSetupAnimating] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  /**
   * Which action is waiting on the one-time rating-cost explainer, or null. Holds the action
   * rather than a plain boolean so the dialog's copy and confirm button match what was clicked.
   */
  const [pendingCostAction, setPendingCostAction] = useState<"hint" | "skip" | null>(null);
  const ratingCost = useOnceFlag(ONCE_FLAGS.puzzleRatingHintCost);

  // --- session progress ------------------------------------------------------------
  const [puzzle, setPuzzle] = useState<AcademySessionPuzzle | null>(null);
  const [ordinal, setOrdinal] = useState(1);
  const [wrongMoves, setWrongMoves] = useState(0);
  /**
   * Outcome per puzzle, indexed from 0 — what PuzzleSessionStatus draws.
   *
   * Kept locally and appended to as puzzles finish, seeded from `session.results` so a
   * RESUMED session shows what already happened. The move response does not restate the
   * finished puzzle's ordinal, so the position written to is taken from `ordinalRef`.
   */
  const [outcomes, setOutcomes] = useState<Array<AcademyPuzzleOutcome | null>>([]);
  const [report, setReport] = useState<ReportCardData | null>(null);
  /**
   * Ordinal being reviewed, or null when playing.
   *
   * Review is a VIEW, not a mode the session is in: the server still holds the same current
   * puzzle, and nothing here is sent anywhere. That is why it is one number of local state and
   * why leaving it needs no cleanup — the live board is rebuilt from `pieces`, which review never
   * touches.
   */
  const [reviewing, setReviewing] = useState<number | null>(null);
  /** Which session the state above belongs to, so a refetch cannot re-seed it. */
  const seeded = useRef<number | null>(null);
  /**
   * The session's unchanging facts, snapshotted at seed time.
   *
   * Held locally because the QUERY goes null the moment the session completes — the
   * server has no active session any more — while this page keeps rendering the result.
   * Reading the theme and difficulty off the query would blank the summary's heading on
   * the next refetch.
   */
  const [shell, setShell] = useState<SessionShell | null>(null);

  /**
   * The single pending board animation. Every scheduling site clears it first, so there is
   * never more than one.
   *
   * DELIBERATELY NOT CLEARED ON UNMOUNT, which is not the oversight it looks like.
   *
   * A mount-scoped `useEffect(() => () => clearTimeout(timer.current), [])` is the obvious
   * thing to write and it BROKE starting a session. Under StrictMode React mounts, tears
   * down, and mounts again: the seeding effect below ran on the first pass and scheduled
   * the setup animation, that cleanup then killed the timer, and the second pass returned
   * early because `seeded` is a ref and survives — leaving `busy` and `setupAnimating`
   * stuck true, so the board and both buttons were dead. Refreshing appeared to fix it
   * only because the query is still loading during the double-mount, so nothing gets
   * scheduled until after it settles.
   *
   * A timer that outlives the page instead calls setState on an unmounted component, which
   * React 18+ treats as a no-op, and holds a closure for at most 900ms.
   */
  const timer = useRef<number | undefined>(undefined);

  /**
   * Mirrors `pieces` for reads inside timers.
   *
   * The opponent's reply lands on a delay, by which point the `pieces` captured in the
   * closure is stale. A functional update fixes the board, but the en-passant record
   * needs the position BEFORE the reply — and deriving it inside the updater would mean
   * calling setState from a function React is free to run twice.
   */
  const piecesRef = useRef<PlacedPiece[]>(pieces);
  useEffect(() => {
    piecesRef.current = pieces;
  }, [pieces]);

  /**
   * Mirrors `ordinal` for the same reason: applyOutcome has to record WHICH puzzle just
   * finished, and taking it from state would put `ordinal` in that callback's deps —
   * rebuilding it on every advance, mid-animation.
   */
  const ordinalRef = useRef(ordinal);
  useEffect(() => {
    ordinalRef.current = ordinal;
  }, [ordinal]);

  // Standard piece movement rules, for generating the legal moves the board highlights.
  // Same derivation as the daily puzzle: the catalog keys pieces by display name.
  const standardDef = definitions.find((d) => d.id === "standard");
  const defs = useMemo(() => {
    const m = new Map<PieceType, PieceDefinition>();
    if (standardDef) {
      for (const d of standardDef.pieces) {
        m.set(d.name.toLowerCase() as PieceType, d);
      }
    }
    return m;
  }, [standardDef]);

  /**
   * Put a puzzle on the board.
   *
   * `animateSetup` replays the opponent's setup move for a puzzle not yet started. A
   * puzzle being RESUMED jumps straight to the current position instead: the setup
   * happened on a previous visit, and replaying it would look like a move being made now.
   */
  const loadPuzzle = useCallback((next: AcademySessionPuzzle, animateSetup: boolean) => {
    window.clearTimeout(timer.current);
    setSelected(null);
    setPendingPromotion(null);
    setHintMove(null);
    setHintLevel(next.hintLevel);
    setPuzzle(next);
    setOrdinal(next.ordinal);

    const start = parsePlacement(next.fen);
    setRights(castlingRights(next.fen));
    if (animateSetup) {
      setPieces(start);
      setLastMove(null);
      setLastRecord(undefined);
      setSetupAnimating(true);
      setBusy(true);
      timer.current = window.setTimeout(() => {
        setPieces(applyUci(start, next.setupMove));
        setLastMove(lastMoveOf(next.setupMove));
        setLastRecord(recordOf(start, next.setupMove));
        setSetupAnimating(false);
        setBusy(false);
      }, SETUP_MS);
    } else {
      // Replayed one at a time rather than with reduce, because the en-passant record
      // needs the position BEFORE each move to know what moved.
      const line = [next.setupMove, ...next.movesPlayed];
      let board = start;
      let record: MoveRecord | undefined;
      for (const uci of line) {
        record = recordOf(board, uci);
        board = applyUci(board, uci);
      }
      setPieces(board);
      setLastMove(lastMoveOf(line[line.length - 1]));
      setLastRecord(record);
      setSetupAnimating(false);
      setBusy(false);
    }
  }, []);

  // Seed from the fetch, once per session. `movesPlayed.length === 0` means the solver
  // has not answered yet, so the setup move is still worth showing being played.
  useEffect(() => {
    if (!session || !session.currentPuzzle || seeded.current === session.sessionId) {
      return;
    }
    seeded.current = session.sessionId;
    setShell({
      sessionId: session.sessionId,
      themeKey: session.themeKey,
      themeLabel: session.themeLabel,
      phase: session.phase,
      difficulty: session.difficulty,
      difficultyLabel: session.difficultyLabel,
      size: session.size,
    });
    setWrongMoves(session.currentPuzzle.wrongMoves);
    // Written by ordinal, not pushed, so finished puzzles keep their places regardless of
    // the order the server lists them in.
    const seededOutcomes: Array<AcademyPuzzleOutcome | null> = Array(session.size).fill(null);
    for (const r of session.results) {
      seededOutcomes[r.ordinal - 1] = r.outcome;
    }
    setOutcomes(seededOutcomes);
    setReviewing(null);
    setReport(null);
    setFeedback(null);
    loadPuzzle(session.currentPuzzle, session.currentPuzzle.movesPlayed.length === 0);
  }, [session, loadPuzzle]);

  // Fetched only once the session is over, and only for its per-puzzle rows — see
  // useAcademySessionById for why the deltas must not come from here.
  const { data: finished, isFetching: finishedFetching } = useAcademySessionById(
    report && shell ? shell.sessionId : null,
  );

  /**
   * The puzzle under review, from whichever response is authoritative.
   *
   * Mid-session that is the live `session` query; after completion the active endpoint answers
   * null and the finished session fetched by id takes over. Both carry `finishedPuzzles`, so the
   * same lookup serves review during play and review on the report card.
   */
  const reviewPuzzle = useMemo(() => {
    if (reviewing === null) {
      return null;
    }
    const pool = finished?.finishedPuzzles ?? session?.finishedPuzzles ?? [];
    return pool.find((p) => p.ordinal === reviewing) ?? null;
  }, [reviewing, finished, session]);

  /**
   * Opens a puzzle for review, refetching the session first if its board is not in hand.
   *
   * `session.finishedPuzzles` comes from the ONE fetch at the start, and the loop deliberately
   * never refetches — every advance rides on a mutation response, so a refetch cannot land
   * mid-animation. The cost is that a puzzle finished since then is not in that list, and without
   * this a click on step 2 would do nothing at all.
   *
   * Refetching here is safe precisely because it is lazy: it happens on a click, when nothing is
   * animating, and the seeding effect is guarded on sessionId so a fresh copy of the same session
   * cannot reset where the player is.
   */
  const openReview = useCallback(
    (target: number) => {
      setReviewing(target);
      const pool = finished?.finishedPuzzles ?? session?.finishedPuzzles ?? [];
      if (!pool.some((p) => p.ordinal === target)) {
        queryClient.invalidateQueries({ queryKey: academyKeys.activeSession });
      }
    },
    [finished, queryClient, session],
  );

  /**
   * Another session of the SAME theme at the SAME difficulty, from the report card.
   *
   * Nothing navigates: this page already is the session view, so the new session is seeded into the
   * active-session cache by the mutation and `report` is cleared. The seeding effect keys on
   * sessionId, so a new id re-seeds the board with puzzle 1 on its own — which is exactly the reset
   * that would otherwise have to be written by hand for every piece of local state.
   *
   * A 409 should be impossible here (the session just completed, so none is active), but it is
   * handled the same way the hall does: the player HAS a session, so drop the report and let the
   * refetched one take over rather than reporting a failure.
   */
  const trainAgain = useCallback(() => {
    if (!shell || start.isPending) {
      return;
    }
    start.mutate(
      { themeKey: shell.themeKey, difficulty: shell.difficulty },
      {
        onSuccess: () => {
          setReviewing(null);
          setReport(null);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) {
            queryClient.invalidateQueries({ queryKey: academyKeys.activeSession });
            setReviewing(null);
            setReport(null);
          }
        },
      },
    );
  }, [queryClient, shell, start]);

  const hall = hallForPhase(shell?.phase);
  // Hoisted: both the report card's button and the panel's use them.
  const backTo = hall ? `${ACADEMY_PATH}/${hall.slug}` : ACADEMY_PATH;
  const backLabel = hall ? enterLabel(hall.name).replace("Enter", "Back to") : "Back to Academy";
  const solverColor: PieceColor = puzzle?.solverColor ?? "white";
  const interactive = !!puzzle && !busy && !pendingPromotion && !setupAnimating && !report;

  const moveTargets = useMemo<MoveTarget[]>(() => {
    if (!selected || !interactive) {
      return [];
    }
    const piece = pieces.find((p) => p.file === selected.file && p.rank === selected.rank);
    if (!piece) {
      return [];
    }
    const def = defs.get(piece.type);
    // A pawn on its home rank may still double-step, and in an opening puzzle it often
    // must — this cannot be hard-coded false the way a one-move daily can.
    const homeRank = piece.color === "white" ? 1 : 6;
    const isInitial = piece.type === "pawn" ? piece.rank === homeRank : rights.has(`${piece.file},${piece.rank}`);
    const targets = generateMoves(pieces, piece, defs, isInitial);

    // CASTLING AND EN PASSANT ARE GENERATED HERE, unlike on the daily puzzle, which
    // documents that its featured themes never need them. The Academy's 28 opening
    // families make both reachable as solutions, and a move the board will not offer is
    // a puzzle the player cannot solve.
    if (def?.enPassant) {
      targets.push(...generateEnPassant(pieces, piece, lastRecord));
    }
    if (piece.type === "king" && standardDef?.castling) {
      targets.push(...generateCastling(pieces, piece, standardDef.castling, (f, r) => rights.has(`${f},${r}`)));
    }
    return legalMoves(pieces, { file: piece.file, rank: piece.rank }, targets, defs);
  }, [selected, pieces, defs, interactive, lastRecord, rights, standardDef]);

  // See checkedKingSquare — the opponent's king is flagged first, which is what a mate wants.
  const checkSquare = useMemo(() => checkedKingSquare(pieces, solverColor, defs), [pieces, solverColor, defs]);

  /**
   * Applies whatever a move or skip produced.
   *
   * Shared by both because the server answers them with the same record: a finished
   * puzzle either hands back the next one or ends the session, and skipping is just a
   * puzzle finishing at zero.
   */
  const applyOutcome = useCallback(
    (res: AcademyMoveResult, solvedThis: boolean) => {
      // No separate solved counter: writing the outcome below is what increments it, since
      // PuzzleSessionStatus and the panel both count from `outcomes`.
      const finished = ordinalRef.current;
      setOutcomes((prev) => {
        const next = [...prev];
        next[finished - 1] = solvedThis ? "SOLVED" : "SKIPPED";
        return next;
      });
      if (res.sessionComplete && res.reportCard) {
        const card = res.reportCard;
        // Held for a beat, so the final solved position is seen before the board gives way to
        // the report card. `busy` stays true throughout: there is nothing left to play, and the
        // board must not accept a move in the gap.
        timer.current = window.setTimeout(() => {
          setReport(card);
          setBusy(false);
        }, FINISH_MS);
        // The one invalidation in the loop: mastery has moved, so the halls and the dashboard
        // are now wrong. Fired immediately rather than alongside the card — it refetches in the
        // background and has nothing to do with what is on screen. The active session is gone
        // too, but this page keeps rendering from `report`, so it must not be told until the
        // player leaves.
        queryClient.invalidateQueries({ queryKey: academyKeys.overview });
        // The session also moved the puzzle rating, which the leaderboard shows. Same reasoning:
        // stale elsewhere, irrelevant to what's on screen, so refetch in the background.
        queryClient.invalidateQueries({ queryKey: rankingKeys.all });
        return;
      }
      if (res.nextPuzzle) {
        const next = res.nextPuzzle;
        timer.current = window.setTimeout(() => {
          setWrongMoves(next.wrongMoves);
          setFeedback(null);
          loadPuzzle(next, true);
        }, ADVANCE_MS);
        return;
      }
      // Neither a next puzzle nor a report card: the server has nothing more to give,
      // which should not happen. Fall back to refetching rather than sitting locked.
      setBusy(false);
      queryClient.invalidateQueries({ queryKey: academyKeys.activeSession });
    },
    [loadPuzzle, queryClient],
  );

  const commitMove = useCallback(
    (from: Square, target: MoveTarget, promotion?: PieceType) => {
      const uci = squareToUci(from) + squareToUci(target) + (promotion ? (PROMO_CHAR[promotion] ?? "") : "");
      // Snapshotted for the take-back. A wrong move is SHOWN before it is undone —
      // seeing what you played is most of the feedback.
      const snapshot = pieces;
      const snapshotLast = lastMove;
      const snapshotRecord = lastRecord;

      const mover = pieces.find((p) => p.file === from.file && p.rank === from.rank);
      setPieces(applyMove(pieces, from, target, promotion).pieces);
      setLastMove({ from, to: { file: target.file, rank: target.rank } });
      if (mover) {
        setLastRecord({
          from,
          to: { file: target.file, rank: target.rank },
          color: mover.color,
          type: mover.type,
        } as MoveRecord);
      }
      setSelected(null);
      setBusy(true);
      // The previous verdict is NOT cleared here, deliberately.
      //
      // Clearing it caused a flicker: the goal filled the slot for the length of the round trip and
      // was then replaced by the new verdict, so a fast server produced a flash of "Find the best
      // move for White" between a move and its answer. Leaving the old message up until the new one
      // arrives is also more honest — the last verdict is still the last thing that happened, and
      // every response sets a new one, so nothing can get stuck.
      //
      // The slot IS cleared when a puzzle advances (see applyOutcome), in the same batch as the new
      // puzzle, so the goal appears exactly when the position it describes does.

      submit.mutate(uci, {
        onSuccess: (res) => {
          setWrongMoves(res.wrongMoves);
          if (res.result === "wrong") {
            setFeedback({ text: "Not the move — try again.", tone: "bad" });
            timer.current = window.setTimeout(() => {
              setPieces(snapshot);
              setLastMove(snapshotLast);
              setLastRecord(snapshotRecord);
              setBusy(false);
            }, REVERT_MS);
            return;
          }
          if (res.result === "correct" && res.opponentReply) {
            setFeedback({ text: "Correct — keep going.", tone: "good" });
            const reply = res.opponentReply;
            timer.current = window.setTimeout(() => {
              setLastRecord(recordOf(piecesRef.current, reply));
              setPieces((prev) => applyUci(prev, reply));
              setLastMove(lastMoveOf(reply));
              // A new position invalidates the hint that was bought for the old one.
              setHintMove(null);
              setHintLevel(0);
              setBusy(false);
            }, REPLY_MS);
            return;
          }
          // "solved" — this puzzle is done. Also covers "correct" with no reply, which
          // means the line ended on the solver's move.
          setFeedback({ text: "Solved!", tone: "good" });
          setHintMove(null);
          setHintLevel(0);
          applyOutcome(res, true);
        },
        onError: () => {
          setPieces(snapshot);
          setLastMove(snapshotLast);
          setLastRecord(snapshotRecord);
          setBusy(false);
          setFeedback({ text: "Couldn't send that move — try again.", tone: "bad" });
        },
      });
    },
    [applyOutcome, lastMove, lastRecord, pieces, submit],
  );

  const handleSquareClick = useCallback(
    (file: number, rank: number) => {
      if (!interactive) {
        return;
      }
      const target = selected ? moveTargets.find((t) => t.file === file && t.rank === rank) : undefined;
      if (selected && target) {
        const mover = pieces.find((p) => p.file === selected.file && p.rank === selected.rank);
        const farRank = solverColor === "white" ? 7 : 0;
        if (mover && defs.get(mover.type)?.promotes && !target.castle && target.rank === farRank) {
          setPendingPromotion({ from: selected, target });
          return;
        }
        commitMove(selected, target);
        return;
      }
      const piece = pieces.find((p) => p.file === file && p.rank === rank);
      setSelected(piece && piece.color === solverColor ? { file, rank } : null);
    },
    [commitMove, defs, interactive, moveTargets, pieces, selected, solverColor],
  );

  /**
   * Buys the next hint level: 1 selects the piece, 2 also outlines the destination.
   *
   * Selecting the piece reuses the ordinary selection, so the board lights it up AND
   * shows its legal moves — a level-1 hint narrows the search without giving the answer.
   */
  const takeHint = useCallback(() => {
    if (!interactive || hint.isPending || hintLevel >= 2) {
      return;
    }
    hint.mutate(undefined, {
      onSuccess: (res) => {
        const from = uciFrom(res.fromSquare);
        setSelected(from);
        setHintLevel(res.level);
        setHintMove(res.toSquare ? { from, to: uciFrom(res.toSquare) } : null);
      },
      // The button is disabled when the balance is short, so a 402 means the balance
      // moved between render and click. Said out loud rather than swallowed — the hint
      // visibly didn't appear, and silence reads as a broken button. Skipping is named
      // because it is the free way out of a puzzle you're stuck on.
      onError: (err) => {
        const short = err instanceof ApiError && err.status === 402;
        setFeedback({
          text: short ? "Not enough gems for a hint — skipping is free." : "Couldn't get a hint.",
          tone: "bad",
        });
        invalidateGems();
      },
    });
  }, [hint, hintLevel, interactive, invalidateGems]);

  /** Gives up on this puzzle: scores zero and moves on. No confirmation — see the button. */
  const skipPuzzle = useCallback(() => {
    if (!interactive || skip.isPending) {
      return;
    }
    setBusy(true);
    setSelected(null);
    setFeedback({ text: "Skipped.", tone: "info" });
    skip.mutate(undefined, {
      onSuccess: (res) => applyOutcome(res, false),
      onError: () => {
        setBusy(false);
        setFeedback({ text: "Couldn't skip — try again.", tone: "bad" });
      },
    });
  }, [applyOutcome, interactive, skip]);

  /**
   * Hint and Skip both cost puzzle rating, and neither reports it at the time — so the FIRST
   * one a player ever reaches shows the explainer, once ever, and then never again.
   *
   * One flag covers both actions deliberately: the explainer teaches the same rule either way,
   * and being shown it twice for the two buttons would make once-only feel broken.
   *
   * Only an un-hinted puzzle is gated. Past that the puzzle is already rated a loss, so warning
   * about a cost would be describing something already paid.
   */
  const requestAction = useCallback(
    (action: "hint" | "skip") => {
      if (!ratingCost.seen && hintLevel === 0) {
        setPendingCostAction(action);
        return;
      }
      if (action === "hint") takeHint();
      else skipPuzzle();
    },
    [hintLevel, ratingCost.seen, skipPuzzle, takeHint],
  );

  const confirmCostAction = useCallback(() => {
    const action = pendingCostAction;
    ratingCost.markSeen();
    setPendingCostAction(null);
    if (action === "hint") takeHint();
    else if (action === "skip") skipPuzzle();
  }, [pendingCostAction, ratingCost, skipPuzzle, takeHint]);

  if (isLoading || catalogLoading) {
    return (
      <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, py: 4 }}>
        <CircularProgress size={20} sx={{ color: TEXT_MUTED }} />
        <Typography sx={{ color: TEXT_MUTED }}>Loading your session…</Typography>
      </Stack>
    );
  }

  if (isError) {
    return (
      <Typography sx={{ color: COLOR_ERROR, py: 4 }}>Couldn't load your session. Try again in a moment.</Typography>
    );
  }

  // No session AND nothing finished to show. The `report` guard matters: completing the
  // session clears it server-side, so without it the last move would redirect the player
  // away from their own result.
  if (!session && !report) {
    return <Navigate to={ACADEMY_PATH} replace />;
  }

  return (
    <Box sx={{ maxWidth: PAGE_MAX_WIDTH, marginTop: "-10px" }}>
      {/* Three crumbs, not the two the design started at: the theme is the deepest thing
          the player is inside, and dropping it would make the trail stop one level short
          of where they are. It carries no link because this IS that page.

          The hall is derived from the SESSION's phase, not from the URL that led here —
          the player may have refreshed, or arrived from the dashboard's resume banner, so
          there is no navigation history to lean on. */}
      <AcademyBreadcrumbs
        crumbs={[
          { label: "Puzzle Academy", to: ACADEMY_PATH },
          ...(hall ? [{ label: hall.name, to: `${ACADEMY_PATH}/${hall.slug}` }] : []),
          { label: shell?.themeLabel ?? "Session" },
        ]}
      />

      {/* Above the board, spanning the page: the ten steps stretch to fill it, which is
          the point of putting it here rather than in the 260px side panel. The theme and
          difficulty live in that panel — this strip is about the ten puzzles alone. */}
      <GamePanel inset={0} surface={SURFACE_800} sx={{ width: "100%", mb: 2, isolation: "isolate" }}>
        <PuzzleSessionStatus size={shell?.size ?? 10} current={ordinal} outcomes={outcomes} />
      </GamePanel>

      {/* The board and its panel are replaced outright once the session ends — there is
          nothing left to play, and leaving an inert board beside the result would read as if
          there were. The status strip above stays: it is the ten outcomes at a glance, and it
          belongs with the report rather than with the play. */}
      {reviewing !== null && !reviewPuzzle ? (
        // A step was clicked but its board is not in hand — see openReview.
        //
        // The two outcomes are separated deliberately. While a fetch is in flight this shows a
        // spinner, because falling back to the play view would look like the click had done nothing.
        // Once the fetch has SETTLED and the puzzle is still missing, it says so and offers a way
        // back: the earlier version showed the spinner unconditionally, so a server that does not
        // send `finishedPuzzles` left the page loading for ever with no exit.
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, py: 4, flexWrap: "wrap" }}>
          {sessionFetching || finishedFetching ? (
            <>
              <CircularProgress size={20} sx={{ color: TEXT_MUTED }} />
              <Typography sx={{ color: TEXT_MUTED }}>Loading puzzle {reviewing}…</Typography>
            </>
          ) : (
            <>
              <Typography sx={{ color: COLOR_ERROR }}>Puzzle {reviewing} isn't available to review.</Typography>
              <GameButton variant="secondary" size="small" onClick={() => setReviewing(null)}>
                Back
              </GameButton>
            </>
          )}
        </Stack>
      ) : reviewPuzzle && shell ? (
        <AcademyPuzzleReview
          puzzle={reviewPuzzle}
          size={shell.size}
          // Names what is being returned TO, which differs by when review was opened: mid-session
          // there is a puzzle waiting, afterwards there is the result.
          exitLabel={report ? "Back to Report" : `Back to Puzzle ${ordinal}`}
          onExit={() => setReviewing(null)}
        />
      ) : report && shell ? (
        <>
          <AcademyReportCard
            report={report}
            results={finished?.results ?? []}
            difficultyLabel={shell.difficultyLabel}
            onReview={openReview}
          />
          {/* Train Again takes the PRIMARY: finishing a session is the moment a player is most
              likely to want another, and the way out is one crumb away regardless. Matches the
              theme card's wording for a mastered theme, and means the same thing — this theme,
              again, at the difficulty named in the panel above. */}
          <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, mt: 2, flexWrap: "wrap" }}>
            <GameButton variant="primary" size="medium" onClick={trainAgain} disabled={start.isPending}>
              {start.isPending ? "Starting…" : "Train Again"}
            </GameButton>
            <Box component={RouterLink} to={backTo} sx={{ display: "inline-block" }}>
              <GameButton variant="secondary" size="medium">
                {backLabel}
              </GameButton>
            </Box>
          </Stack>
          {start.isError && (
            <Typography sx={{ color: COLOR_ERROR, fontSize: "0.85rem", mt: 1 }}>
              Couldn't start another session. Try again in a moment.
            </Typography>
          )}
        </>
      ) : (
        <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 2, alignItems: "flex-start" }}>
          {/* `position: relative` so the promotion overlay lands on the board. */}
          {/* Explicit width — see BOARD_WIDTH. `100%` below md, where the panel stacks
            underneath and the board should use the whole column. */}
          <Box
            sx={{ position: "relative", flexShrink: 0, width: { xs: "100%", md: BOARD_WIDTH }, maxWidth: BOARD_WIDTH }}
          >
            <Board
              // `pieces` (with stable ids), not `position`: that is what lets the board
              // animate a piece from square to square instead of re-rendering the grid.
              pieces={pieces}
              orientation={solverColor}
              maxSquareSize={SQUARE_SIZE}
              selectedSquare={selected}
              checkSquare={checkSquare}
              hintMove={hintMove}
              lastMove={lastMove}
              moveTargets={moveTargets}
              onSquareClick={interactive ? handleSquareClick : undefined}
              // Only the solver's own pieces may be lifted; anything else would only
              // snap back.
              canDragFrom={(file, rank) =>
                interactive && pieces.some((p) => p.file === file && p.rank === rank && p.color === solverColor)
              }
            />
            {pendingPromotion && (
              <PromotionPicker
                color={solverColor}
                options={PROMO_OPTIONS}
                onSelect={(type) => {
                  const { from, target } = pendingPromotion;
                  setPendingPromotion(null);
                  commitMove(from, target, type);
                }}
                onCancel={() => setPendingPromotion(null)}
              />
            )}
          </Box>

          {/* The panel and its controls share the column, so the buttons sit under the panel rather
            than inside it. `minWidth` moves here from the panel for the same reason. */}
          <Box sx={{ flex: 1, minWidth: PANEL_MIN_WIDTH }}>
            <SessionPanel
              shell={shell}
              puzzle={puzzle}
              wrongMoves={wrongMoves}
              hintLevel={hintLevel}
              feedback={feedback}
            />
            <SessionActions
              hintLevel={hintLevel}
              busy={!interactive}
              hintPending={hint.isPending}
              skipPending={skip.isPending}
              canAffordHint={canAffordHint}
              onHint={() => requestAction("hint")}
              onSkip={() => requestAction("skip")}
            />
          </Box>
        </Stack>
      )}

      {/* Shown once ever, before the first hint or skip. */}
      <PuzzleRatingCostDialog
        open={pendingCostAction !== null}
        action={pendingCostAction ?? "hint"}
        gemCost={HINT_PER_LEVEL}
        onContinue={confirmCostAction}
        onCancel={() => setPendingCostAction(null)}
      />
    </Box>
  );
}

const labelSx = {
  color: TEXT_MUTED,
  fontSize: "0.72rem",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase" as const,
};

interface SessionPanelProps {
  shell: SessionShell | null;
  puzzle: AcademySessionPuzzle | null;
  wrongMoves: number;
  hintLevel: number;
  feedback: Feedback | null;
}

/** This puzzle's cost so far, the two ways out of it, and the result once done. */
function SessionPanel({ shell, puzzle, wrongMoves, hintLevel, feedback }: SessionPanelProps) {
  return (
    <GamePanel inset={10} sx={{ backgroundColor: SURFACE_800 }}>
      {/* The session's identity. It reads better here than in the status strip: the strip
          is a row of ten steps that wants its full width, and a heading beside it squeezed
          both. No progress bar or "Puzzle N of 10" — the steps say that now. */}
      <Typography sx={{ color: ACCENT_BRIGHT, fontFamily: FONT.display, fontSize: "1.1rem", fontWeight: 700 }}>
        {shell?.themeLabel ?? "Training session"}
      </Typography>
      {shell && (
        <Stack direction="row" sx={{ alignItems: "center", gap: 1, mt: 0.5 }}>
          <Box aria-hidden sx={{ display: "flex" }}>
            <DifficultyLevel level={shell.difficulty} size={14} />
          </Box>
          <Typography sx={{ color: TEXT_MUTED, fontSize: "0.85rem" }}>{shell.difficultyLabel}</Typography>
        </Stack>
      )}

      {/* This puzzle's cost. Shown live because both numbers reduce its score, and a
          player should know that BEFORE reaching for another hint. */}
      {puzzle && (
        <Stack direction="row" sx={{ gap: 3, mt: 2 }}>
          <Box>
            <Typography sx={labelSx}>Rating</Typography>
            <Typography sx={{ color: TEXT_SECONDARY, fontFamily: FONT.numeric, fontSize: "1rem" }}>
              {puzzle.rating}
            </Typography>
          </Box>
          <Box>
            <Typography sx={labelSx}>Misses</Typography>
            <Typography
              sx={{ color: wrongMoves > 0 ? COLOR_ERROR : TEXT_SECONDARY, fontFamily: FONT.numeric, fontSize: "1rem" }}
            >
              {wrongMoves}
            </Typography>
          </Box>
          <Box>
            <Typography sx={labelSx}>Hints</Typography>
            <Typography
              sx={{ color: hintLevel > 0 ? COLOR_ERROR : TEXT_SECONDARY, fontFamily: FONT.numeric, fontSize: "1rem" }}
            >
              {hintLevel} / 2
            </Typography>
          </Box>
        </Stack>
      )}

      {/* The divider separates the puzzle's standing FIGURES from the running commentary below.
          They are read at different moments — the figures when deciding whether to take a hint, the
          feedback the instant a move lands — and the ornament gives the second a place to appear in
          rather than having it push the figures around.

          Rendered whenever the figures are, not only alongside feedback: a rule that comes and goes
          as messages arrive would shift the panel's contents on every move. */}
      {puzzle && (
        <Box
          component="img"
          src={SmallDivider}
          alt=""
          aria-hidden
          sx={{ display: "block", width: "100%", maxWidth: DIVIDER_MAX_WIDTH, height: "auto", mx: "auto", mt: 2 }}
        />
      )}

      {/* One slot, two occupants: the GOAL when there is nothing to report, the last move's verdict
          when there is. They never both apply — a verdict answers the goal — so alternating in one
          place means the panel says something at every moment without ever saying two things.

          The height is reserved for the TALLER of them (the goal's two lines), so a one-line verdict
          replacing it cannot nudge the board while the player is mid-click. */}
      <Box sx={{ minHeight: MESSAGE_MIN_HEIGHT, mt: 1.5 }}>
        {feedback ? (
          <Typography
            sx={{
              fontSize: "1.1rem",
              fontWeight: 700,
              color: feedback.tone === "good" ? COLOR_SUCCESS : feedback.tone === "bad" ? COLOR_ERROR : TEXT_SECONDARY,
            }}
          >
            {feedback.text}
          </Typography>
        ) : (
          puzzle && (
            <>
              <Typography sx={labelSx}>Goal</Typography>
              {/* Which SIDE is the one thing a player cannot read off the position at a glance — the
                  board is already oriented for them, so a black-to-move puzzle looks ordinary.
                  Naming it costs a word and removes the doubt. */}
              <Typography sx={{ color: TEXT_PRIMARY, fontSize: "1.1rem", fontWeight: 600, mt: 0.25 }}>
                Find the best move for {puzzle.solverColor === "white" ? "White" : "Black"}
              </Typography>
            </>
          )
        )}
      </Box>
    </GamePanel>
  );
}

interface SessionActionsProps {
  hintLevel: number;
  busy: boolean;
  hintPending: boolean;
  skipPending: boolean;
  /** Whether the balance covers the next reveal. Gates Hint only — never Skip. */
  canAffordHint: boolean;
  onHint: () => void;
  onSkip: () => void;
}

/**
 * Hint and Skip, BELOW the panel rather than inside it.
 *
 * The panel states what is true — theme, difficulty, this puzzle's cost, what just happened. These
 * two change it. Keeping them out means the panel can be read without a pair of buttons anchored to
 * its bottom edge, and it puts the controls nearer the board they act on.
 *
 * Hint before Skip, and Skip kept quiet: skipping exists so a stuck player is never forced to buy a
 * hint, but it scores zero, so it should not be the easier button to reach. No confirmation,
 * deliberately — a dialog in front of the escape hatch defeats the point of having one. (The
 * one-time rating-cost explainer is not a confirmation: it fires once ever, not per click.)
 *
 * The caption below them is a STANDING reminder, and it is load-bearing rather than decorative:
 * neither action reports its rating cost when taken, so without it the only thing that ever
 * explains a drop is a dialog the player may have dismissed months ago. It disappears once a hint
 * has been taken — by then the cost is paid, and repeating it would just be scolding.
 */
function SessionActions({
  hintLevel,
  busy,
  hintPending,
  skipPending,
  canAffordHint,
  onHint,
  onSkip,
}: SessionActionsProps) {
  const priced = hintLevel < 2 && !hintPending;
  const broke = priced && !canAffordHint;
  return (
    <Stack sx={{ gap: 0.5, mt: 2 }}>
      <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap" }}>
        <GameButton
          variant="secondary"
          size="small"
          onClick={onHint}
          disabled={busy || hintPending || hintLevel >= 2 || !canAffordHint}
        >
          {hintLevel >= 2 ? "No More Hints" : hintPending ? "…" : hintLevel === 1 ? "Hint: Move" : "Hint: Piece"}
          {/* The Academy's hint level is per PUZZLE and stops at 2, so unlike the daily
              every enabled reveal here is billable — no cap check needed. */}
          {priced && <GemCost amount={HINT_PER_LEVEL} />}
        </GameButton>
        {/* Skip is NEVER gated on the balance. It is the escape hatch that makes a zero
            balance survivable, and gating it would make being broke a dead end — which is
            the one thing the gem economy must not do. */}
        <GameButton variant="secondary" size="small" onClick={onSkip} disabled={busy || skipPending}>
          {skipPending ? "…" : "Skip"}
        </GameButton>
      </Stack>
      {/* Affordability wins over the rating reminder: a disabled button needs its reason
          more than a cost needs restating. It names Skip, because the useful thing to know
          at zero gems is what still works. */}
      {broke ? (
        <Typography sx={{ color: TEXT_MUTED, fontSize: "0.72rem", lineHeight: 1.4 }}>
          Not enough gems for a hint — skipping is still free
        </Typography>
      ) : (
        hintLevel === 0 && (
          <Typography sx={{ color: TEXT_MUTED, fontSize: "0.72rem", lineHeight: 1.4 }}>
            Either one counts this puzzle as a loss for your puzzle rating
          </Typography>
        )
      )}
    </Stack>
  );
}
