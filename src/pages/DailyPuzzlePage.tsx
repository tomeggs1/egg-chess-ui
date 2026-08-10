import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Box, CircularProgress, Divider, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import { Board } from "../board/Board";
import { parsePlacement, type PlacedPiece } from "../board/fen";
import { applyMove, findKingSquare, generateMoves, isInCheck, legalMoves, type MoveTarget } from "../board/moves";
// Shared with the Academy session view — see board/uci.
import { PROMO_CHAR, PROMO_OPTIONS, applyUci, lastMoveOf, squareToUci, uciFrom, type Square } from "../board/uci";
import { GamePanel } from "../components/GamePanel";
import { PromotionPicker } from "../components/PromotionPicker";
import { DifficultyLevel } from "../components/DifficultyLevel";
import { GameButton } from "../components/GameButton";
import { WinConfetti } from "../components/WinConfetti";
import { DailyHistoryPanel } from "../components/DailyHistoryPanel";
import { XpGain } from "../components/XpGain";
import type { XpAward } from "../api/xp";
import { xpKey } from "../hooks/useXp";
import { useGameCatalog } from "../data/GameCatalogContext";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import type { PieceDefinition } from "../data/types";
import { useAuth } from "../auth/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import {
  dailyPuzzleKeys,
  useDailyPuzzle,
  useDailyStreak,
  useRequestPuzzleHint,
  useSubmitPuzzleMove,
} from "../hooks/useDailyPuzzle";
import type { PuzzleStatus } from "../api/puzzles";
import {
  ACCENT_PRIMARY,
  ACCENT_GREEN,
  COLOR_ERROR,
  COLOR_SUCCESS,
  SURFACE_800,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  FONT,
} from "../constants";
import DailyPuzzleEmblem from "../assets/images/daily-puzzle-large.webp";
import StreakIcon from "../assets/images/streak-icon.png";

function levelName(rating: number): string {
  if (rating < 1000) return "Beginner";
  if (rating < 1500) return "Intermediate";
  if (rating < 2000) return "Expert";
  if (rating < 2500) return "Master";
  return "Grandmaster";
}

/** 1-based difficulty level (1 = Beginner … 5 = Grandmaster), for the crowns. */
function levelIndex(rating: number): number {
  if (rating < 1000) return 1;
  if (rating < 1500) return 2;
  if (rating < 2000) return 3;
  if (rating < 2500) return 4;
  return 5;
}

/** Prettify a Lichess theme tag: "backRankMate" -> "Back Rank Mate", "pin" -> "Pin". */
function formatTheme(theme: string): string {
  const spaced = theme.replace(/([a-z])([A-Z0-9])/g, "$1 $2");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Page header: emblem + title, with an optional subtitle line.
 *
 * Shared by the loaded and error states so the page does not reflow when the
 * puzzle resolves. The loading state keeps its bare centred spinner — it has no
 * date to show yet, and a header above a centred spinner reads as broken layout.
 */
function PageHeader({ subtitle }: { subtitle?: string }) {
  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 2 }}>
      {/* Decorative — the heading beside it already names the page. */}
      <Box
        component="img"
        src={DailyPuzzleEmblem}
        alt=""
        aria-hidden
        sx={{ width: 72, height: 72, flexShrink: 0, objectFit: "contain", display: "block" }}
      />
      <Box>
        <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
          Daily Puzzle
        </Typography>
        {subtitle && (
          <Typography variant="body2" sx={{ color: TEXT_MUTED, mt: 0.5 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
    </Stack>
  );
}

export default function DailyPuzzlePage() {
  // Which day is on the board: null = today, or a "YYYY-MM-DD" past date opened
  // from the history calendar. Past days are playable but never affect the
  // streak (the server only counts on-the-day solves).
  const [viewDate, setViewDate] = useState<string | null>(null);
  const { data: daily, isLoading, isError, isPlaceholderData } = useDailyPuzzle(viewDate);
  const { definitions, loading: catalogLoading } = useGameCatalog();
  const { isAuthenticated } = useAuth();
  const submit = useSubmitPuzzleMove(viewDate);
  const hint = useRequestPuzzleHint(viewDate);
  const queryClient = useQueryClient();

  const standardDef = definitions.find((d) => d.id === "standard");

  // Standard piece movement rules + starting layout (for the engine).
  const defs = useMemo(() => {
    const m = new Map<PieceType, PieceDefinition>();
    if (standardDef) for (const d of standardDef.pieces) m.set(d.name.toLowerCase() as PieceType, d);
    return m;
  }, [standardDef]);
  const startPieces = useMemo(() => (standardDef ? parsePlacement(standardDef.starting_positions) : []), [standardDef]);

  const [pieces, setPieces] = useState<PlacedPiece[]>([]);
  const [status, setStatus] = useState<PuzzleStatus>("NOT_STARTED");
  const [selected, setSelected] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  // Escalating hint: level 1 selects the piece; level 2 also outlines the
  // destination (hintMove). Both reset when the position advances.
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; target: MoveTarget } | null>(null);
  const [busy, setBusy] = useState(false);
  // True while the opponent's setup move is animating on load; blocks input so
  // the player can't move from the pre-setup position.
  const [setupAnimating, setSetupAnimating] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; tone: "good" | "bad" | "info" } | null>(null);
  const [wrongMoves, setWrongMoves] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [solveMs, setSolveMs] = useState<number | null>(null);
  const [cleanSolve, setCleanSolve] = useState<boolean | null>(null);
  // Flips true only on a live clean solve, firing the confetti once.
  const [celebrate, setCelebrate] = useState(false);
  // The XP earned on THIS live solve — drives the XpGain moment. Null when
  // opening an already-solved puzzle (the award only rides a fresh solve).
  const [xpAward, setXpAward] = useState<XpAward | null>(null);
  // Whether today's puzzle is solved. Tracked separately from `status` (which
  // follows whichever day is on the board) so the History calendar stays visible
  // while the player browses past days.
  const [todaySolved, setTodaySolved] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  // The board is pinned left and rendered as the largest square that fits the
  // board area — its full height, and the width left over after the side panel.
  // We measure the area (and the panel) and branch on the layout direction.
  const theme = useTheme();
  const isMd = useMediaQuery(theme.breakpoints.up("md"));
  const areaRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [boardSize, setBoardSize] = useState(0);

  const solverColor = (daily?.solverColor ?? "white") as PieceColor;

  // The streak only matters once TODAY is solved; fetch it then. Solving a past
  // day never changes it, so don't fetch/show it while browsing history.
  const streak = useDailyStreak(isAuthenticated && viewDate === null && status === "SOLVED");

  // Build the board from the puzzle: start position + setup move + confirmed moves.
  useEffect(() => {
    if (!daily || !standardDef) return;
    setStatus(daily.status);
    setWrongMoves(daily.wrongMoves);
    setHintsUsed(daily.hintsUsed);
    setSolveMs(daily.solveMs);
    setSelected(null);
    setPendingPromotion(null);
    setHintMove(null);
    setHintLevel(0);
    setCelebrate(false); // don't re-celebrate when opening an already-solved puzzle
    setXpAward(null); // the XP moment only fires on a fresh solve, not on reopen
    const isTodayPuzzle = daily.puzzleDate === new Date().toISOString().slice(0, 10);
    // Remember a solved "today" so the History panel stays up while browsing.
    if (isTodayPuzzle && daily.status === "SOLVED") setTodaySolved(true);
    const which = isTodayPuzzle ? "today's puzzle" : "this puzzle";
    setFeedback(
      daily.status === "SOLVED"
        ? { text: `You already solved ${which}.`, tone: "good" }
        : daily.status === "FAILED"
          ? { text: `You gave up on ${which}.`, tone: "info" }
          : null,
    );

    const initialBoard = parsePlacement(daily.initialFen);
    if (daily.status === "NOT_STARTED") {
      // Show the position BEFORE the opponent's setup move, then animate that
      // move so the player sees it played before it's their turn.
      setPieces(initialBoard);
      setLastMove(null);
      setSetupAnimating(true);
      timer.current = window.setTimeout(() => {
        setPieces(applyUci(initialBoard, daily.opponentFirstMove));
        setLastMove(lastMoveOf(daily.opponentFirstMove));
        setSetupAnimating(false);
      }, 550);
    } else {
      // Resume / already finished: jump straight to the current position.
      const line = [daily.opponentFirstMove, ...daily.movesPlayed];
      setPieces(line.reduce((b, uci) => applyUci(b, uci), initialBoard));
      setLastMove(lastMoveOf(line[line.length - 1]));
      setSetupAnimating(false);
    }
    return () => window.clearTimeout(timer.current);
  }, [daily, standardDef]);

  // Size the board to the largest square that fits: on desktop, the area height
  // capped by the width left of the panel; on mobile (stacked), the area width
  // capped by the height left above the panel. A ResizeObserver + window resize
  // keep it current; re-runs when the panel appears/disappears or the layout
  // direction changes.
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const GAP = 16; // matches the area's `gap: 2` (16px)
    const measure = () => {
      const w = area.clientWidth;
      const h = area.clientHeight;
      const pw = panelRef.current?.offsetWidth ?? 0;
      const ph = panelRef.current?.offsetHeight ?? 0;
      const size = isMd ? Math.min(h, w - (pw ? pw + GAP : 0)) : Math.min(w, h - (ph ? ph + GAP : 0));
      setBoardSize(Math.max(0, size));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(area);
    if (panelRef.current) ro.observe(panelRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [daily, isLoading, catalogLoading, isError, status, isMd]);

  const solvable = status === "NOT_STARTED" || status === "IN_PROGRESS";
  // isPlaceholderData: a newly-selected date is still loading and the board is
  // showing the previous puzzle — block input so a move isn't sent for the wrong day.
  const interactive =
    isAuthenticated && solvable && !busy && !pendingPromotion && !setupAnimating && !isPlaceholderData;

  // Legal targets for the selected piece (normal moves + promotions; the daily's
  // featured themes never require castling/en passant).
  const moveTargets = useMemo<MoveTarget[]>(() => {
    if (!selected || !interactive) return [];
    const piece = pieces.find((p) => p.file === selected.file && p.rank === selected.rank);
    if (!piece) return [];
    const startAt = startPieces.find((s) => s.file === piece.file && s.rank === piece.rank);
    const isInitial = !!startAt && startAt.color === piece.color && startAt.type === piece.type;
    const targets = generateMoves(pieces, piece, defs, isInitial);
    return legalMoves(pieces, { file: piece.file, rank: piece.rank }, targets, defs);
  }, [selected, pieces, defs, startPieces, interactive]);

  // Highlight whichever king is in check (opponent first, e.g. a mating finish).
  const checkSquare = useMemo(() => {
    const opp: PieceColor = solverColor === "white" ? "black" : "white";
    if (isInCheck(pieces, opp, defs)) return findKingSquare(pieces, opp);
    if (isInCheck(pieces, solverColor, defs)) return findKingSquare(pieces, solverColor);
    return null;
  }, [pieces, defs, solverColor]);

  function commitMove(from: Square, target: MoveTarget, promotion?: PieceType) {
    const uci = squareToUci(from) + squareToUci(target) + (promotion ? (PROMO_CHAR[promotion] ?? "") : "");
    const snapshot = pieces;
    const snapshotLast = lastMove;
    setPieces(applyMove(pieces, from, target, promotion).pieces);
    setLastMove({ from, to: { file: target.file, rank: target.rank } });
    setSelected(null);
    setBusy(true);
    setFeedback(null);

    submit.mutate(uci, {
      onSuccess: (res) => {
        setWrongMoves(res.wrongMoves);
        if (res.result === "wrong") {
          setFeedback({ text: "Not the move — try again.", tone: "bad" });
          timer.current = window.setTimeout(() => {
            setPieces(snapshot);
            setLastMove(snapshotLast);
            setBusy(false);
          }, 550);
        } else if (res.result === "correct" && res.opponentReply) {
          setFeedback({ text: "Correct!", tone: "good" });
          const reply = res.opponentReply;
          timer.current = window.setTimeout(() => {
            setPieces((prev) => applyUci(prev, reply));
            setLastMove(lastMoveOf(reply));
            setHintMove(null); // new position — clear the previous hint
            setHintLevel(0);
            setBusy(false);
          }, 450);
        } else if (res.result === "solved") {
          setStatus("SOLVED");
          setSolveMs(res.solveMs);
          setCleanSolve(res.cleanSolve);
          setHintMove(null);
          setHintLevel(0);
          setBusy(false);
          if (viewDate === null) setTodaySolved(true); // solving today reveals the calendar
          if (res.cleanSolve) setCelebrate(true); // clean solve (no hints, no misses) → confetti
          setFeedback({ text: "Solved!", tone: "good" });
          // The XP moment (only present on a fresh solve). Refresh the XP query so
          // the nav player card reflects the new total/level.
          if (res.xpAward) {
            setXpAward(res.xpAward);
            queryClient.invalidateQueries({ queryKey: xpKey });
          }
          // Refresh the calendar + streak so the new solve shows immediately.
          queryClient.invalidateQueries({ queryKey: dailyPuzzleKeys.history });
          queryClient.invalidateQueries({ queryKey: dailyPuzzleKeys.streak });
        } else {
          setBusy(false);
        }
      },
      onError: () => {
        setPieces(snapshot);
        setLastMove(snapshotLast);
        setBusy(false);
        setFeedback({ text: "Something went wrong — try again.", tone: "bad" });
      },
    });
  }

  function handleSquareClick(file: number, rank: number) {
    if (!interactive) return;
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
  }

  // Ask the server which piece to move, then select it — the board lights it up
  // and shows its legal moves via the existing selection logic.
  function requestHint() {
    hint.mutate(undefined, {
      onSuccess: (res) => {
        const from = uciFrom(res.fromSquare);
        setSelected(from); // level 1: light up the piece + its legal moves
        setHintsUsed(res.hintsUsed);
        setHintLevel(res.level);
        // level 2: also outline the destination
        setHintMove(res.toSquare ? { from, to: uciFrom(res.toSquare) } : null);
      },
    });
  }

  if (isLoading || catalogLoading) {
    return (
      <Stack sx={{ alignItems: "center", py: 8 }}>
        <CircularProgress sx={{ color: ACCENT_PRIMARY }} />
      </Stack>
    );
  }
  if (isError || !daily) {
    // A specific past date that has no scheduled puzzle vs. today being
    // unavailable. (Past gaps go away once the schedule has run for a while.)
    const browsingPast = viewDate !== null;
    return (
      <Box sx={{ maxWidth: 560 }}>
        <PageHeader />
        <Typography sx={{ color: TEXT_SECONDARY, mt: 2 }}>
          {browsingPast
            ? "There is no daily puzzle available on this day."
            : "No puzzle is available right now. Please check back later."}
        </Typography>
        {browsingPast && (
          <GameButton variant="secondary" onClick={() => setViewDate(null)} sx={{ mt: 2 }}>
            Back to Today
          </GameButton>
        )}
      </Box>
    );
  }

  // Panel heading: friendly "Today's Puzzle" for today's UTC daily, the formatted
  // date otherwise (e.g. a past puzzle opened from the calendar).
  const todayStr = new Date().toISOString().slice(0, 10);
  const isToday = daily.puzzleDate === todayStr;
  const panelTitle = isToday
    ? "Today's Puzzle"
    : new Date(daily.puzzleDate + "T00:00:00").toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
  const feedbackColor =
    feedback?.tone === "good" ? COLOR_SUCCESS : feedback?.tone === "bad" ? COLOR_ERROR : TEXT_SECONDARY;

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        // Fill the viewport minus <main>'s 2rem top+bottom padding, so the board
        // area below flexes to the remaining height and never causes a scrollbar.
        height: "calc(100dvh - 64px)",
        maxWidth: 1200,
        mx: "auto",
        overflow: "hidden",
      }}
    >
      <Box sx={{ flexShrink: 0 }}>
        <PageHeader />

        {/* Feedback / status banner. */}
        <Box sx={{ minHeight: 28, mt: 1 }}>
          {feedback && (
            <Typography sx={{ fontWeight: 600, color: feedbackColor }}>
              {feedback.tone === "good" && status === "SOLVED" && (
                <CheckCircleRoundedIcon fontSize="small" sx={{ verticalAlign: "text-bottom", mr: 0.5 }} />
              )}
              {feedback.text}
            </Typography>
          )}
        </Box>

        {!isAuthenticated && (
          <Typography sx={{ color: TEXT_SECONDARY }}>Log in to solve today's puzzle and build your streak.</Typography>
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
          alignItems: "flex-start",
          justifyContent: "flex-start",
        }}
      >
        {/* Board pinned to the left; sized to the largest square that fits the
            area height and the width left of the panel. */}
        <Box sx={{ position: "relative", width: boardSize, height: boardSize, flexShrink: 0 }}>
          <Board
            pieces={pieces}
            orientation={solverColor}
            showCoordinates
            maxSquareSize={200}
            selectedSquare={selected}
            moveTargets={moveTargets}
            lastMove={lastMove}
            hintMove={hintMove}
            checkSquare={checkSquare}
            onSquareClick={interactive ? handleSquareClick : undefined}
            canDragFrom={(file, rank) =>
              pieces.some((p) => p.file === file && p.rank === rank && p.color === solverColor)
            }
          />
          {pendingPromotion && (
            <PromotionPicker
              color={solverColor}
              options={PROMO_OPTIONS}
              onSelect={(type) => {
                const p = pendingPromotion;
                setPendingPromotion(null);
                commitMove(p.from, p.target, type);
              }}
              onCancel={() => setPendingPromotion(null)}
            />
          )}
          <WinConfetti celebrate={celebrate} />
        </Box>

        {/* Right-side panel column (beneath the board on mobile). One combined
            panel for now — puzzle info always, a Results section once solved —
            leaving room for more panels below later. */}
        <Box
          ref={panelRef}
          sx={{
            position: "relative",
            flexShrink: 0,
            // 300px of panel + ~24px to the right that holds the scrollbar and a
            // gap — so the panels themselves stay a full 300px (matching the
            // streak) instead of the scrollbar shaving them down.
            width: { xs: "100%", md: 324 },
            // Fill the board area's height so the inner column can scroll (rather
            // than the panels overflowing the fixed-height page). `relative` keeps
            // this as the floating streak's positioning context — the streak sits
            // OUTSIDE the scroll box so it isn't clipped.
            alignSelf: "stretch",
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Streak floats above the puzzle panel (up into the header space) when
              solved — absolutely positioned so it doesn't shift the board or panel. */}
          {viewDate === null && status === "SOLVED" && streak.data && (
            <Box
              sx={{
                // Desktop: float above the panel (up into the header) so nothing
                // shifts. Mobile: the panel is under the board, so render in flow.
                position: { xs: "static", md: "absolute" },
                left: 0,
                // Match the 300px panel width below (the column is wider to hold
                // the scrollbar), so all three panels line up.
                width: { xs: "100%", md: 300 },
                bottom: { md: "calc(100% + 12px)" },
                mb: { xs: 2, md: 0 },
              }}
            >
              <GamePanel inset={0} surface={SURFACE_800} sx={{ borderRadius: 0, width: "100%" }}>
                <Stack direction="row" sx={{ alignItems: "center", gap: 2 }}>
                  <Box
                    component="img"
                    src={StreakIcon}
                    alt=""
                    sx={{ height: 66, width: "auto", flexShrink: 0, display: "block" }}
                  />
                  <Box>
                    <Typography sx={{ color: ACCENT_PRIMARY, lineHeight: 1.05, fontFamily: FONT.display }}>
                      <Box component="span" sx={{ fontSize: "2rem", fontWeight: 800 }}>
                        {streak.data.currentStreak}
                      </Box>
                      <Box component="span" sx={{ fontSize: "1rem", fontWeight: 700, ml: 0.75 }}>
                        day streak
                      </Box>
                    </Typography>
                    <Typography sx={{ color: TEXT_SECONDARY, mt: 0.1 }}>Keep it going!</Typography>
                  </Box>
                </Stack>
              </GamePanel>
            </Box>
          )}

          {/* Everything below the (floating) streak scrolls when it can't fit the
              fixed-height page — the board stays full size and the page never scrolls. */}
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              // Panels are a fixed width; never scroll sideways.
              overflowX: "hidden",
              // Always reserve the scrollbar's space so nothing shifts when it
              // appears. It lives in the column's extra ~24px, right of the panels.
              scrollbarGutter: "stable",
            }}
          >
            {/* Panels pinned to 300px so they match the streak above; the
                scrollbar sits in the column's spare width to their right. */}
            <Box sx={{ width: { xs: "100%", md: 300 }, display: "flex", flexDirection: "column", gap: 2 }}>
            <GamePanel inset={3} surface={SURFACE_800} sx={{ borderRadius: 0, width: "100%" }}>
            <Stack sx={{ gap: 1.25 }}>
              <Typography sx={panelHeadingSx}>{panelTitle}</Typography>
              <Stack sx={{ gap: 1 }}>
                <InfoRow label="Difficulty">
                  <DifficultyLevel level={levelIndex(daily.rating)} label={levelName(daily.rating)} />
                </InfoRow>
                {daily.featuredTheme && (
                  <InfoRow label="Theme">
                    <Typography sx={infoValueSx}>{formatTheme(daily.featuredTheme)}</Typography>
                  </InfoRow>
                )}
                <InfoRow label="Goal">
                  <Typography sx={infoValueSx}>
                    Find the best move for {solverColor === "white" ? "White" : "Black"}.
                  </Typography>
                </InfoRow>
              </Stack>

              {status === "SOLVED" && (
                <>
                  <Divider sx={{ borderColor: SURFACE_BORDER, my: 0.5 }} />
                  <Typography sx={panelTitleSx}>Results</Typography>
                  <Stack sx={{ gap: 1 }}>
                    <InfoRow label="Time">
                      <Typography sx={infoValueSx}>
                        {solveMs != null ? `${(solveMs / 1000).toFixed(1)}s` : "—"}
                      </Typography>
                    </InfoRow>
                    <InfoRow label="Wrong moves">
                      <Typography sx={infoValueSx}>{wrongMoves}</Typography>
                    </InfoRow>
                    <InfoRow label="Hints used">
                      <Typography sx={infoValueSx}>{hintsUsed}</Typography>
                    </InfoRow>
                    <InfoRow label="Clean solve">
                      <Typography
                        sx={{
                          ...infoValueSx,
                          color: (cleanSolve ?? wrongMoves === 0) ? ACCENT_GREEN : TEXT_PRIMARY,
                          fontWeight: (cleanSolve ?? wrongMoves === 0) ? 700 : 400,
                        }}
                      >
                        {(cleanSolve ?? wrongMoves === 0) ? "Yes" : "No"}
                      </Typography>
                    </InfoRow>
                  </Stack>
                  {xpAward && <XpGain award={xpAward} onDismiss={() => setXpAward(null)} />}
                </>
              )}
            </Stack>
          </GamePanel>

          {isAuthenticated && (status === "NOT_STARTED" || status === "IN_PROGRESS") && (
            <GameButton
              variant="secondary"
              onClick={requestHint}
              disabled={busy || hint.isPending || hintLevel >= 2}
              sx={{ alignSelf: "flex-start" }}
            >
              Hint
            </GameButton>
          )}

              {todaySolved && (
                <DailyHistoryPanel
                  activeDate={viewDate}
                  onSelectDate={(date) => setViewDate(date === todayStr ? null : date)}
                />
              )}
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

/** A "Label: value" row in the puzzle panel; the label is muted and fixed-width. */
function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack direction="row" sx={{ gap: 1, alignItems: "flex-start" }}>
      <Typography
        sx={{ color: TEXT_MUTED, fontSize: "0.8rem", minWidth: 66, flexShrink: 0, pt: "1px", whiteSpace: "nowrap" }}
      >
        {label}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
    </Stack>
  );
}

const infoValueSx = { color: TEXT_PRIMARY, fontSize: "0.9rem", lineHeight: 1.35 };

// Combined-panel main heading ("Today's Puzzle" / a date).
const panelHeadingSx = {
  color: TEXT_PRIMARY,
  fontWeight: 700,
  fontSize: "1.05rem",
  lineHeight: 1.2,
};

// Small uppercase subheading inside a panel (e.g. the "Results" section).
const panelTitleSx = {
  color: TEXT_SECONDARY,
  fontWeight: 700,
  fontSize: "0.72rem",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
  mb: 0.5,
};
