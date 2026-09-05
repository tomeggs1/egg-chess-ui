import { useMemo, useState } from "react";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { GamePanel } from "./GamePanel";
import { formatVariant } from "./GameHistoryRow";
import { usePlayerRatings } from "../hooks/usePlayerRatings";
import { TimerCategory } from "../data/types";
import { ACCENT_PRIMARY, SURFACE_800, SURFACE_BORDER, TEXT_MUTED, TEXT_PRIMARY } from "../constants";

const navSx = { color: TEXT_MUTED, "&.Mui-disabled": { color: "rgba(255,235,190,0.12)" } };

/**
 * The dashboard's "Rating" stat card, browsable across every (variant, speed)
 * pool the player has actually played — a player who never plays Standard/Quick
 * otherwise sees a placeholder headline rating that isn't theirs.
 *
 * A fixed-width stepper rather than a segmented control: pool labels vary a lot
 * in length ("Quick" vs. "No Rooks · Long"), and this card sits in a row with
 * Country/Member-since at the same width — a control that grows with the pool
 * count would break that row's alignment for anyone with more than a couple of
 * pools. See the design comparison this was chosen from for the segmented
 * alternative and why it was rejected.
 */
export function RatingStepperCard() {
  const { data: pools } = usePlayerRatings();

  // Most-played first, so the default view is whichever pool is actually
  // "their" rating rather than an arbitrary one.
  const sorted = useMemo(() => [...(pools ?? [])].sort((a, b) => b.gamesPlayed - a.gamesPlayed), [pools]);

  const [index, setIndex] = useState(0);
  const clamped = sorted.length ? Math.min(index, sorted.length - 1) : 0;
  const current = sorted[clamped];

  const atStart = clamped <= 0;
  const atEnd = clamped >= sorted.length - 1;
  const step = (delta: number) => setIndex(Math.max(0, Math.min(sorted.length - 1, clamped + delta)));

  return (
    <GamePanel inset={2} surface={SURFACE_800} sx={{ minWidth: 150, borderRadius: 0 }}>
      {current ? (
        <>
          <Typography
            noWrap
            sx={{
              fontSize: "0.7rem",
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: TEXT_MUTED,
              textAlign: "center",
              mb: 0.5,
            }}
          >
            {formatVariant(current.gameDefinitionId)} · {TimerCategory[current.timerCategory]}
          </Typography>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: 0.5 }}>
            <IconButton
              size="small"
              disabled={atStart}
              onClick={() => step(-1)}
              sx={navSx}
              aria-label="Previous rating pool"
            >
              <ChevronLeftRoundedIcon fontSize="small" />
            </IconButton>
            <Typography
              variant="h5"
              sx={{ fontWeight: 700, color: TEXT_PRIMARY, fontVariantNumeric: "tabular-nums", minWidth: 54, textAlign: "center" }}
            >
              {current.rating}
            </Typography>
            <IconButton
              size="small"
              disabled={atEnd}
              onClick={() => step(1)}
              sx={navSx}
              aria-label="Next rating pool"
            >
              <ChevronRightRoundedIcon fontSize="small" />
            </IconButton>
          </Stack>
          {sorted.length > 1 && (
            <Stack direction="row" sx={{ justifyContent: "center", alignItems: "center", gap: 0.6, mt: 1 }}>
              {sorted.map((pool, i) => (
                <Box
                  key={`${pool.gameDefinitionId}-${pool.timerCategory}`}
                  sx={{
                    width: i === clamped ? 6 : 5,
                    height: i === clamped ? 6 : 5,
                    borderRadius: "50%",
                    backgroundColor: i === clamped ? ACCENT_PRIMARY : "transparent",
                    border: `1px solid ${i === clamped ? ACCENT_PRIMARY : SURFACE_BORDER}`,
                    boxShadow: i === clamped ? "0 0 4px rgba(201, 162, 39, 0.6)" : "none",
                  }}
                />
              ))}
            </Stack>
          )}
        </>
      ) : (
        // No finished games in any pool yet — nothing to step through.
        <>
          <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
            Rating
          </Typography>
          <Typography variant="h5" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
            —
          </Typography>
        </>
      )}
    </GamePanel>
  );
}
