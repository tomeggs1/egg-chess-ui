import { useState } from "react";
import { Box, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import { GameDialog } from "./GameDialog";
import { BotRosterGrid } from "./BotRoster";
import StartGameDialog from "./StartGameDialog";
import { useBots } from "../hooks/useBots";
import { OpponentType } from "../data/types";
import GoldStar from "../assets/images/gold-star.webp";
import { ACCENT_PRIMARY, SURFACE_800, TEXT_MUTED, TEXT_PRIMARY } from "../constants";

/**
 * Dashboard teaser for bot mastery: how many bots the player has actually
 * played, out of the roster. `useBots()` already carries each bot's `stars`
 * for the signed-in player (it powers BotSelect's per-bot row), so this is
 * pure aggregation — no new endpoint.
 *
 * Counts PLAYED (stars >= 1), not stars earned. A stars-earned ratio tops out
 * at needing to beat the Master/Grandmaster bots for full credit, which most
 * players never will regardless of how much they play — this counts trying a
 * bot, not beating it, so everyone can fill the card just by working through
 * the roster.
 *
 * Clicking it opens the same bot-roster grid BotSelect uses (see BotRoster.tsx),
 * and picking a bot there jumps straight to StartGameDialog with that bot
 * preselected — confirming variant/clock stays a real decision, only "which
 * bot" is skipped.
 */
export function BotMasteryCard() {
  const { data: bots } = useBots();
  const [panelOpen, setPanelOpen] = useState(false);
  const [presetBot, setPresetBot] = useState<string | null>(null);
  const [startGameOpen, setStartGameOpen] = useState(false);

  // An empty list means bots aren't configured in this environment at all —
  // a different situation from "played none yet", and not worth a card for.
  if (bots && bots.length === 0) {
    return null;
  }

  const played = (bots ?? []).filter((b) => b.stars > 0).length;
  const total = (bots ?? []).length;

  return (
    <>
      <GamePanel
        inset={2}
        surface={SURFACE_800}
        role={bots ? "button" : undefined}
        tabIndex={bots ? 0 : undefined}
        onClick={bots ? () => setPanelOpen(true) : undefined}
        onKeyDown={
          bots
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setPanelOpen(true);
                }
              }
            : undefined
        }
        sx={{
          minWidth: 150,
          borderRadius: 0,
          cursor: bots ? "pointer" : "default",
          "&:hover": bots ? { borderColor: ACCENT_PRIMARY } : undefined,
        }}
      >
        <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
          Bots Explored
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.6, mt: 0.25 }}>
          <Typography variant="h5" sx={{ fontWeight: 700, color: TEXT_PRIMARY, fontVariantNumeric: "tabular-nums" }}>
            {bots ? `${played}/${total}` : "—"}
          </Typography>
          {bots && <Box component="img" src={GoldStar} alt="" aria-hidden sx={{ width: 16, height: "auto" }} />}
        </Box>
      </GamePanel>

      <GameDialog
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        title="Bots"
        subtitle="Pick an opponent to play again, or try one you haven't yet."
        maxWidth="sm"
      >
        <BotRosterGrid
          bots={bots ?? []}
          onSelect={(code) => {
            setPresetBot(code);
            setPanelOpen(false);
            setStartGameOpen(true);
          }}
        />
      </GameDialog>

      <StartGameDialog
        open={startGameOpen}
        onClose={() => setStartGameOpen(false)}
        opponentType={OpponentType.BOT}
        presetBot={presetBot}
      />
    </>
  );
}
