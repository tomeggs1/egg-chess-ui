import { Box, Stack, Typography } from "@mui/material";
import { FramedAvatar } from "./FramedAvatar";
import { useAuth } from "../auth/AuthContext";
import { useXp } from "../hooks/useXp";
import { TITLE_BANDS, cumulativeXpToReach } from "../xp/levels";
import { ACCENT_PRIMARY, SURFACE_BLACK, TEXT_MUTED, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";
import { PLAQUE } from "../theme/tokens";

const MEDALLION = 90;

// Level range label for band i: min–(next.min-1), or "N+" for the capstone.
function rangeLabel(i: number): string {
  const b = TITLE_BANDS[i];
  const next = TITLE_BANDS[i + 1];
  return next ? `Levels ${b.minLevel}–${next.minLevel - 1}` : `Level ${b.minLevel}+`;
}

/**
 * The player's climb through the 17 Titles: reached (bright), current
 * (highlighted, with progress + XP to the next Title), and locked (dimmed, with
 * the level it unlocks at). A showcase for the [[xp-tiers]] ladder on the Profile.
 */
export function TitleLadder() {
  const { player } = useAuth();
  const { data: xp } = useXp(true);

  const level = xp?.level ?? 1;
  const totalXp = xp?.totalXp ?? 0;
  const currentIndex = TITLE_BANDS.reduce((acc, b, i) => (level >= b.minLevel ? i : acc), 0);

  return (
    <Stack>
      {TITLE_BANDS.map((band, i) => {
        const reached = i <= currentIndex;
        const current = i === currentIndex;
        const locked = i > currentIndex;

        // Current row: progress toward the NEXT title (if any).
        const next = TITLE_BANDS[i + 1];
        const start = cumulativeXpToReach(band.minLevel);
        const nextStart = next ? cumulativeXpToReach(next.minLevel) : start;
        const pct = current && next ? Math.min(100, Math.max(0, (100 * (totalXp - start)) / (nextStart - start))) : 0;
        const xpToNext = Math.max(0, nextStart - totalXp);

        return (
          <Box
            key={band.title}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.25,
              // Tight rows, separated by a hairline instead of a gap, so the list
              // is dense and the frames (bumped up) carry the visual weight.
              py: 0.25,
              px: 1,
              borderBottom: i < TITLE_BANDS.length - 1 ? `1px solid ${SURFACE_BLACK}` : "none",
              backgroundColor: current ? "rgba(201, 162, 39, 0.12)" : "transparent",
              height: "75px",
            }}
          >
            {/* Medallion in this Title's frame — shown full-colour even when locked
                (the right-rail note conveys locked state). */}
            <Box sx={{ flexShrink: 0, lineHeight: 0 }}>
              <FramedAvatar
                username={player?.username ?? ""}
                avatarKey={player?.avatarKey}
                title={band.title}
                size={MEDALLION}
              />
            </Box>

            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" sx={{ alignItems: "baseline", gap: 1, flexWrap: "wrap" }}>
                <Typography
                  sx={{ color: current ? ACCENT_PRIMARY : reached ? TEXT_PRIMARY : TEXT_SECONDARY, fontWeight: 700 }}
                >
                  {band.title}
                </Typography>
                {current && (
                  <Typography sx={{ color: ACCENT_PRIMARY, fontSize: "0.72rem", fontWeight: 600 }}>
                    You are here
                  </Typography>
                )}
              </Stack>
              <Typography sx={{ color: TEXT_MUTED, fontSize: "0.75rem" }}>{rangeLabel(i)}</Typography>

              {/* Current title → a mini progress bar + XP to the next Title. */}
              {current && next && (
                <Box sx={{ mt: 0.75 }}>
                  <Box sx={{ height: 6, borderRadius: 1, backgroundColor: SURFACE_BLACK, overflow: "hidden" }}>
                    <Box
                      sx={{
                        height: "100%",
                        width: `${pct}%`,
                        borderRadius: "999px",
                        background: `linear-gradient(180deg, ${PLAQUE.lift} 0%, ${PLAQUE.fill} 100%)`,
                      }}
                    />
                  </Box>
                  <Typography sx={{ color: TEXT_MUTED, fontSize: "0.7rem", mt: 0.25 }}>
                    {xpToNext.toLocaleString()} XP to {next.title}
                  </Typography>
                </Box>
              )}
            </Box>

            {/* Right rail: reached check / locked unlock note. */}
            {locked ? (
              <Typography
                sx={{ color: TEXT_MUTED, fontSize: "0.72rem", flexShrink: 0, textAlign: "right" }}
              ></Typography>
            ) : (
              !current && (
                <Box
                  sx={{ color: ACCENT_PRIMARY, flexShrink: 0, fontWeight: 800, fontSize: "1rem" }}
                  aria-label="Reached"
                >
                  ✓
                </Box>
              )
            )}
          </Box>
        );
      })}
    </Stack>
  );
}
