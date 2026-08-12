import { useMemo, useState } from "react";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import FirstPageRoundedIcon from "@mui/icons-material/FirstPageRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import LastPageRoundedIcon from "@mui/icons-material/LastPageRounded";
import { Board } from "../board/Board";
import { GameButton } from "./GameButton";
import { GamePanel } from "./GamePanel";
import { parsePlacement } from "../board/fen";
import { checkedKingSquare } from "../board/moves";
import { useGameCatalog } from "../data/GameCatalogContext";
import type { PieceType } from "../data/pieceThemes";
import type { PieceDefinition } from "../data/types";
import { applyUci, lastMoveOf } from "../board/uci";
import type { AcademySessionPuzzle } from "../api/academy";
import {
  ACCENT_BRIGHT,
  COLOR_ERROR,
  COLOR_SUCCESS,
  FONT,
  SURFACE_800,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

/** Matches the live session board, so stepping into review does not resize the page. */
const SQUARE_SIZE = 80;
const BOARD_WIDTH = SQUARE_SIZE * 8 + 32;
const PANEL_MIN_WIDTH = 260;

interface AcademyPuzzleReviewProps {
  puzzle: AcademySessionPuzzle;
  /** Total puzzles in the session, for "3 of 10". */
  size: number;
  /** Label for the button out of review — what the player returns to. */
  exitLabel: string;
  onExit: () => void;
}

/**
 * A finished puzzle, replayable move by move.
 *
 * Read-only by design: the server has already scored this puzzle and there is no endpoint to
 * re-answer one. The value here is seeing the LINE, particularly for a puzzle that was skipped —
 * the client never received that line while playing, and the answer you did not find is the one
 * most worth looking at.
 *
 * The whole line is derived from `fen` plus `[setupMove, ...movesPlayed]`, which for a finished
 * puzzle is complete (see confirmedMoves on the server). Positions are computed by replaying
 * from the start rather than kept as a list of boards, so stepping backwards is the same code
 * path as stepping forwards and cannot drift from it.
 */
export function AcademyPuzzleReview({ puzzle, size, exitLabel, onExit }: AcademyPuzzleReviewProps) {
  const { definitions } = useGameCatalog();
  const line = useMemo(() => [puzzle.setupMove, ...puzzle.movesPlayed], [puzzle]);

  // Plies APPLIED, so 0 is the position before the opponent's setup move and `line.length` is
  // the end. Opens at 1 — the puzzle as it was posed, which is where a player was asked to
  // think, not the pre-setup position they never saw.
  const [ply, setPly] = useState(1);

  const pieces = useMemo(() => {
    const start = parsePlacement(puzzle.fen);
    return line.slice(0, ply).reduce(applyUci, start);
  }, [puzzle.fen, line, ply]);

  /**
   * The checked king, so a reviewed line that ends in mate SHOWS the mate.
   *
   * This was missing when review was built, which meant the most instructive frame of a mating
   * puzzle — the final position — looked like any other. It needs the piece definitions, hence the
   * catalog: `isInCheck` works from movement rules, not from a server flag.
   *
   * Until the catalog loads, `defs` is empty and no check is found. That degrades to "no highlight"
   * rather than to a wrong one, and resolves itself a moment later.
   */
  const standardDef = definitions.find((d) => d.id === "standard");
  const defs = useMemo(() => {
    const map = new Map<PieceType, PieceDefinition>();
    if (standardDef) {
      for (const d of standardDef.pieces) {
        map.set(d.name.toLowerCase() as PieceType, d);
      }
    }
    return map;
  }, [standardDef]);
  const checkSquare = useMemo(() => checkedKingSquare(pieces, puzzle.solverColor, defs), [pieces, puzzle.solverColor, defs]);

  const lastMove = ply > 0 ? lastMoveOf(line[ply - 1]) : null;
  const atStart = ply <= 1;
  const atEnd = ply >= line.length;
  // The line alternates from the opponent's setup move, so odd indices are the solver's.
  const lastWasSolver = ply > 0 && (ply - 1) % 2 === 1;
  const solved = puzzle.outcome === "SOLVED";

  return (
    <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 2, alignItems: "flex-start" }}>
      <Box sx={{ flexShrink: 0, width: { xs: "100%", md: BOARD_WIDTH }, maxWidth: BOARD_WIDTH }}>
        <Board
          pieces={pieces}
          orientation={puzzle.solverColor}
          maxSquareSize={SQUARE_SIZE}
          lastMove={lastMove}
          checkSquare={checkSquare}
          // No onSquareClick and no canDragFrom: this position is history, and a board that
          // accepted a move here would imply the puzzle could still be answered.
        />
      </Box>

      <GamePanel inset={10} surface={SURFACE_800} sx={{ flex: 1, minWidth: PANEL_MIN_WIDTH, isolation: "isolate" }}>
        <Typography sx={{ ...LABEL_SX, color: ACCENT_BRIGHT }}>Reviewing</Typography>
        <Typography sx={{ color: TEXT_PRIMARY, fontSize: "1.1rem", fontWeight: 700 }}>
          Puzzle {puzzle.ordinal} of {size}
        </Typography>
        <Typography sx={{ color: solved ? COLOR_SUCCESS : COLOR_ERROR, fontSize: "0.9rem", fontWeight: 700, mt: 0.25 }}>
          {solved ? "Solved" : "Skipped"}
          <Box component="span" sx={{ color: TEXT_MUTED, fontWeight: 400 }}>
            {" · "}
            {puzzle.rating} rated
          </Box>
        </Typography>

        <Stack direction="row" sx={{ gap: 3, mt: 1.5 }}>
          <Box>
            <Typography sx={{ ...LABEL_SX, color: TEXT_MUTED }}>Misses</Typography>
            <Typography sx={{ ...FIGURE_SX, color: puzzle.wrongMoves > 0 ? COLOR_ERROR : TEXT_SECONDARY }}>
              {puzzle.wrongMoves}
            </Typography>
          </Box>
          <Box>
            <Typography sx={{ ...LABEL_SX, color: TEXT_MUTED }}>Hints</Typography>
            <Typography sx={{ ...FIGURE_SX, color: puzzle.hintLevel > 0 ? COLOR_ERROR : TEXT_SECONDARY }}>
              {puzzle.hintLevel} / 2
            </Typography>
          </Box>
        </Stack>

        {/* The stepper. `ply` counts moves APPLIED, so the label counts from the setup move and
            names whose move it was — the line alternates, and without that a reviewer has to
            work out which half of it they were responsible for. */}
        <Box sx={{ mt: 2, pt: 2, borderTop: `1px solid ${SURFACE_BORDER}` }}>
          <Typography sx={{ ...LABEL_SX, color: TEXT_MUTED }}>Line</Typography>
          <Typography sx={{ color: TEXT_PRIMARY, fontSize: "0.95rem", fontWeight: 700, mt: 0.25 }}>
            Move {ply} of {line.length}
            <Box component="span" sx={{ color: lastWasSolver ? ACCENT_BRIGHT : TEXT_MUTED, fontWeight: 400 }}>
              {" · "}
              {ply === 0 ? "before the setup move" : lastWasSolver ? "your move" : "opponent"}
            </Box>
          </Typography>
          <Typography sx={{ color: TEXT_MUTED, fontFamily: FONT.numeric, fontSize: "0.85rem", mt: 0.25 }}>
            {ply > 0 ? line[ply - 1] : "—"}
          </Typography>

          {/* The same four icon controls the game-history move list uses, and deliberately so:
              stepping a line is stepping a line, and a player who has scrubbed through one of their
              own games should not have to learn a second vocabulary here.

              `size="small"` icons with the shared disabled tint — the labels are on aria-label
              rather than on screen, which is what lets four controls sit in a 260px panel. */}
          <Stack direction="row" sx={{ justifyContent: "center", gap: 0.5, mt: 1.5 }}>
            <IconButton size="small" disabled={atStart} onClick={() => setPly(1)} sx={NAV_SX} aria-label="Start">
              <FirstPageRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton
              size="small"
              disabled={atStart}
              onClick={() => setPly((n) => Math.max(1, n - 1))}
              sx={NAV_SX}
              aria-label="Previous move"
            >
              <ChevronLeftRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton
              size="small"
              disabled={atEnd}
              onClick={() => setPly((n) => Math.min(line.length, n + 1))}
              sx={NAV_SX}
              aria-label="Next move"
            >
              <ChevronRightRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton size="small" disabled={atEnd} onClick={() => setPly(line.length)} sx={NAV_SX} aria-label="End">
              <LastPageRoundedIcon fontSize="small" />
            </IconButton>
          </Stack>
        </Box>

        {/* The way out, and it is deliberately the only PRIMARY button here: the risk with review
            is a player thinking they have lost their place in the session. */}
        <Box sx={{ mt: 2, justifyContent: "center" }}>
          <GameButton variant="primary" size="medium" onClick={onExit}>
            {exitLabel}
          </GameButton>
        </Box>
      </GamePanel>
    </Stack>
  );
}

/**
 * Copied from MoveHistory's `navSx` rather than imported, because it is defined inside that
 * component. The disabled tint matters: MUI's default disabled colour is near-black and vanishes on
 * these surfaces, so a control at the end of the line would look absent rather than unavailable.
 */
const NAV_SX = { color: TEXT_SECONDARY, "&.Mui-disabled": { color: "rgba(255,235,190,0.15)" } };

const LABEL_SX = {
  fontSize: "0.72rem",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase" as const,
};

const FIGURE_SX = {
  fontFamily: FONT.numeric,
  fontSize: "1.1rem",
  fontWeight: 700,
};
