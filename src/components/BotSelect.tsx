import { useState } from "react";
import { Box, CircularProgress, Popover, Stack, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { PlayerAvatar } from "./PlayerAvatar";
import { BotRosterGrid } from "./BotRoster";
import type { BotSummary } from "../api/bots";
import {
  ACCENT_PRIMARY,
  BORDER_WIDTH,
  RADIUS,
  SURFACE_800,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
} from "../constants";

interface BotSelectProps {
  bots: BotSummary[];
  loading?: boolean;
  /** The selected bot's code, or null when nothing is chosen yet. */
  value: string | null;
  onChange: (code: string) => void;
}

/**
 * Choose a bot opponent: a compact field showing who's selected, opening a panel
 * of the whole roster grouped by difficulty.
 *
 * <p>Collapsed, it matches the friend selector next to it — a small rimmed avatar
 * and a name — so the two ways of choosing an opponent read as the same kind of
 * control. Expanded, the grouping is the point: thirteen bots in one flat list is
 * a scroll with no shape, where by level it's five short shelves you can take in
 * at a glance, and it gives per-bot progress markers somewhere to live later.
 */
export function BotSelect({ bots, loading, value, onChange }: BotSelectProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const selected = bots.find((bot) => bot.code === value) ?? null;

  if (loading) {
    return (
      <Stack direction="row" sx={{ alignItems: "center", gap: "10px", height: "40px" }}>
        <CircularProgress size={18} sx={{ color: ACCENT_PRIMARY }} />
        <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
          Finding opponents…
        </Typography>
      </Stack>
    );
  }

  // An empty roster means the backend has no engine configured — a real state,
  // not a failure, so it reads as an absence rather than an error.
  if (bots.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: TEXT_MUTED, py: "10px" }}>
        No bots are available right now.
      </Typography>
    );
  }

  return (
    <>
      <Box
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-expanded={anchor != null}
        onClick={(event) => setAnchor(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setAnchor(event.currentTarget);
          }
        }}
        sx={{
          minWidth: "250px",
          height: "40px",
          px: "10px",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          cursor: "pointer",
          borderRadius: `${RADIUS.md}px`,
          border: `1px solid ${SURFACE_BORDER}`,
          backgroundColor: SURFACE_800,
          "&:hover": { borderColor: ACCENT_PRIMARY },
          "&:focus-visible": { outline: `2px solid ${ACCENT_PRIMARY}`, outlineOffset: "2px" },
        }}
      >
        {selected ? (
          <>
            <PlayerAvatar username={selected.username} avatarKey={selected.avatarKey} size={24} rim />
            <Typography variant="body2" sx={{ color: TEXT_PRIMARY }}>
              {selected.username}
            </Typography>
            {selected.displayRating != null && (
              <Typography variant="caption" sx={{ color: TEXT_MUTED }}>
                {selected.displayRating}
              </Typography>
            )}
          </>
        ) : (
          <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
            Choose an opponent
          </Typography>
        )}
        <ExpandMoreRoundedIcon fontSize="small" sx={{ color: TEXT_MUTED, ml: "auto" }} />
      </Box>

      <Popover
        open={anchor != null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          paper: {
            sx: {
              mt: "6px",
              p: "12px",
              // Tall enough for all five shelves on a normal window; scrolls
              // rather than growing past the viewport on a short one.
              maxHeight: "min(80vh, 720px)",
              backgroundColor: SURFACE_800,
              backgroundImage: "none",
              border: `${BORDER_WIDTH}px solid ${SURFACE_BORDER}`,
              borderRadius: `${RADIUS.lg}px`,
            },
          },
        }}
      >
        <BotRosterGrid
          bots={bots}
          selectedCode={value}
          onSelect={(code) => {
            onChange(code);
            setAnchor(null);
          }}
        />
      </Popover>
    </>
  );
}
