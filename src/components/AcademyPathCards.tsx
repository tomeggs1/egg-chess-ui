import { Box, Stack, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import { GameButton } from "./GameButton";
import { useNavigate } from "react-router-dom";
import type { AcademyOverview, AcademyPhase } from "../api/academy";
import { BANNER_SHADOW, HALLS, enterLabel } from "../data/academyHalls";
import { MasteryStars } from "./MasteryStars";
import { ACCENT_PRIMARY, SURFACE_900, TEXT_MUTED, TEXT_PRIMARY } from "../constants";
import titleFlairLeft from "../assets/images/title-flair-left.webp";
import titleFlairRight from "../assets/images/title-flair-right.webp";

/**
 * Card shape, taken from the hall artwork's own dimensions (1058x1487).
 *
 * Matching the art exactly means `cover` crops nothing — which matters here
 * because these paintings are composed for the card: the scene fills the upper
 * ~60% and the lower ~40% fades to near-black, precisely where the title sits. A
 * landscape card would have thrown away the fade along with most of the scene.
 */
const CARD_ASPECT = "1058 / 1487";

/**
 * Banner width as a share of the card. The lift that puts each banner's rod on the
 * card's top border is per hall — see `rodOffset` in data/academyHalls, because the
 * three paintings draw the rod at different heights.
 *
 * That lift is a PERCENTAGE applied through `transform`, not `top`. A fixed pixel
 * value only lines up at one card width, since the banner's height scales with the
 * card while a pixel offset does not; and `top: -N%` would resolve against the
 * CARD's height rather than the banner's. Percentage `translate` is the one that
 * resolves against the element's own size, so it holds at every width.
 */
const BANNER_WIDTH = "40%";

/** Matches the mastery panel's section label, so the two read as one page. */
const SECTION_LABEL_SX = {
  color: ACCENT_PRIMARY,
  fontSize: "1.1rem",
  letterSpacing: "0.08em",
  fontWeight: 600,
} as const;

/**
 * Stars for a phase completion percentage: one per whole 20% mastered.
 *
 * `floor(pct / 20)`, so 100% earns the fifth star and 0% earns none. Note this
 * differs from a literal "0-20% = none, 21-40% = one" reading at the exact
 * boundaries (20% earns a star here, not none) — that reading tops out at four
 * stars and could never show a full row, which would make completing a hall look
 * unfinished.
 */
function starsFor(pct: number): number {
  return Math.max(0, Math.min(5, Math.floor(pct / 20)));
}

/**
 * A hall's mastery: how many of its themes are fully mastered.
 *
 * The denominator comes from the API's own theme list when it has loaded, not
 * from `themeCount`, so the percentage can't disagree with the server if the
 * taxonomy ever changes. `themeCount` stays the fallback for the subline, which
 * renders before the data arrives.
 */
function phaseProgress(overview: AcademyOverview | undefined, phase: AcademyPhase, fallbackTotal: number) {
  const themes = overview?.themes.filter((t) => t.phase === phase) ?? [];
  const total = themes.length || fallbackTotal;
  const mastered = themes.filter((t) => t.mastered).length;
  const pct = total > 0 ? Math.round((100 * mastered) / total) : 0;
  return { mastered, total, pct };
}

interface AcademyPathCardsProps {
  /**
   * Optional: the cards render their art, name and count without it, so the row
   * doesn't blank while progress loads. The mastery line is hidden — not shown as
   * 0% — until it arrives, since "0%" would be a claim rather than an absence.
   */
  overview?: AcademyOverview;
}

/**
 * "Choose your path" — the three hall cards.
 *
 * Art, name, theme count, per-phase mastery, and an Enter button that routes to
 * that hall. The hall list itself lives in data/academyHalls, shared with the hall
 * page so a name or painting is defined once.
 *
 * An earlier set of banner overlays was pulled from here for reading as noise over
 * the paintings; these replacements are narrower and carry each hall's colour, and
 * that colour is intended to reinforce navigation rather than just decorate.
 */
export function AcademyPathCards({ overview }: AcademyPathCardsProps) {
  const navigate = useNavigate();

  return (
    <Box>
      <Stack direction="row" sx={{ width: "100%", alignItems: "center", gap: 1.5, mb: 1.5, justifyContent: "center" }}>
        <Box
          component="img"
          src={titleFlairLeft}
          alt=""
          aria-hidden
          sx={{ height: 14, flexShrink: 0, display: "block" }}
        />
        <Typography sx={SECTION_LABEL_SX}>CHOOSE YOUR PATH</Typography>
        <Box
          component="img"
          src={titleFlairRight}
          alt=""
          aria-hidden
          sx={{ height: 13, flexShrink: 0, display: "block" }}
        />
      </Stack>
      {/* Three equal columns that stack on narrow screens. A grid rather than a
          flex row so the cards are the same width regardless of how much text
          each ends up holding — a hall with a longer name shouldn't get a wider
          card once the real content lands. */}
      <Box
        sx={{
          mt: 1.5,
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
          gap: 2,
          alignItems: "stretch",
        }}
      >
        {HALLS.map((hall) => {
          const progress = phaseProgress(overview, hall.phase, hall.themeCount);
          return (
            <GamePanel
              key={hall.phase}
              inset={3}
              // The artwork rides in on `surface`, not as a background in `sx`.
              // GamePanel paints this layer clipped to the frame's chamfered
              // corners; a background on the wrapper would square them off and
              // spill past the frame art. SURFACE_900 sits behind the image as the
              // fill while it loads, so the card never flashes the page's stone.
              surface={`${SURFACE_900} url(${hall.art}) center / cover no-repeat`}
              sx={{
                borderRadius: 0,
                // Same trap as the mastery panel: GamePanel paints `surface` on a
                // z-index:-1 layer, which lands BEHIND <main>'s tiled stone unless
                // the wrapper is its own stacking context.
                isolation: "isolate",
                aspectRatio: CARD_ASPECT,
                display: "flex",
                flexDirection: "column",
                // Title to the bottom, over the art's dark fade.
                justifyContent: "flex-end",
                // Centred horizontally. Both are needed: alignItems centres each
                // line's BOX within the column, textAlign centres the text inside a
                // box that has been stretched or wrapped onto two lines — which
                // "Middlegame Grounds" will do in a narrow card.
                alignItems: "center",
                textAlign: "center",
              }}
            >
              {/* Heraldic banner hung from the top, carrying the hall's colour.
                  GamePanel's FrameLayer sits at zIndex 3, so 4 puts the banner
                  over the frame's top edge — that overlap is what makes it read as
                  HUNG on the card rather than printed inside it. Absolutely
                  positioned, so it never competes with the title for space in the
                  flex column. */}
              <Box
                component="img"
                src={hall.banner}
                alt=""
                aria-hidden
                sx={{
                  position: "absolute",
                  top: 0,
                  left: "50%",
                  // Both percentages resolve against the banner's OWN size, so the
                  // centring and the rod alignment both survive a resize.
                  transform: `translate(-50%, -${hall.rodOffset})`,
                  width: BANNER_WIDTH,
                  zIndex: 4,
                  pointerEvents: "none",
                  display: "block",
                  filter: BANNER_SHADOW,
                }}
              />
              <Typography sx={{ color: TEXT_PRIMARY, fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.2 }}>
                {hall.name}
              </Typography>
              <Typography sx={{ color: TEXT_MUTED, fontSize: "1rem", mt: 0.25 }}>{hall.themeCount} themes</Typography>

              {/* Phase mastery: stars over the figure they stand for.
                `visibility` rather than a conditional render, so the row keeps its
                space and the cards don't resize when progress arrives. Hidden
                rather than showing 0%, which would assert something untrue while
                the request is still in flight. */}
              <Box
                sx={{
                  mt: 1.25,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 0.25,
                  visibility: overview ? "visible" : "hidden",
                }}
              >
                <MasteryStars level={starsFor(progress.pct)} size={25} />
                <Typography sx={{ color: hall.color, fontSize: "1.1rem" }}>{progress.pct}% mastered</Typography>
              </Box>

              {/* Sized to its label rather than stretched to the card: GameButton
                  is raster art, and past ~230px at this size its centre falls back
                  to a stretched band instead of the two natural halves. `mt` only —
                  the card's own padding provides the bottom margin. */}
              <GameButton
                variant="secondary"
                sx={{ mt: 1.5 }}
                size="large"
                onClick={() => navigate(`/puzzles/academy/${hall.slug}`)}
              >
                {enterLabel(hall.name)}
              </GameButton>
            </GamePanel>
          );
        })}
      </Box>
    </Box>
  );
}
