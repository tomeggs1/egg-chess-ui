import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { PlayerAvatar } from "./PlayerAvatar";
import { MasteryStars } from "./MasteryStars";
import type { BotLevel, BotSummary } from "../api/bots";
import { GILT_RULE } from "../theme/tokens";
import {
  ACCENT_PRIMARY,
  BORDER_WIDTH,
  RADIUS,
  SURFACE_700,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

/** Display order and labels; the same ladder puzzle difficulty uses. */
export const BOT_LEVELS: { key: BotLevel; label: string }[] = [
  { key: "BEGINNER", label: "Beginner" },
  { key: "INTERMEDIATE", label: "Intermediate" },
  { key: "EXPERT", label: "Expert" },
  { key: "MASTER", label: "Master" },
  { key: "GRANDMASTER", label: "Grandmaster" },
];

interface BotRosterGridProps {
  bots: BotSummary[];
  /** Tile to highlight, or null/omitted for none selected. */
  selectedCode?: string | null;
  onSelect: (code: string) => void;
}

/**
 * The whole bot roster as tiles grouped by difficulty shelf — avatar, rating,
 * mastery stars, and a hover/focus blurb. Shared by BotSelect's popover (choose
 * an opponent, close) and the "Bots Explored" panel (jump straight into a
 * game), so the two can never drift into showing different information about
 * the same bot.
 */
export function BotRosterGrid({ bots, selectedCode = null, onSelect }: BotRosterGridProps) {
  // Which tile the pointer or keyboard is on, so the blurb describes what
  // you're considering rather than what's already selected.
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const previewed =
    bots.find((bot) => bot.code === previewCode) ?? bots.find((bot) => bot.code === selectedCode) ?? null;

  return (
    <>
      <Stack sx={{ gap: "14px" }}>
        {BOT_LEVELS.map(({ key, label }, index) => {
          const inLevel = bots.filter((bot) => bot.level === key);
          if (inLevel.length === 0) {
            return null;
          }
          return (
            <Stack key={key} sx={{ gap: "6px" }}>
              {/* The gilt rule between shelves. Not before the first: a rule at
                  the very top of the panel would divide the heading from nothing. */}
              {index > 0 && <Box aria-hidden sx={{ height: "1px", background: GILT_RULE, mb: "6px" }} />}
              <Typography
                variant="caption"
                sx={{ color: ACCENT_PRIMARY, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}
              >
                {label}
              </Typography>
              <Stack direction="row" sx={{ gap: "8px", flexWrap: "wrap" }}>
                {inLevel.map((bot) => (
                  <BotTile
                    key={bot.code}
                    bot={bot}
                    selected={bot.code === selectedCode}
                    onPreview={setPreviewCode}
                    onSelect={() => onSelect(bot.code)}
                  />
                ))}
              </Stack>
            </Stack>
          );
        })}
      </Stack>

      {/* One blurb line for whichever bot you're pointing at, rather than one
          per tile: tiles stay a uniform height however long a description is. */}
      <Typography variant="caption" sx={{ color: TEXT_MUTED, display: "block", mt: "12px", minHeight: "2.4em" }}>
        {previewed?.description ?? ""}
      </Typography>
    </>
  );
}

/** One bot in the grid. */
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
