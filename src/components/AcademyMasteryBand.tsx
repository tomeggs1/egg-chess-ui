import { Box, Stack, Tooltip, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import type { AcademyOverview } from "../api/academy";
import {
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  CTA_PRIMARY,
  FONT,
  SURFACE_900,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";
import ThemeTotalIcon from "../assets/images/puzzle-theme-total.webp";
import ThemeMasteredIcon from "../assets/images/puzzle-theme-mastered.webp";
import ThemeInProgressIcon from "../assets/images/puzzle-theme-started.webp";
import ThemeNotStartedIcon from "../assets/images/puzzle-theme-not-started.webp";
import ThemeOverallIcon from "../assets/images/puzzle-theme-overall.webp";

/** Height of the headline progress bar. */
const BAR_HEIGHT = 16;

/**
 * Gilt highlight as bare channels, so the alpha can be composed in CSS. This is
 * ACCENT_BRIGHT (#e0bf6a) — the light catching the bar is the same gilt as the
 * theme's hairlines, rather than plain white, which would read as plastic.
 */
const GILT_RIM = "224 191 106";

/**
 * The mastery bar's fill, built the way the XP bar is (see XpGain) — the "pop"
 * there is three layers, not one gradient:
 *
 *   1. a sheen fading out by 45%, so the top half reads as a curved lit face;
 *   2. the body gradient, lightest at the top and settling to the deep tone;
 *   3. an inset 1px rim on the fill itself (applied at the call site).
 *
 * Gold rather than the XP bar's blue: that bar is blue because it borrows the
 * PLAQUE tokens it sits on. Here mastery is gilt — the section label and the
 * headline figure already are — so the same construction runs down the theme's
 * three-step gold ladder, ACCENT_BRIGHT -> ACCENT_PRIMARY -> CTA_PRIMARY.
 * CTA_PRIMARY is the token for the #8c6f18 that was hardcoded here before.
 */
const GILT_BAR_FILL = [
  `linear-gradient(180deg, rgb(${GILT_RIM} / 0.45) 0%, rgb(${GILT_RIM} / 0) 55%)`,
  `linear-gradient(180deg, ${ACCENT_BRIGHT} 0%, ${ACCENT_PRIMARY} 45%, ${CTA_PRIMARY} 100%)`,
].join(", ");

/**
 * Section divider, drawn as an incised groove rather than a flat rule: a dark cut
 * with a lit lip beside it, the carved-into-stone language the nav card uses for
 * its engraved text. A single flat line reads as a border laid on the surface; the
 * two-tone pair is what makes it read as cut into it.
 *
 * Applied as a border + inset shadow on the SECTION rather than as separate
 * elements, so nothing extra participates in layout and every groove inherits its
 * section's full height — which is what keeps them all the same length.
 */
const GROOVE_LINE = "1px solid rgba(0, 0, 0, 0.6)";
// The lit side of the groove. SURFACE_BORDER is the palette's divider colour
// (the nav card's Divider uses it too) and is warm enough to read clearly
// against SURFACE_900, where a few percent of white did not.
const GROOVE_LIP = SURFACE_BORDER;

/**
 * The groove on a section's leading edge: vertical while the sections sit in a
 * row, horizontal once they stack. Written as responsive values rather than a
 * media query so it follows the theme's own `md` breakpoint.
 *
 * One definition covers every boundary in the panel. Because the headline and the
 * four figures share a single grid, the headline/figure boundary is not special -
 * it is just the first figure's leading edge.
 */
const GROOVE_SECTION = {
  borderTop: { xs: GROOVE_LINE, md: 0 },
  borderLeft: { xs: 0, md: GROOVE_LINE },
  boxShadow: {
    xs: `inset 0 1px 0 ${GROOVE_LIP}`,
    md: `inset 1px 0 0 ${GROOVE_LIP}`,
  },
} as const;

interface AcademyMasteryBandProps {
  overview: AcademyOverview;
}

/**
 * The Academy dashboard's headline: overall mastery as a fraction, a percentage
 * and a bar, beside a breakdown of the 55 themes by state.
 *
 * The fraction is deliberately shown alongside the percent. A percentage alone
 * hides the scale of what's left — "54%" reads as most of the way there, where
 * "148 / 275" makes the remaining work legible.
 */
export function AcademyMasteryBand({ overview }: AcademyMasteryBandProps) {
  const pct = Math.max(0, Math.min(100, overview.masteryPercent));

  return (
    <GamePanel
      inset={3}
      surface={SURFACE_900}
      sx={{
        borderRadius: 0,
        width: "100%",
        // REQUIRED for the surface to be visible at all.
        //
        // GamePanel paints `surface` on a z-index:-1 layer (so it can be clipped
        // to the frame's chamfered corners without clipping the wrapper's
        // shadow). A negative-z-index child paints BEHIND the background of any
        // ancestor that isn't a stacking context — and <main> carries the page's
        // tiled stone background. Without this the fill lands under the stone and
        // the panel shows the page texture instead of its own colour.
        //
        // The nav card gets away with omitting it only because NavBar is
        // position:sticky with a z-index, which already makes a stacking context.
        // `isolation` creates one here without inventing any z-index ordering.
        isolation: "isolate",
      }}
    >
      {/* ONE grid for all five sections, so width is shared by ratio instead of
          "headline absorbs the slack, figures hug their content" — which left the
          figures crammed against the right edge.
            * The four figures are 1fr each, so they are identical in width and
              their grooves fall at even intervals.
            * The headline gets 2fr: it holds a 60px icon beside a 3.5rem figure
              and a progress bar, none of which survive a 1fr column.
          Grid items stretch by default, so every section still fills the panel's
          height — which is what keeps all four grooves the same length. Gap is 0;
          the sections carry their own padding, so a groove sits between them. */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(4, 1fr)", md: "2fr repeat(4, 1fr)" },
          alignItems: "stretch",
        }}
      >
        {/* Headline: percent, bar, points. Spans the figure row once stacked. */}
        <Tooltip title={"One mastery point per level earned, across 55 themes"} placement="top">
          <Box
            sx={{
              gridColumn: { xs: "1 / -1", md: "auto" },
              minWidth: 0,
              pr: { md: 3 },
              pb: { xs: 2.5, md: 0 },
              marginTop: "-10px",
              marginBottom: "-5px",
            }}
          >
            <Typography sx={{ color: ACCENT_PRIMARY, fontSize: "0.9rem", letterSpacing: "0.08em", fontWeight: 600 }}>
              OVERALL ACADEMY MASTERY
            </Typography>
            <Stack direction="row" sx={{ alignItems: "center", gap: 0, mt: "0px", marginBottom: "-10px" }}>
              <Box
                component="img"
                src={ThemeOverallIcon}
                alt=""
                aria-hidden
                sx={{ width: 60, height: 60, flexShrink: 0, objectFit: "contain", display: "block" }}
              />
              {/* `baseline`, not `flex-end`. flex-end aligns the items' bottom
                  EDGES, and a 3.5rem line box carries far more descender space
                  below its baseline than a 2rem one — so bottom-aligning them sat
                  the smaller % above the number's baseline. Baseline alignment
                  matches the two text baselines directly, which is what makes
                  mixed sizes sit on one line. */}
              <Stack direction="row" sx={{ alignItems: "baseline", gap: 0.5, marginLeft: "20px" }}>
                <Typography
                  component="span"
                  sx={{
                    fontFamily: FONT.display,
                    fontSize: "3.5rem",
                    fontWeight: 700,
                    color: TEXT_PRIMARY,
                  }}
                >
                  {pct}
                </Typography>
                <Typography
                  component="span"
                  sx={{
                    fontFamily: FONT.display,
                    fontSize: "2rem",
                    fontWeight: 700,
                    color: TEXT_PRIMARY,
                  }}
                >
                  %
                </Typography>
              </Stack>
            </Stack>
            <Box
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Academy mastery"
              sx={{
                mt: 1,
                height: BAR_HEIGHT,
                borderRadius: 4,
                backgroundColor: SURFACE_BLACK,
                border: `1px solid ${SURFACE_BORDER}`,
                overflow: "hidden",
                boxShadow: "inset 0 1px 2px rgba(0,0,0,0.6)",
                marginTop: "1px",
              }}
            >
              <Box
                sx={{
                  height: "100%",
                  width: `${pct}%`,
                  background: GILT_BAR_FILL,
                  // The lit top edge. This is what separates a gradient from a
                  // bar that looks physically raised — the sheen shapes the face,
                  // the rim gives it an edge to catch light on.
                  boxShadow: `inset 0 1px 0 rgba(${GILT_RIM} / 0.55)`,
                  // A pill cap, so a part-filled bar ends in a rounded edge
                  // instead of a flat cut. The track's overflow clips the left.
                  borderRadius: "999px",
                  transition: "width 0.5s ease",
                }}
              />
            </Box>
            <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.9rem", mt: 0.75 }}>
              {overview.masteryPoints} / {overview.masteryPointsMax} mastery points
            </Typography>
          </Box>
        </Tooltip>

        {/* Theme breakdown. Direct children of the grid above, so they line up
            with the headline rather than sitting in a nested box of their own. */}
        <Stat label="Themes" value={overview.totalThemes} color={TEXT_PRIMARY} icon={ThemeTotalIcon} />
        <Stat label="Mastered" value={overview.masteredThemes} color={TEXT_PRIMARY} icon={ThemeMasteredIcon} />
        <Stat label="In Progress" value={overview.inProgressThemes} color={TEXT_PRIMARY} icon={ThemeInProgressIcon} />
        <Stat label="Not Started" value={overview.notStartedThemes} color={TEXT_PRIMARY} icon={ThemeNotStartedIcon} />
      </Box>
    </GamePanel>
  );
}

/**
 * One figure in the breakdown. The numeric face keeps the four values the same
 * width per digit, so the row stays visually even as counts change.
 *
 * Every figure carries the groove on its LEADING edge, including the first —
 * whose groove is the boundary with the headline. That used to be a separate
 * `divider` prop plus a groove on the figure group, but once the headline shares
 * the same grid there is nothing special about that boundary.
 */
function Stat({ label, value, color, icon }: { label: string; value: number; color: string; icon: string }) {
  return (
    <Box
      sx={{
        minWidth: 0,
        px: { xs: 1, md: 1.75 },
        pt: { xs: 2.5, md: 0 },
        textAlign: "center",
        // Centres the trio within a grid cell stretched to the panel's height.
        display: "flex",
        alignItems: "center",
        flexDirection: "column",
        justifyContent: "center",
        // Vertical between figures in a row; horizontal under the headline once
        // stacked, where the four together form one continuous line.
        ...GROOVE_SECTION,
      }}
    >
      <Box
        component="img"
        src={icon}
        alt=""
        aria-hidden
        sx={{ width: 60, height: 60, flexShrink: 0, objectFit: "contain", display: "block" }}
      />
      <Typography
        sx={{ fontFamily: FONT.numeric, fontSize: "1.75rem", fontWeight: 700, lineHeight: 1, color, marginTop: "5px" }}
      >
        {value}
      </Typography>
      <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.75rem", letterSpacing: "0.04em", mt: 0.4 }}>
        {label}
      </Typography>
    </Box>
  );
}
