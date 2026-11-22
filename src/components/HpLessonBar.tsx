import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Stack, Typography } from "@mui/material";
import MenuBookRoundedIcon from "@mui/icons-material/MenuBookRounded";
import { GameDialog } from "./GameDialog";
import { GameButton } from "./GameButton";
import { HpLessonSteps } from "./HpLessonSteps";
import { HpConceptCard } from "./HpConceptCard";
import { hpConceptFor } from "../data/hpConcepts";
import { hpThemeLabel } from "../data/hpPuzzleThemes";
import type { HpTutorialLessonDetail } from "../api/hpTutorial";
import {
  ACCENT_COOL,
  ACCENT_GREEN,
  SURFACE_700,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

const COURSE_PATH = "/learn/hp-tutorial";

interface HpLessonBarProps {
  theme: string;
  /** Null while the lesson is still loading — the bar renders its frame anyway. */
  lesson: HpTutorialLessonDetail | null;
  /** The puzzle currently on the board. */
  puzzleId: string;
  onOpenPuzzle: (puzzleId: string) => void;
}

/**
 * The lesson, above the board it belongs to.
 *
 * Replaces a separate lesson page. That page listed five puzzles and made the
 * player click one to reach a board — a whole screen whose only job was to be
 * left. Here the lesson is a strip: where you are, what is done, and one click
 * to any other puzzle, with the teaching one disclosure away.
 *
 * The concept card starts OPEN when nothing in the lesson is solved yet and
 * closed afterwards. A first-time visitor should meet the explanation without
 * hunting for it; someone on puzzle four has read it and wants the board.
 */
export function HpLessonBar({ theme, lesson, puzzleId, onOpenPuzzle }: HpLessonBarProps) {
  const concept = hpConceptFor(theme);
  const untouched = (lesson?.solved ?? 0) === 0;
  const [open, setOpen] = useState(false);

  /**
   * Offer the explanation once per LESSON, not once per puzzle.
   *
   * The card is lesson-level content — all five puzzles show the same one — so
   * a per-puzzle toggle was wrong in both directions: a player who had not read
   * it had to go find it, and one who had got the same prompt four more times.
   * Keyed on the theme, and only while nothing in the lesson is solved yet.
   *
   * `untouched` is false until the lesson query lands, which is why this waits
   * on `lesson` rather than firing on mount: without that, the dialog would
   * never open on a cold load, since the first render always looks untouched.
   */
  const [introduced, setIntroduced] = useState<string | null>(null);
  useEffect(() => {
    if (!concept || !lesson || introduced === theme) {
      return;
    }
    setIntroduced(theme);
    if (untouched) {
      setOpen(true);
    }
  }, [concept, lesson, introduced, theme, untouched]);

  return (
    <Box>
      {/* ONE row for the whole lesson: back link, name, steps, explanation.
          The board below is sized from whatever vertical space this leaves, so
          every line here is a line off the board — the two-row version cost it
          about 35px for nothing the eye needed separated. */}
      <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, flexWrap: "wrap", rowGap: 1 }}>
        <Typography
          component={RouterLink}
          to={COURSE_PATH}
          sx={{ color: ACCENT_COOL, textDecoration: "none", fontSize: "0.85rem", fontWeight: 600, flexShrink: 0 }}
        >
          ← Tutorial
        </Typography>
        <Typography variant="h6" sx={{ fontWeight: 700, color: TEXT_PRIMARY, flexShrink: 0 }}>
          {hpThemeLabel(theme)}
        </Typography>

        {lesson && lesson.puzzles.length > 0 && (
          <HpLessonSteps puzzles={lesson.puzzles} puzzleId={puzzleId} onOpenPuzzle={onOpenPuzzle} />
        )}

        {lesson && (
          <Typography sx={{ color: lesson.clear ? ACCENT_GREEN : TEXT_MUTED, fontSize: "0.85rem", fontWeight: 600 }}>
            {lesson.clear ? "Lesson complete" : `${lesson.solved} of ${lesson.total}`}
          </Typography>
        )}

        {concept && (
          <Box
            component="button"
            type="button"
            onClick={() => setOpen(true)}
            sx={{
              px: 1.25,
              py: 0.5,
              display: "flex",
              alignItems: "center",
              gap: 0.6,
              font: "inherit",
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
              color: TEXT_SECONDARY,
              backgroundColor: "transparent",
              border: `1px solid ${SURFACE_BORDER}`,
              borderRadius: "6px",
              "&:hover": { backgroundColor: SURFACE_700, color: TEXT_PRIMARY },
            }}
          >
            <MenuBookRoundedIcon sx={{ fontSize: 17 }} />
            How this works
          </Box>
        )}
      </Stack>

      {/* A dialog, not an inline panel. The solve page is fixed-height with no
          scroll, so an open card competed with the board for the same pixels —
          and this is the most valuable content in the tutorial, which should
          not be the thing that gets squeezed. Over the page it gets the room
          to be read properly, and the board keeps its full height. */}
      {concept && (
        <GameDialog
          open={open}
          onClose={() => setOpen(false)}
          maxWidth="md"
          title={hpThemeLabel(theme)}
          subtitle="How this works"
        >
          <HpConceptCard concept={concept} />
          <Stack direction="row" sx={{ justifyContent: "flex-end", mt: 2 }}>
            <GameButton onClick={() => setOpen(false)} sx={{ px: 3 }}>
              {untouched ? "Start solving" : "Got it"}
            </GameButton>
          </Stack>
        </GameDialog>
      )}
    </Box>
  );
}
