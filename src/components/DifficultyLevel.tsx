import { Box, Stack, Tooltip } from "@mui/material";
import { SmallIcon } from "./SmallIcon";

interface DifficultyLevelProps {
  /** How many crowns are filled (1..max). */
  level: number;
  /** Total crowns. Defaults to the 5 puzzle difficulty levels. */
  max?: number;
  /** Difficulty name, shown on hover (e.g. "Intermediate"). */
  label?: string;
  /** Crown size in px. */
  size?: number;
}

/**
 * Difficulty shown as filled crowns out of a total — the rankings crest from the
 * nav, dimmed for the unearned levels (Beginner = 1/5 … Grandmaster = 5/5). The
 * name shows on hover.
 */
export function DifficultyLevel({ level, max = 5, label, size = 18 }: DifficultyLevelProps) {
  return (
    <Tooltip title={label ?? ""} arrow>
      <Stack
        direction="row"
        sx={{ gap: 0.5, width: "fit-content" }}
        role="img"
        aria-label={label ? `${label} (difficulty ${level} of ${max})` : `Difficulty ${level} of ${max}`}
      >
        {Array.from({ length: max }, (_, i) => (
          <Box
            key={i}
            sx={{ display: "flex", opacity: i < level ? 1 : 0.25, filter: i < level ? "none" : "grayscale(1)" }}
          >
            <SmallIcon name="rankings" size={size} />
          </Box>
        ))}
      </Stack>
    </Tooltip>
  );
}
