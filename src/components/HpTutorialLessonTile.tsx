import { Box, Stack, Typography } from "@mui/material";
import { MasteryStars } from "./MasteryStars";
import type { HpPuzzleThemeDef } from "../data/hpPuzzleThemes";
import Parchment from "../assets/images/parchment.webp";

/**
 * The parchment sheet, taken from AcademyThemeCard — same wash, same singe, same
 * ink. Deliberately a copy of the recipe rather than a shared component: that card
 * carries mastery levels, a seal, an info popover and a tooltip, none of which a
 * lesson tile has, and a prop-gated variant of it would be mostly branches.
 *
 * What MUST stay identical is the colour work, because it is measured rather than
 * chosen. See AcademyThemeCard for the full reasoning; the two findings that
 * constrain this file are repeated at their use sites below.
 */
const WASH = 0.2;
const WASH_HOVER = 0.34;
const CREAM = "246, 235, 214";

function sheet(wash: number) {
  return `linear-gradient(rgba(${CREAM}, ${wash}), rgba(${CREAM}, ${wash})), url(${Parchment})`;
}

const SHEET = {
  backgroundColor: "rgb(153, 119, 72)",
  backgroundImage: sheet(WASH),
  backgroundSize: "auto, cover",
  backgroundPosition: "center",
};

const INK = "#14100a";
const INK_LIGHT = "#4a3722";

const SINGE = "inset 0 0 14px rgba(74, 44, 14, 0.55), inset 0 0 3px rgba(40, 24, 8, 0.7)";
const SINGE_HOVER = "inset 0 0 14px rgba(74, 44, 14, 0.4), inset 0 0 3px rgba(40, 24, 8, 0.55)";
const CAST = "0 2px 7px rgba(0, 0, 0, 0.55)";
const CAST_HOVER = "0 3px 12px rgba(0, 0, 0, 0.65)";

/**
 * Parchment-tuned star shadow, same as the Academy card's: gilt is the one
 * bright thing that survives on this sheet, but only because a star is a shape
 * with its own dark outline. The hard contact shadow gives each point an edge;
 * the soft one darkens the paper immediately around it.
 *
 * There is no unearned filter here — the star renders only when the lesson is
 * complete, so it is never drawn in a dimmed state.
 */
const STAR_SHADOW = "drop-shadow(0 1px 1px rgba(20, 16, 10, 0.6)) drop-shadow(0 0 3px rgba(20, 16, 10, 0.35))";

/**
 * The bronze seal marking the lesson the player is on.
 *
 * NOT a gold ring: gold measures 1.28:1 on this sheet at any wash level and gets
 * worse as the sheet lightens, so the accent has to be a dark shape rather than a
 * bright edge. The brighter paper does the attention-getting (see `current` below).
 */
const SEAL_SIZE = 10;

interface HpTutorialLessonTileProps {
  def: HpPuzzleThemeDef;
  solved: number;
  total: number;
  /** The lesson Continue would resume into — exactly one tile on the page. */
  current: boolean;
  onOpen: () => void;
}

/**
 * One lesson in the course grid: its name, five pips, and a star slot.
 *
 * Compact on purpose — fourteen of these plus three chapter headers have to fit a
 * laptop viewport without scrolling, which is the whole argument for the 3-column
 * grid over the Academy's hub-and-spoke.
 */
export function HpTutorialLessonTile({ def, solved, total, current, onOpen }: HpTutorialLessonTileProps) {
  // ONE star, and only once every puzzle is done.
  //
  // This used to be a 3-star ladder at 3/4/5 solved, which was a leftover from
  // when a lesson cleared at 3 of 5. With all five required, that ladder was
  // just the pips again in a second notation — it told the reader nothing the
  // row below it did not already say. A single star marks the one state the
  // pips cannot: finished.
  const clear = total > 0 && solved === total;

  return (
    <Box
      component="button"
      type="button"
      onClick={onOpen}
      aria-label={`${def.label} — ${solved} of ${total} puzzles solved${clear ? ", complete" : ""}${
        current ? ", continue here" : ""
      }`}
      sx={{
        position: "relative",
        width: "100%",
        textAlign: "left",
        font: "inherit",
        border: "none",
        cursor: "pointer",
        p: 1.25,
        display: "flex",
        flexDirection: "column",
        gap: 0.75,
        ...SHEET,
        // The current lesson sits permanently at the HOVER wash. Brighter paper is
        // the one "you are here" signal that works here — see SEAL_SIZE for why a
        // gilt border is not an option.
        ...(current ? { backgroundImage: sheet(WASH_HOVER) } : {}),
        boxShadow: `${CAST}, ${current ? SINGE_HOVER : SINGE}`,
        transition: "background-image 0.15s ease, box-shadow 0.15s ease",
        "&:hover": {
          backgroundImage: sheet(WASH_HOVER),
          boxShadow: `${CAST_HOVER}, ${SINGE_HOVER}`,
        },
      }}
    >
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Typography
          sx={{
            color: INK,
            fontWeight: 700,
            fontSize: "0.92rem",
            lineHeight: 1.2,
          }}
        >
          {def.label}
        </Typography>
        {clear && (
          <MasteryStars
            level={1}
            max={1}
            size={15}
            sx={{ flexShrink: 0, filter: STAR_SHADOW }}
          />
        )}
      </Stack>

      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        {/* Pips rather than a bar: five puzzles is few enough to count, and a
            discrete mark per puzzle says "three of five things" where a 60%-filled
            bar says "partway". Ink, never gilt. */}
        <Stack direction="row" sx={{ gap: 0.6 }} aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <Box
              key={i}
              sx={{
                width: 9,
                height: 9,
                borderRadius: "50%",
                backgroundColor: i < solved ? INK : "transparent",
                border: `1px solid ${i < solved ? INK : INK_LIGHT}`,
                opacity: i < solved ? 1 : 0.55,
              }}
            />
          ))}
        </Stack>
        {current && (
          <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, flexShrink: 0 }}>
            <Box
              aria-hidden
              sx={{
                width: SEAL_SIZE,
                height: SEAL_SIZE,
                borderRadius: "50%",
                background: "radial-gradient(circle at 35% 30%, #7a5f2c, #4a3722 60%, #2a1f12 100%)",
                boxShadow: "0 1px 2px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25)",
              }}
            />
            <Typography sx={{ color: INK_LIGHT, fontSize: "0.72rem", fontWeight: 700, letterSpacing: "0.04em" }}>
              YOU ARE HERE
            </Typography>
          </Stack>
        )}
      </Stack>
    </Box>
  );
}
