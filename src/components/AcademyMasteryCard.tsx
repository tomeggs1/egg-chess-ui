import { useNavigate } from "react-router-dom";
import { Box, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import { useAcademyOverview } from "../hooks/useAcademy";
import GoldStar from "../assets/images/gold-star.webp";
import { ACCENT_PRIMARY, SURFACE_800, TEXT_MUTED, TEXT_PRIMARY } from "../constants";

/**
 * Dashboard teaser for Puzzle Academy progress: how many themes the player has
 * actually started, out of the full 55. `useAcademyOverview()` already powers
 * the Academy hall pages, so this is pure aggregation — no new endpoint.
 *
 * Counts started (in-progress + mastered), not mastery points, to match "Bots
 * Explored" next to it — both cards measure participation, not skill. Clicking
 * goes straight to the Academy (unlike the bot card's roster panel — there's
 * nothing here that needs a "which theme" picker of its own, since the
 * Academy's own pages already are that picker).
 */
export function AcademyMasteryCard() {
  const { data: overview } = useAcademyOverview();
  const navigate = useNavigate();

  const started = overview ? overview.inProgressThemes + overview.masteredThemes : 0;

  return (
    <GamePanel
      inset={2}
      surface={SURFACE_800}
      role={overview ? "button" : undefined}
      tabIndex={overview ? 0 : undefined}
      onClick={overview ? () => navigate("/puzzles/academy") : undefined}
      onKeyDown={
        overview
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                navigate("/puzzles/academy");
              }
            }
          : undefined
      }
      sx={{
        minWidth: 150,
        borderRadius: 0,
        cursor: overview ? "pointer" : "default",
        "&:hover": overview ? { borderColor: ACCENT_PRIMARY } : undefined,
      }}
    >
      <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
        Puzzle Themes Explored
      </Typography>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.6, mt: 0.25 }}>
        <Typography variant="h5" sx={{ fontWeight: 700, color: TEXT_PRIMARY, fontVariantNumeric: "tabular-nums" }}>
          {overview ? `${started}/${overview.totalThemes}` : "—"}
        </Typography>
        {overview && <Box component="img" src={GoldStar} alt="" aria-hidden sx={{ width: 16, height: "auto" }} />}
      </Box>
    </GamePanel>
  );
}
