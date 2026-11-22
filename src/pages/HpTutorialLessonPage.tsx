import { Navigate, Link as RouterLink, useParams } from "react-router-dom";
import { CircularProgress, Link, Stack, Typography } from "@mui/material";
import { useHpTutorialLesson } from "../hooks/useHpTutorial";
import { hpThemeDef } from "../data/hpPuzzleThemes";
import { TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";

const COURSE_PATH = "/learn/hp-tutorial";

/**
 * A lesson has no page of its own — it resolves to a puzzle.
 *
 * There WAS a lesson page here: a list of five puzzles whose only purpose was
 * to be clicked through to a board. It cost a screen and a decision to reach
 * the thing the player came for. The lesson now lives as a strip above the
 * board itself (HpLessonBar), so this route exists only to pick which puzzle
 * to open.
 *
 * Redirects with `replace`, so Back from a puzzle returns to the COURSE rather
 * than bouncing through this resolver and straight back into the puzzle.
 */
export default function HpTutorialLessonPage() {
  const { theme = "" } = useParams();
  const { data: lesson, isLoading, isError } = useHpTutorialLesson(theme);
  const def = hpThemeDef(theme);

  if (isLoading) {
    return (
      <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, py: 6 }}>
        <CircularProgress size={20} sx={{ color: TEXT_SECONDARY }} />
        <Typography sx={{ color: TEXT_SECONDARY }}>Opening the lesson…</Typography>
      </Stack>
    );
  }

  // An unknown slug 404s server-side; a genuine failure looks the same to the
  // player, and the way out is the same either way.
  if (isError || !lesson || !def || lesson.puzzles.length === 0) {
    return (
      <section>
        <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700, mb: 1 }}>Lesson not found</Typography>
        <Typography sx={{ color: TEXT_SECONDARY }}>
          That lesson isn’t part of the course.{" "}
          <Link component={RouterLink} to={COURSE_PATH} underline="hover">
            Back to the tutorial
          </Link>
          .
        </Typography>
      </section>
    );
  }

  // The first unsolved puzzle, or — once the lesson is clear — its first, so
  // revisiting a finished lesson opens at the start rather than nowhere.
  const target = lesson.resume?.puzzleId ?? lesson.puzzles[0].puzzleId;
  return <Navigate to={`${COURSE_PATH}/${theme}/${target}`} replace />;
}
