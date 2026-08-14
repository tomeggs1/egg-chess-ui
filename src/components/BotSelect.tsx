import { useState } from "react";
import { Box, CircularProgress, Popover, Stack, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { PlayerAvatar } from "./PlayerAvatar";
import { MasteryStars } from "./MasteryStars";
import type { BotLevel, BotSummary } from "../api/bots";
import { GILT_RULE } from "../theme/tokens";
import {
  ACCENT_PRIMARY,
  BORDER_WIDTH,
  RADIUS,
  SURFACE_700,
  SURFACE_800,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

interface BotSelectProps {
  bots: BotSummary[];
  loading?: boolean;
  /** The selected bot's code, or null when nothing is chosen yet. */
  value: string | null;
  onChange: (code: string) => void;
}

/** Display order and labels; the same ladder puzzle difficulty uses. */
const LEVELS: { key: BotLevel; label: string }[] = [
  { key: "BEGINNER", label: "Beginner" },
  { key: "INTERMEDIATE", label: "Intermediate" },
  { key: "EXPERT", label: "Expert" },
  { key: "MASTER", label: "Master" },
  { key: "GRANDMASTER", label: "Grandmaster" },
];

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
  // Which tile the pointer or keyboard is on, so the blurb below describes what
  // you're considering rather than what you already chose.
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const selected = bots.find((bot) => bot.code === value) ?? null;
  const previewed = bots.find((bot) => bot.code === previewCode) ?? selected;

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
        <Stack sx={{ gap: "14px" }}>
          {LEVELS.map(({ key, label }, index) => {
            const inLevel = bots.filter((bot) => bot.level === key);
            if (inLevel.length === 0) {
              return null;
            }
            return (
              <Stack key={key} sx={{ gap: "6px" }}>
                {/* The gilt rule between shelves — the same hairline that sits
                    above the gem balance. Not before the first: a rule at the very
                    top of the panel would divide the heading from nothing. */}
                {index > 0 && <Box aria-hidden sx={{ height: "1px", background: GILT_RULE, mb: "6px" }} />}
                <Typography
                  variant="caption"
                  sx={{
                    color: ACCENT_PRIMARY,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                  }}
                >
                  {label}
                </Typography>
                <Stack direction="row" sx={{ gap: "8px" }}>
                  {inLevel.map((bot) => (
                    <BotTile
                      key={bot.code}
                      bot={bot}
                      selected={bot.code === value}
                      onPreview={setPreviewCode}
                      onSelect={() => {
                        onChange(bot.code);
                        setAnchor(null);
                      }}
                    />
                  ))}
                </Stack>
              </Stack>
            );
          })}
        </Stack>

        {/* One blurb line for whichever bot you're pointing at, rather than one
            per tile: tiles stay a uniform height however long a description is,
            and the line is clearly about the tile under the cursor instead of
            reading as a stray message. Height is reserved so moving across the
            panel doesn't make it jump. */}
        <Typography variant="caption" sx={{ color: TEXT_MUTED, display: "block", mt: "12px", minHeight: "2.4em" }}>
          {previewed?.description ?? ""}
        </Typography>
      </Popover>
    </>
  );
}

/** One bot in the panel. */
function BotTile({
  bot,
  selected,
  onSelect,
  onPreview,
}: {
  bot: BotSummary;
  selected: boolean;
  onSelect: () => void;
  onPreview: (code: string | null) => void;
}) {
  return (
    <Box
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={bot.username}
      onClick={onSelect}
      // Focus as well as hover, so the blurb follows keyboard navigation too.
      onMouseEnter={() => onPreview(bot.code)}
      onMouseLeave={() => onPreview(null)}
      onFocus={() => onPreview(bot.code)}
      onBlur={() => onPreview(null)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
      sx={{
        width: "122px",
        px: "6px",
        py: "8px",
        textAlign: "center",
        cursor: "pointer",
        borderRadius: `${RADIUS.md}px`,
        border: `${BORDER_WIDTH}px solid ${selected ? ACCENT_PRIMARY : "transparent"}`,
        backgroundColor: selected ? SURFACE_700 : "transparent",
        "&:hover": { backgroundColor: SURFACE_700 },
        "&:focus-visible": { outline: `2px solid ${ACCENT_PRIMARY}`, outlineOffset: "2px" },
      }}
    >
      {/* Positioned so a "played"/"beaten" marker can sit on the portrait's
          corner later without reflowing the tile. */}
      <Box sx={{ position: "relative", width: "fit-content", mx: "auto" }}>
        <PlayerAvatar username={bot.username} avatarKey={bot.avatarKey} size={58} rim />
      </Box>
      <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color: TEXT_PRIMARY, lineHeight: 1.2, mt: "6px" }}>
        {bot.username}
      </Typography>
      {bot.displayRating != null && (
        <Typography sx={{ fontSize: "0.68rem", color: TEXT_SECONDARY, lineHeight: 1.3 }}>
          {bot.displayRating}
        </Typography>
      )}
      {/* Three stars, not the Academy's five: played, held your own, beat it
          clean. Same component and the same earned/unearned treatment, so mastery
          reads identically wherever it appears. */}
      <MasteryStars level={bot.stars} max={3} size={11} gap={2} sx={{ mt: "3px", justifyContent: "center" }} />
    </Box>
  );
}
