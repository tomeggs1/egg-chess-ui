import { Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { ACCENT_BRIGHT, ACCENT_PRIMARY, CTA_PRIMARY, SURFACE_BLACK } from "../constants";

/**
 * Gilt highlight as bare channels, so the alpha can be composed in CSS. This is
 * ACCENT_BRIGHT — the light catching the bar is the same gilt as the theme's
 * hairlines rather than plain white, which would read as plastic.
 */
const GILT_RIM = "224 191 106";

/**
 * The fill, built the way the XP bar is (see XpGain) — the "pop" is three layers,
 * not one gradient:
 *
 *   1. a sheen fading out partway down, so the top reads as a curved lit face;
 *   2. the body gradient, lightest at the top and settling to the deep tone;
 *   3. an inset 1px rim on the fill itself, which is what makes it look raised
 *      rather than merely coloured.
 *
 * Gold rather than the XP bar's blue: that one borrows the PLAQUE tokens it sits
 * on, whereas mastery is gilt throughout the Academy. Runs down the theme's own
 * three-step gold ladder, ACCENT_BRIGHT -> ACCENT_PRIMARY -> CTA_PRIMARY.
 */
const FILL = [
  `linear-gradient(180deg, rgb(${GILT_RIM} / 0.45) 0%, rgb(${GILT_RIM} / 0) 55%)`,
  `linear-gradient(180deg, ${ACCENT_BRIGHT} 0%, ${ACCENT_PRIMARY} 45%, ${CTA_PRIMARY} 100%)`,
].join(", ");

/**
 * The INK tone, for bars that sit on parchment.
 *
 * Gold is unusable there — measured against the theme card's sheet it comes in at
 * 1.7:1, and no cream wash improves it (it gets worse as the sheet lightens). The
 * recessed black track is wrong for the same kind of reason: on a light ground it
 * reads as a hole punched through the paper rather than a groove. So the ink tone is
 * a shallow impression in the sheet with a dark rule laid in it — the same shape and
 * the same information, in the only value range that works on parchment.
 */
const INK = "#14100a";
const INK_LIGHT = "#4a3722";

export type GiltBarTone = "gilt" | "ink";

interface GiltBarProps {
  /** Fill fraction as a percentage; clamped, so raw arithmetic is safe to pass. */
  percent: number;
  /** Track height in px. */
  height?: number;
  /** `ink` for bars on parchment; see INK above for why gilt cannot be used there. */
  tone?: GiltBarTone;
  sx?: SxProps<Theme>;
}

/**
 * A progress bar in a recessed track — gilt on dark surfaces, ink on parchment.
 *
 * Extracted so the Academy's bars share one definition — the mastery panel and the
 * theme cards were about to hold two copies of the same three-layer recipe, and the
 * XP bar already has its own in the blue plaque palette.
 *
 * Presentational only: no label, no ARIA. The caller owns the semantics, since the
 * same bar serves "points into this level" and "themes mastered in this hall", which
 * want different labels.
 */
export function GiltBar({ percent, height = 8, tone = "gilt", sx }: GiltBarProps) {
  const pct = Math.max(0, Math.min(100, percent));
  const ink = tone === "ink";
  return (
    <Box
      sx={[
        {
          height,
          borderRadius: 999,
          backgroundColor: ink ? "rgba(20, 16, 10, 0.16)" : SURFACE_BLACK,
          overflow: "hidden",
          boxShadow: ink ? "inset 0 1px 1px rgba(20, 16, 10, 0.3)" : "inset 0 1px 2px rgba(0, 0, 0, 0.7)",
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      <Box
        sx={{
          height: "100%",
          width: `${pct}%`,
          background: ink ? `linear-gradient(180deg, ${INK_LIGHT} 0%, ${INK} 100%)` : FILL,
          boxShadow: ink ? "none" : `inset 0 1px 0 rgba(${GILT_RIM} / 0.55)`,
          borderRadius: 999,
          transition: "width 0.5s ease",
        }}
      />
    </Box>
  );
}
