import { Box, Stack, Typography } from "@mui/material";
import { uiPieceSrc } from "../data/pieceAssets";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import { FONT, SURFACE_BORDER, TEXT_MUTED, TEXT_SECONDARY } from "../constants";

// Piece order (high → low value) for a tidy captured/exhausted display.
const CAPTURE_ORDER: Record<string, number> = { queen: 5, rook: 4, bishop: 3, knight: 2, pawn: 1 };

// Standard relative piece values for the material-advantage badge.
const PIECE_VALUE: Record<string, number> = { queen: 9, rook: 5, bishop: 3, knight: 3, pawn: 1 };
export const materialValue = (codes: string[]) => codes.reduce((sum, c) => sum + (PIECE_VALUE[c] ?? 0), 0);

/** The 1px rule between the captured and exhausted groups — only ever rendered when both sides have something to separate. */
export function TrayDivider() {
  return <Box sx={{ width: "1px", alignSelf: "stretch", backgroundColor: SURFACE_BORDER, flexShrink: 0 }} />;
}

/**
 * A piece-icon strip with an optional caption underneath ("Captured" /
 * "Exhausted") — shared by the live game's PlayerRow and the HP Puzzle
 * solver page, so both read as the same tray. Renders nothing at all when
 * there's nothing to show: no empty caption, no reserved space, matching the
 * locked "only render a group when it has ≥1 piece" decision.
 */
export function PieceGroup({
  codes,
  color,
  label,
  advantage,
}: {
  codes: string[];
  color: PieceColor;
  /** Caption shown under the icons; omitted entirely (not blank) when undefined. */
  label?: string;
  /** Shown as a "+N" badge next to the icons when positive; omitted for exhausted (a loss, not a gain). */
  advantage?: number;
}) {
  if (codes.length === 0) return null;
  const sorted = [...codes].sort((a, b) => (CAPTURE_ORDER[b] ?? 0) - (CAPTURE_ORDER[a] ?? 0));
  // Group consecutive same-type pieces: stacked tightly within a group, with a
  // clear gap between different types (as in the board explorer).
  const groups: string[][] = [];
  for (const c of sorted) {
    const last = groups[groups.length - 1];
    if (last && last[0] === c) last.push(c);
    else groups.push([c]);
  }
  return (
    <Stack direction="column" sx={{ alignItems: "center", gap: 0.4 }}>
      <Stack
        direction="row"
        sx={{ alignItems: "center", flexWrap: "nowrap", columnGap: 0.5, rowGap: 0.25, maxWidth: 250 }}
      >
        {groups.map((group, gi) => (
          <Box key={gi} sx={{ display: "flex", alignItems: "center" }}>
            {group.map((code, i) => (
              <Box
                key={i}
                component="img"
                src={uiPieceSrc(color, code as PieceType)}
                alt={code}
                sx={{ height: 28, width: "auto", ml: i === 0 ? 0 : "-17px" }}
              />
            ))}
          </Box>
        ))}
        {!!advantage && advantage > 0 && (
          <Typography
            sx={{
              ml: 0.5,
              color: TEXT_SECONDARY,
              fontSize: "0.85rem",
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            +{advantage}
          </Typography>
        )}
      </Stack>
      {label && (
        <Typography
          sx={{
            fontFamily: FONT.display,
            fontSize: 9,
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: TEXT_MUTED,
          }}
        >
          {label}
        </Typography>
      )}
    </Stack>
  );
}
