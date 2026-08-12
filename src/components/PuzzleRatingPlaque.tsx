import { Box, Stack, Tooltip, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import {
  ACCENT_PRIMARY,
  FONT,
  SURFACE_900,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

interface PuzzleRatingPlaqueProps {
  rating: number;
  puzzlesRated: number;
  provisional: boolean;
}

/**
 * The player's puzzle rating, as a compact plaque for the Academy header.
 *
 * Kept OUT of the mastery band deliberately. That band is five sections of one idea — overall
 * mastery and the 55 themes broken down by state — and all of it only ever rises. A rating is a
 * different kind of number: it measures skill, it can fall, and it moves on days the player
 * never opens the Academy (the daily puzzle feeds it too). Sitting it beside "Mastered: 12"
 * would invite reading it as another cumulative total.
 *
 * A provisional rating is labelled rather than hidden. Hiding it would leave a new solver with
 * no idea the number exists; showing it bare would make its early swings look broken.
 *
 * Note what is NOT shown: how many more puzzles until the rating settles. That floor is a server
 * constant (PuzzleRatingService.MIN_RATED_PUZZLES) and the overview doesn't send it, so printing
 * a denominator here would mean hardcoding it — the same drift the mastery ladder is kept
 * server-side to avoid. The Rankings page states the figure, where the response carries it.
 */
export function PuzzleRatingPlaque({ rating, puzzlesRated, provisional }: PuzzleRatingPlaqueProps) {
  return (
    <Tooltip
      title={
        provisional
          ? "Your puzzle rating, from the Daily Puzzle and Academy sessions. Still settling — it moves in big steps until you've rated enough puzzles."
          : "Your puzzle rating, from the Daily Puzzle and Academy sessions. Unlike mastery, it can go down."
      }
      placement="bottom"
    >
      <Box>
        <GamePanel inset={2} surface={SURFACE_900} sx={{ borderRadius: 0, isolation: "isolate", minWidth: 168 }}>
          <Stack sx={{ alignItems: "center", gap: 0 }}>
            <Typography
              sx={{
                color: ACCENT_PRIMARY,
                fontSize: "0.68rem",
                letterSpacing: "0.09em",
                fontWeight: 700,
                textTransform: "uppercase",
              }}
            >
              Puzzle Rating
            </Typography>
            <Typography
              sx={{
                fontFamily: FONT.numeric,
                fontSize: "2.1rem",
                fontWeight: 700,
                lineHeight: 1.15,
                // Muted while provisional, so the figure doesn't assert more than it knows.
                color: provisional ? TEXT_SECONDARY : TEXT_PRIMARY,
              }}
            >
              {rating}
            </Typography>
            <Typography sx={{ color: TEXT_MUTED, fontSize: "0.72rem", letterSpacing: "0.03em" }}>
              {provisional
                ? `Provisional · ${puzzlesRated} rated`
                : `${puzzlesRated.toLocaleString()} rated`}
            </Typography>
          </Stack>
        </GamePanel>
      </Box>
    </Tooltip>
  );
}
