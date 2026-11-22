import { Box, Stack, Tooltip } from "@mui/material";
import type { HpTutorialLessonPuzzle } from "../api/hpTutorial";
import StatusComplete from "../assets/images/puzzle-status-complete.webp";
import StatusCurrent from "../assets/images/puzzle-status-current.webp";
import { SURFACE_600, SURFACE_BORDER, TEXT_MUTED, TEXT_SECONDARY } from "../constants";

/**
 * The Academy's painted badges, at a size tuned for a row of five above a
 * board rather than a ten-step session panel.
 *
 * `current` is a SHIELD and `solved` a disc, so they need different boxes to
 * read as the same mass — a shield inscribed in a square covers less of it
 * than a circle does. The 1.18 ratio is the Academy's own, measured there for
 * exactly this pair.
 */
const BADGE_SOLVED = 26;
const BADGE_CURRENT = Math.round(BADGE_SOLVED * 1.18);

/**
 * Dot diameter for a puzzle not yet solved.
 *
 * Flat and grey while solved steps are painted: the row's job is to show what
 * is DONE, and an unplayed puzzle is the absence of that rather than a second
 * kind of badge. Smaller than the painted disc's box because that art carries
 * its own internal margin, so 20 flat ≈ 26 painted.
 */
const DOT = 20;

/**
 * The numeral on a painted badge — the Academy's own treatment.
 *
 * Light rather than dark, because both painted centres are deep (the green
 * disc ~58, the shield near-black ~30). The shadow is what keeps it readable
 * over each badge's own lit top arc.
 */
const ART_NUMERAL = {
  color: "#f4ecdc",
  textShadow: "0 1px 2px rgba(0, 0, 0, 0.95), 0 0 4px rgba(0, 0, 0, 0.6)",
};

/**
 * Numeral sizes, per step kind rather than one shared value.
 *
 * They scale with the mark, not with each other: 11 on a 20px dot is already
 * at the floor for a digit, while 13 on the 26px disc and 15 on the 31px
 * shield keep the same proportion the Academy's 42px steps use.
 */
const NUMERAL_DOT = 11;
const NUMERAL_SOLVED = 13;
const NUMERAL_CURRENT = 15;

/** Centres a numeral over a badge image without affecting its layout box. */
const OVERLAY = {
  position: "absolute" as const,
  inset: 0,
  display: "grid",
  placeItems: "center",
  pointerEvents: "none" as const,
  fontWeight: 700,
  lineHeight: 1,
};

/** Gap between steps. No connectors: five marks read as a sequence without them. */
const GAP = 8;

interface HpLessonStepsProps {
  puzzles: HpTutorialLessonPuzzle[];
  /** The puzzle on the board. */
  puzzleId: string;
  onOpenPuzzle: (puzzleId: string) => void;
}

/**
 * Five puzzles as a compact row: where you are, and what is done.
 *
 * Deliberately NOT PuzzleSessionStatus. That component carries numbered
 * badges, progress connectors and a finish shield, all sized for a ten-step
 * session panel — reused here it crowded a board that has to share the
 * viewport with it. This keeps its art and drops its furniture.
 */
export function HpLessonSteps({ puzzles, puzzleId, onOpenPuzzle }: HpLessonStepsProps) {
  const solvedCount = puzzles.filter((p) => p.status === "SOLVED").length;

  return (
    <Stack
      direction="row"
      role="img"
      aria-label={`Puzzle ${puzzles.findIndex((p) => p.puzzleId === puzzleId) + 1} of ${
        puzzles.length
      }. ${solvedCount} solved.`}
      sx={{ alignItems: "center", gap: `${GAP}px` }}
    >
      {puzzles.map((puzzle) => {
        const active = puzzle.puzzleId === puzzleId;
        const solved = puzzle.status === "SOLVED";

        // The current puzzle is the badge whether or not it is solved: the row
        // answers "where am I" first, and a solved current puzzle that showed
        // as a plain green dot would leave that question unanswered.
        if (active) {
          return (
            <Box
              key={puzzle.puzzleId}
              aria-hidden
              sx={{ position: "relative", width: BADGE_CURRENT, height: BADGE_CURRENT, flexShrink: 0 }}
            >
              <Box
                component="img"
                src={StatusCurrent}
                alt=""
                sx={{ width: "100%", height: "100%", display: "block", objectFit: "contain" }}
              />
              <Box sx={{ ...OVERLAY, ...ART_NUMERAL, fontSize: NUMERAL_CURRENT }}>{puzzle.index}</Box>
            </Box>
          );
        }

        if (solved) {
          return (
            <Tooltip
              key={puzzle.puzzleId}
              title={`${puzzle.index}. ${puzzle.name} — solved`}
              arrow
              enterDelay={400}
              enterNextDelay={400}
            >
              <Box
                component="button"
                type="button"
                onClick={() => onOpenPuzzle(puzzle.puzzleId)}
                aria-label={`Review puzzle ${puzzle.index}, ${puzzle.name}, solved`}
                sx={{
                  position: "relative",
                  width: BADGE_SOLVED,
                  height: BADGE_SOLVED,
                  flexShrink: 0,
                  p: 0,
                  border: "none",
                  background: "none",
                  appearance: "none",
                  cursor: "pointer",
                  display: "block",
                  transition: "transform 0.15s ease",
                  "&:hover": { transform: "scale(1.1)" },
                }}
              >
                <Box
                  component="img"
                  src={StatusComplete}
                  alt=""
                  aria-hidden
                  sx={{ width: "100%", height: "100%", display: "block", objectFit: "contain" }}
                />
                <Box aria-hidden sx={{ ...OVERLAY, ...ART_NUMERAL, fontSize: NUMERAL_SOLVED }}>
                  {puzzle.index}
                </Box>
              </Box>
            </Tooltip>
          );
        }

        return (
          <Tooltip
            key={puzzle.puzzleId}
            title={`${puzzle.index}. ${puzzle.name}`}
            arrow
            enterDelay={400}
            enterNextDelay={400}
          >
            <Box
              component="button"
              type="button"
              onClick={() => onOpenPuzzle(puzzle.puzzleId)}
              aria-label={`Go to puzzle ${puzzle.index}, ${puzzle.name}`}
              sx={{
                width: DOT,
                height: DOT,
                flexShrink: 0,
                p: 0,
                appearance: "none",
                borderRadius: "50%",
                cursor: "pointer",
                display: "grid",
                placeItems: "center",
                font: "inherit",
                fontSize: NUMERAL_DOT,
                fontWeight: 700,
                lineHeight: 1,
                // Dark text on the grey fill, the opposite of the painted
                // badges: this centre is light where theirs are deep.
                color: TEXT_SECONDARY,
                backgroundColor: SURFACE_600,
                border: `1px solid ${SURFACE_BORDER}`,
                transition: "background-color 0.15s ease, transform 0.15s ease",
                "&:hover": { backgroundColor: TEXT_MUTED, transform: "scale(1.1)" },
              }}
            >
              {puzzle.index}
            </Box>
          </Tooltip>
        );
      })}
    </Stack>
  );
}
