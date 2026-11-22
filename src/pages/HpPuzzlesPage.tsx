import { Link as RouterLink } from "react-router-dom";
import { Box, Chip, CircularProgress, Stack, Typography } from "@mui/material";
import HpChessEmblem from "../assets/images/hp-chess-nav-logo.png";
import { useHpPuzzles } from "../hooks/useHpPuzzles";
import type { HpPuzzleSummary } from "../api/hpPuzzles";
import {
  HP_PUZZLE_PILLARS,
  HP_PUZZLE_TARGET_PER_THEME,
  hpThemeLabel,
  type HpPuzzleThemeDef,
} from "../data/hpPuzzleThemes";
import {
  ACCENT_AMBER,
  ACCENT_COOL,
  ACCENT_GREEN,
  ACCENT_PRIMARY,
  SURFACE_700,
  SURFACE_800,
  SURFACE_BORDER,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

function PuzzleChip({ puzzle }: { puzzle: HpPuzzleSummary }) {
  return (
    <Chip
      component={RouterLink}
      to={`/puzzles/hp/${puzzle.puzzleId}`}
      label={puzzle.name}
      clickable
      sx={{
        backgroundColor: SURFACE_800,
        border: `1px solid ${SURFACE_BORDER}`,
        color: TEXT_PRIMARY,
        fontWeight: 600,
        textDecoration: "none",
        "&:hover": { backgroundColor: "rgba(255,255,255,0.06)" },
      }}
    />
  );
}

function ThemeCard({ theme, puzzles }: { theme: HpPuzzleThemeDef; puzzles: HpPuzzleSummary[] }) {
  const count = puzzles.length;
  const complete = count >= HP_PUZZLE_TARGET_PER_THEME;
  return (
    <Box
      sx={{
        border: `1px solid ${SURFACE_BORDER}`,
        borderRadius: "10px",
        backgroundColor: SURFACE_700,
        overflow: "hidden",
      }}
    >
      <Stack
        direction="row"
        sx={{ alignItems: "center", justifyContent: "space-between", gap: 2, px: 2, py: "12px" }}
      >
        <Stack sx={{ minWidth: 0 }}>
          <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 600 }}>{theme.label}</Typography>
          <Typography variant="body2" sx={{ color: TEXT_SECONDARY, mt: "2px" }}>
            {theme.blurb}
          </Typography>
        </Stack>
        <Chip
          label={`${count} / ${HP_PUZZLE_TARGET_PER_THEME}`}
          size="small"
          sx={{
            flexShrink: 0,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
            backgroundColor: complete
              ? "rgba(102,187,106,0.16)"
              : count > 0
                ? "rgba(79,195,247,0.14)"
                : "rgba(255,255,255,0.06)",
            color: complete ? ACCENT_GREEN : count > 0 ? ACCENT_COOL : TEXT_SECONDARY,
          }}
        />
      </Stack>
      {count > 0 && (
        <Box sx={{ borderTop: `1px solid ${SURFACE_BORDER}`, px: 2, py: 1.5 }}>
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
            {puzzles.map((puzzle) => (
              <PuzzleChip key={puzzle.puzzleId} puzzle={puzzle} />
            ))}
          </Stack>
        </Box>
      )}
    </Box>
  );
}

export default function HpPuzzlesPage() {
  const { data: puzzles, isLoading, isError } = useHpPuzzles();

  const byTheme = new Map<string, HpPuzzleSummary[]>();
  const taggedKeys = new Set(HP_PUZZLE_PILLARS.flatMap((pillar) => pillar.themes.map((t) => t.key)));
  const unsorted: HpPuzzleSummary[] = [];
  for (const puzzle of puzzles ?? []) {
    let matchedAny = false;
    for (const theme of puzzle.themes) {
      if (taggedKeys.has(theme)) {
        matchedAny = true;
        byTheme.set(theme, [...(byTheme.get(theme) ?? []), puzzle]);
      }
    }
    if (!matchedAny) unsorted.push(puzzle);
  }

  const totalBuilt = puzzles?.length ?? 0;
  const totalPlanned = taggedKeys.size * HP_PUZZLE_TARGET_PER_THEME;

  return (
    <Box sx={{ maxWidth: 820 }}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 2 }}>
        <Box
          component="img"
          src={HpChessEmblem}
          alt=""
          aria-hidden
          sx={{ width: 72, height: 72, flexShrink: 0, objectFit: "contain", display: "block" }}
        />
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
            HP Chess Puzzles
          </Typography>
          <Typography variant="body2" sx={{ color: TEXT_SECONDARY, mt: 0.5 }}>
            Tactics built around hit points and elixir casting -- {totalBuilt} of {totalPlanned} planned, across{" "}
            {taggedKeys.size} themes.
          </Typography>
        </Box>
      </Stack>

      {isLoading ? (
        <Stack sx={{ alignItems: "center", py: 6 }}>
          <CircularProgress size={28} sx={{ color: ACCENT_PRIMARY }} />
        </Stack>
      ) : isError ? (
        <Typography sx={{ color: TEXT_SECONDARY, textAlign: "center", py: 6 }}>
          Couldn't load HP puzzles. Please try again.
        </Typography>
      ) : (
        <Stack sx={{ gap: 3, mt: 3 }}>
          {HP_PUZZLE_PILLARS.map((pillar) => {
            const pillarCount = pillar.themes.reduce((sum, t) => sum + (byTheme.get(t.key)?.length ?? 0), 0);
            const pillarPlanned = pillar.themes.length * HP_PUZZLE_TARGET_PER_THEME;
            return (
              <Box
                key={pillar.key}
                sx={{
                  border: `1px solid ${SURFACE_BORDER}`,
                  borderRadius: "14px",
                  backgroundColor: SURFACE_800,
                  p: 2,
                }}
              >
                <Stack
                  direction="row"
                  sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 2, mb: 1.5 }}
                >
                  <Stack direction="row" sx={{ alignItems: "baseline", gap: 1.5 }}>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
                      {pillar.label}
                    </Typography>
                    <Typography variant="body2" sx={{ color: TEXT_SECONDARY }}>
                      {pillar.blurb}
                    </Typography>
                  </Stack>
                  <Typography
                    variant="body2"
                    sx={{ color: ACCENT_AMBER, fontWeight: 700, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}
                  >
                    {pillarCount} / {pillarPlanned}
                  </Typography>
                </Stack>
                <Stack sx={{ gap: 1.5 }}>
                  {pillar.themes.map((theme) => (
                    <ThemeCard key={theme.key} theme={theme} puzzles={byTheme.get(theme.key) ?? []} />
                  ))}
                </Stack>
              </Box>
            );
          })}

          {unsorted.length > 0 && (
            <Box
              sx={{
                border: `1px solid ${SURFACE_BORDER}`,
                borderRadius: "14px",
                backgroundColor: SURFACE_800,
                overflow: "hidden",
              }}
            >
              <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700, px: 2, pt: 2 }}>
                Unsorted ({unsorted.length})
              </Typography>
              <Typography variant="body2" sx={{ color: TEXT_SECONDARY, px: 2, pb: 1 }}>
                Tagged with a theme not yet in the curriculum.
              </Typography>
              <Box sx={{ borderTop: `1px solid ${SURFACE_BORDER}`, px: 2, py: 1.5 }}>
                <Stack sx={{ gap: 1 }}>
                  {unsorted.map((puzzle) => (
                    <Stack key={puzzle.puzzleId} direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
                      <PuzzleChip puzzle={puzzle} />
                      {puzzle.themes.map((theme) => (
                        <Chip key={theme} label={hpThemeLabel(theme)} size="small" />
                      ))}
                    </Stack>
                  ))}
                </Stack>
              </Box>
            </Box>
          )}
        </Stack>
      )}
    </Box>
  );
}
