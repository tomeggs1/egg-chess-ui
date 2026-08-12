import { Box, CircularProgress, Stack, Typography } from "@mui/material";
import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AcademyMasteryBand } from "../components/AcademyMasteryBand";
import { AcademyResumeBanner } from "../components/AcademyResumeBanner";
import { AcademyPathCards } from "../components/AcademyPathCards";
import { PuzzleRatingPlaque } from "../components/PuzzleRatingPlaque";
import { useAuth } from "../auth/AuthContext";
import { useAcademyOverview } from "../hooks/useAcademy";
import { ACADEMY_SESSION_PATH } from "../data/academyHalls";
import { COLOR_ERROR, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";
// Still the old explorer emblem — kept deliberately through the rename to Puzzle
// Academy. Replace the asset itself when new art exists, not this import.
import PuzzleAcademyEmblem from "../assets/images/puzzle-explorer-large.webp";

/** Matches the other dashboard-ish pages rather than the wide board pages. */
const PAGE_MAX_WIDTH = 1000;

/**
 * Puzzle Academy — mastery across 55 themes, earned in 10-puzzle training
 * sessions. A theme is picked in two steps (phase, then a phase-specific theme)
 * with difficulty chosen per session.
 *
 * Built one band at a time. Present so far: the mastery summary. Still to come:
 * the "continue" row, the three hall cards, the halls themselves and the session
 * view.
 *
 * Every Academy endpoint is per-player, so the whole page requires a session —
 * hence the redirect rather than a signed-out variant.
 */
export default function PuzzleAcademyPage() {
  // The route is wrapped in RequireAuth, so a session is guaranteed here.
  const { isAuthenticated } = useAuth();
  const { data: overview, isLoading, isError } = useAcademyOverview(isAuthenticated);

  // No argument: the server has exactly one active session and the session view fetches
  // it itself, so an id here would imply there could be others.
  const navigate = useNavigate();
  const resumeSession = useCallback(() => navigate(ACADEMY_SESSION_PATH), [navigate]);

  return (
    <Box sx={{ maxWidth: PAGE_MAX_WIDTH }}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 2 }}>
        {/* Decorative — the heading beside it already names the page. */}
        <Box
          component="img"
          src={PuzzleAcademyEmblem}
          alt=""
          aria-hidden
          sx={{ width: 72, height: 72, flexShrink: 0, objectFit: "contain", display: "block" }}
        />
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
            Puzzle Academy
          </Typography>
          <Typography variant="body2" sx={{ color: TEXT_SECONDARY, mt: 0.5 }}>
            Train. Master. Become Unstoppable. Earn mastery across 55 themes in 10-puzzle sessions.
          </Typography>
        </Box>
        {/* Right-aligned via ml:auto rather than a spacer, and only once the overview lands —
            a placeholder rating would be a number the player might believe. */}
        {overview && (
          <Box sx={{ ml: "auto", flexShrink: 0, display: { xs: "none", sm: "block" } }}>
            <PuzzleRatingPlaque
              rating={overview.puzzleRating}
              puzzlesRated={overview.puzzlesRated}
              provisional={overview.puzzleRatingProvisional}
            />
          </Box>
        )}
      </Stack>

      <Box sx={{ mt: 3 }}>
        {isLoading && (
          <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, py: 2 }}>
            <CircularProgress size={20} sx={{ color: TEXT_SECONDARY }} />
            <Typography sx={{ color: TEXT_SECONDARY }}>Loading your progress…</Typography>
          </Stack>
        )}
        {isError && (
          <Typography sx={{ color: COLOR_ERROR }}>
            Couldn't load your Academy progress. Try again in a moment.
          </Typography>
        )}
        {overview && <AcademyMasteryBand overview={overview} />}
      </Box>

      {/* AFTER the mastery band, not before it. The band is the page's headline — where the
          player stands overall — and an unfinished session is a call to action that follows
          from it. It still precedes "Choose your path", so a live session is seen before a
          new hall is picked.

          Also rendered here and not only in the halls, because the dashboard is where a
          returning player lands. */}
      {overview?.activeSession && (
        <Box sx={{ mt: 3 }}>
          <AcademyResumeBanner session={overview.activeSession} onResume={resumeSession} />
        </Box>
      )}

      {/* Rendered outside the overview guard on purpose: the three halls are
          fixed, so their art and names shouldn't blank while progress loads.
          `overview` is optional — the cards hide just their mastery line until it
          arrives. */}
      <Box sx={{ mt: 4 }}>
        <AcademyPathCards overview={overview} />
      </Box>
    </Box>
  );
}
