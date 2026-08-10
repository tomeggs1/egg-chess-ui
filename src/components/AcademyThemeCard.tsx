import { useState } from "react";
import { Box, Popover, Stack, Tooltip, Typography } from "@mui/material";
import { AcademyThemeDetail } from "./AcademyThemeDetail";
import { GiltBar } from "./GiltBar";
import { MasteryStars } from "./MasteryStars";
import type { AcademyThemeProgress } from "../api/academy";
import { SURFACE_BLACK, SURFACE_BORDER } from "../constants";
import Parchment from "../assets/images/parchment.webp";

/**
 * Deliberately NOT a GamePanel.
 *
 * GamePanel draws its frame from eight absolutely-positioned art pieces. The Opening
 * Hall lists 28 themes, which would be ~224 image layers on one page for decoration
 * alone. It was also tried on these cards and rejected on looks: a frame AROUND the
 * sheet makes the card read as a picture in a surround. The edge here is a property
 * of the paper instead — see SINGE.
 */

/**
 * The parchment sheet: the texture with a cream wash laid over it.
 *
 * The wash is not optional. parchment.webp means rgb(153,119,72) — a mid-tone, not a
 * cream — and on the bare sheet there is no room for a text hierarchy, because both
 * ink tones have to be near-black to clear 4.5:1. Measured, at this 20%:
 *
 *   INK  #14100a  6.14:1        INK_LIGHT #4a3722  4.47:1
 *   ACCENT_PRIMARY  1.28:1  ->  NO GOLD ON PARCHMENT, at any wash level. Gold gets
 *                               WORSE as the sheet lightens (1.71 bare, 1.03 at 35%).
 *
 * That last line is why this card has no gilt anywhere: the bar is `tone="ink"`, the
 * mastered accent is a bronze seal rather than a gold border, and hover moves the
 * shadow instead of lighting an edge.
 *
 * A gradient layer rather than `opacity` on the card, so it lightens the SHEET
 * without touching the ink on top of it.
 */
const WASH = 0.2;

/**
 * The hover wash. Lifting the wash is how this card highlights: it lightens the SHEET
 * layer only, so the ink on top keeps its full contrast. A `brightness()` filter or a
 * lower `opacity` would take the ink with it and make a hovered card the hardest one
 * to read.
 */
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

/** Ink. Both measured against the washed sheet above. */
const INK = "#14100a";
const INK_LIGHT = "#4a3722";

/**
 * The singed edge: the sheet darkens toward its own edges, as handled and scorched
 * parchment does. There is no line anywhere — the falloff IS the edge, which is why
 * this survived where a certificate rule and the GamePanel frame did not. Two insets:
 * a wide scorch and a tight one that keeps the outermost pixel dark enough to define
 * the card against the page.
 */
const SINGE = "inset 0 0 14px rgba(74, 44, 14, 0.55), inset 0 0 3px rgba(40, 24, 8, 0.7)";
const SINGE_HOVER = "inset 0 0 14px rgba(74, 44, 14, 0.4), inset 0 0 3px rgba(40, 24, 8, 0.55)";

/** The sheet sits ON the wall, so it casts rather than being recessed. */
const CAST = "0 2px 7px rgba(0, 0, 0, 0.55)";
const CAST_HOVER = "0 3px 12px rgba(0, 0, 0, 0.65)";

/**
 * Stars, which are the one gilt thing that DOES survive on parchment — they are a
 * shape with its own dark outline, not a colour carrying text.
 *
 * The hard 1px contact shadow gives each point an edge; the soft one darkens the
 * sheet immediately around the star so the gilt has something to read against. On
 * the dark cards this pair would be dark-on-dark and pointless.
 */
const STAR_SHADOW = "drop-shadow(0 1px 1px rgba(20, 16, 10, 0.6)) drop-shadow(0 0 3px rgba(20, 16, 10, 0.35))";

/**
 * Heavier than MasteryStars' default, which is tuned for dark surfaces: on the sheet,
 * `brightness(0.6)` leaves a grey star at almost exactly the parchment's own value.
 */
const STAR_UNEARNED = "grayscale(1) brightness(0.45) opacity(0.55)";

/**
 * The mastery seal, shown inline on the status line.
 *
 * A red wax seal is the obvious move and is deliberately not used: the palette reserves
 * pure red (hue 0) for HP. Dark bronze also solves the contrast problem a gilt seal would
 * have on this sheet.
 *
 * 22px, matching INFO_SIZE — they are no longer adjacent, but they are the only two discs
 * on the card and reading as one size keeps them from looking like a mistake.
 */
const SEAL_SIZE = 22;

/** The detail affordance. Small enough to stay quiet on 28 cards, big enough to hit. */
const INFO_SIZE = 18;

/**
 * How long the pointer must REST on a card before its one-line tooltip opens.
 *
 * 700ms is past the speed anyone crosses a grid at, so an accidental hover never fires
 * one. It only feels slow if you are waiting for it, which is the opposite of the problem.
 */
const INFO_HOVER_DELAY_MS = 700;

/**
 * Type sizes. Named because they moved together, and up sharply from where they
 * started (0.95 / 0.7rem): at 11px the sheet's cracks ran visibly through the
 * letterforms, which was most of why the text read as unclear rather than merely
 * low-contrast. Larger glyphs cover more of the texture per stroke.
 *
 * LEVEL sits above the figures rather than with them — it is the card's status line,
 * so it is closer in size to the name than to the numbers beneath it.
 */
const NAME_SIZE = "1.05rem";
const LEVEL_SIZE = "1rem";
const META_SIZE = "0.9rem";
/** Semibold for the figures: extra stroke weight on a textured ground. */
const META_WEIGHT = 600;

// NOTE: this file used to carry a three-way ThemeState enum plus a stateOf() helper. The
// card still distinguishes the same three states, but only in ONE place — the status line
// — so two booleans read at the top of the component say it more directly than a type, a
// function and a switch. The dimming that used to mark "not started" is gone for good
// (see the hover block for why).

interface AcademyThemeCardProps {
  theme: AcademyThemeProgress;
  /**
   * Name of the difficulty a session would start at, from the page's picker. Not
   * drawn on the card — it names the level in the card's accessible label and its
   * tooltip, so a click's consequence is discoverable without reading back up to the
   * picker.
   */
  difficultyLabel: string;
  /**
   * Label of the theme holding the player's active session, or null when there is none.
   *
   * Passed for EVERY card while a session is in flight, including the card of the theme
   * that holds it: the server allows one session per player, so no card can start another,
   * and giving one of them a different message would only invite the click that fails.
   */
  lockedBy?: string | null;
  onTrain: () => void;
}

/**
 * One theme in a hall, as a parchment sheet: its name, mastery level as stars, and
 * where it stands. The WHOLE CARD starts a training session at the difficulty
 * selected on the page.
 *
 * No separate Train button: with 28 cards to a hall, a button on each one added a row
 * of repeated chrome to every card for an action the card itself can carry. The page
 * states the interaction once, above the grid.
 *
 * That does mean the card body is spent — a theme detail view, if one is ever wanted,
 * needs its own affordance rather than a plain click.
 *
 * Stars take `level` DIRECTLY here — a theme has exactly five mastery levels, so the
 * mapping is 1:1. (The hall header and dashboard cards derive stars from a percentage
 * instead, because a hall's progress is a fraction of its themes.)
 */
export function AcademyThemeCard({ theme, difficultyLabel, lockedBy = null, onTrain }: AcademyThemeCardProps) {
  // Anchored on the button that opened it, so the popover needs the element rather than a
  // boolean — `open` is derived from it instead of being a second piece of state that can
  // disagree.
  const [infoAnchor, setInfoAnchor] = useState<HTMLElement | null>(null);
  const infoOpen = infoAnchor !== null;

  const mastered = theme.mastered;
  // `points > 0`, not sessionsDone: an abandoned session awards nothing, so a theme whose
  // only session was abandoned has genuinely not started. Matches how the server buckets
  // the same counts for the hall header's stat row.
  const started = theme.points > 0;
  const locked = lockedBy !== null;

  // pointsForNextLevel is the SPAN of the current level, not a running total: the ladder
  // is 10 / 25 / 50 / 80 / 120, so level 2 spans 25 points and a theme on 38 is 13 into
  // it. Both the bar and the caption below measure that same span, which is why they
  // agree. It is 0 once mastered — the server has nothing further to fill — so the
  // division must be guarded.
  const span = theme.pointsForNextLevel;
  const pct = span > 0 ? (100 * theme.pointsIntoLevel) / span : 100;
  // What is LEFT, not what has been banked.
  //
  // The card used to print "13 / 25 pts", which read as a total out of 25 and matched
  // neither the theme's 38 points nor the 120 needed to master it — and the mastered case
  // printed the cumulative total in the same slot, so one line meant two different things.
  // Remaining-to-next-level is unambiguous on its own, and it is the actionable figure:
  // how much more earns the next star.
  const toNextLevel = Math.max(0, span - theme.pointsIntoLevel);

  return (
    // A tooltip still, but a ONE-LINE one: what the click will do, or why it will not.
    //
    // What moved to the popover is the rich detail — a name, a sentence, a move order and a
    // board diagram, which is what made hovering across 28 cards unpleasant. This is a
    // single short line, and it earns its place because the consequence of a click depends
    // on a picker at the other end of the toolbar; a player should not have to look up to
    // check which difficulty they are about to commit ten puzzles to.
    //
    // Delayed, so sweeping across the grid fires nothing. `enterNextDelay` matters as much
    // as `enterDelay`: without it, MUI treats the second card in a sweep as a continuation
    // and opens it instantly.
    <Tooltip
      // Silenced while the detail popover is open. The pointer is necessarily over the card
      // that opened it, so without this a tooltip surfaces alongside the popover — two
      // overlays explaining the same card at once.
      title={
        infoOpen
          ? ""
          : locked
            ? `Finish or abandon your ${lockedBy} session first`
            : `Start a ${difficultyLabel} session`
      }
      arrow
      enterDelay={INFO_HOVER_DELAY_MS}
      enterNextDelay={INFO_HOVER_DELAY_MS}
    >
      <Box
        sx={{
          position: "relative",
          p: 1.5,
          display: "flex",
          flexDirection: "column",
          gap: 1,
          ...SHEET,
          boxShadow: `${CAST}, ${SINGE}`,
          // No dimming for "not started". Every sheet is the same sheet: an untouched
          // theme is one you have not chosen yet, not one that is unavailable, and
          // fading a whole card reads as disabled — which is the state a LOCKED card
          // needs to own. The empty bar and "Not started" already say it.
          transition: "background-image 0.15s ease, box-shadow 0.15s ease",
          // Hover both lightens the sheet and lifts it off the wall — scorch eases,
          // cast shadow deepens. It cannot light an edge in gold the way the dark
          // cards did: gold is 1.28:1 here. Suppressed while locked, since a card that
          // lights up and then refuses the click is worse than one that looks inert.
          ...(locked
            ? {}
            : {
                "&:hover": {
                  backgroundImage: sheet(WASH_HOVER),
                  boxShadow: `${CAST_HOVER}, ${SINGE_HOVER}`,
                },
              }),
        }}
      >
        {/* Name gets a fixed two-line box so cards in a row stay the same height
            whether their name wraps or not — "Queen's Gambit Declined" wraps, "Fork"
            does not, and a ragged row of card heights reads as broken. */}
        <Typography
          sx={{
            color: INK,
            fontWeight: 700,
            fontSize: NAME_SIZE,
            lineHeight: 1.25,
            minHeight: "2.5em",
            display: "flex",
            alignItems: "flex-start",
            // Room for the info button, which is absolute in this corner.
            paddingRight: `${INFO_SIZE + 6}px`,
          }}
        >
          {theme.label}
        </Typography>

        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
          <MasteryStars level={theme.level} size={15} unearnedFilter={STAR_UNEARNED} sx={{ filter: STAR_SHADOW }} />
          {/* The seal sits INLINE beside the label rather than in the card's top-right
              corner, where it crowded the info button and left that corner reading as two
              competing badges. This is the card's status line, so the mark belongs on it —
              and the corner is now the info button's alone on all 28 cards.

              It stays a mark rather than becoming the popover's trigger: a status badge
              that is secretly a button is undiscoverable, and moving the affordance onto it
              would mean the one control that works on 27 cards stops working on the 28th. */}
          <Stack direction="row" sx={{ alignItems: "center", gap: 0.75, flexShrink: 0 }}>
            {mastered && (
              <Box
                aria-hidden
                sx={{
                  width: SEAL_SIZE,
                  height: SEAL_SIZE,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  background: "radial-gradient(circle at 35% 30%, #7a5f2c, #4a3722 60%, #2a1f12 100%)",
                  boxShadow: "0 1px 3px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25)",
                  color: "#e6d8ba",
                  fontSize: "0.8rem",
                  fontWeight: 800,
                  lineHeight: 1,
                }}
              >
                ✓
              </Box>
            )}
            <Typography sx={{ color: INK_LIGHT, fontSize: LEVEL_SIZE, fontWeight: 700 }}>
              {mastered ? "MASTERED" : `LVL ${theme.level}`}
            </Typography>
          </Stack>
        </Stack>

        {/* A full bar for a mastered theme rather than hiding it: the row of cards
            keeps one rhythm, and a complete bar reads as done at a glance. */}
        <GiltBar percent={pct} height={7} tone="ink" />

        <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1 }}>
          <Typography sx={{ color: INK, fontSize: META_SIZE, fontWeight: META_WEIGHT }}>
            {/* Three states, three sentences. An untouched theme says so plainly rather
                than quoting a target, which reads as a task list on a hall of 28 cards;
                once there is progress, what is LEFT is the useful number. */}
            {mastered ? "Complete" : started ? `${toNextLevel} pts to Lvl ${theme.level + 1}` : "Not started"}
          </Typography>
          <Typography sx={{ color: INK_LIGHT, fontSize: META_SIZE, fontWeight: META_WEIGHT }}>
            {theme.sessionsDone === 1 ? "1 session" : `${theme.sessionsDone} sessions`}
          </Typography>
        </Stack>

        {/* The detail affordance. AFTER the stretched overlay button below would put it
            under it, so it is given a z-index instead — the overlay covers the whole card,
            including this corner.

            `stopPropagation` is not enough on its own: the overlay is a sibling, not an
            ancestor, so a click here never reaches it. The z-index is what matters. */}
        <Box
          component="button"
          type="button"
          aria-label={`About ${theme.label}`}
          aria-expanded={infoOpen}
          onClick={(event) => setInfoAnchor(event.currentTarget)}
          sx={{
            position: "absolute",
            zIndex: 2,
            top: 6,
            right: 6,
            width: INFO_SIZE,
            height: INFO_SIZE,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            appearance: "none",
            padding: 0,
            cursor: "pointer",
            font: "inherit",
            fontSize: "0.9rem",
            fontWeight: 700,
            lineHeight: 1,
            // Ink on the sheet, like everything else here. Quiet at rest so 28 of them do
            // not read as a row of buttons; it firms up on hover and when open.
            color: INK_LIGHT,
            backgroundColor: "rgba(20, 16, 10, 0.08)",
            border: `1px solid rgba(20, 16, 10, 0.35)`,
            transition: "background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease",
            "&:hover": { backgroundColor: "rgba(20, 16, 10, 0.2)", color: INK, borderColor: INK },
            "&:focus-visible": { outline: `2px solid ${INK}`, outlineOffset: "2px" },
            ...(infoOpen ? { backgroundColor: "rgba(20, 16, 10, 0.28)", color: INK, borderColor: INK } : {}),
          }}
        >
          i
        </Box>

        {/* Last, so it stacks over the content without needing a z-index. Its label is
            what a screen reader announces for the whole card — the card's own text
            would otherwise become the button's name, points and all. */}
        <Box
          component="button"
          type="button"
          disabled={locked}
          onClick={onTrain}
          aria-label={
            mastered ? `Train ${theme.label} again at ${difficultyLabel}` : `Train ${theme.label} at ${difficultyLabel}`
          }
          sx={{
            position: "absolute",
            inset: 0,
            appearance: "none",
            padding: 0,
            border: "none",
            background: "transparent",
            cursor: "pointer",
            // Ink, not ACCENT_BRIGHT: a gilt ring on this sheet is 2.3:1 and would be
            // the least visible focus indicator in the app.
            "&:focus-visible": { outline: `2px solid ${INK}`, outlineOffset: "-3px" },
            "&:disabled": { cursor: "not-allowed" },
          }}
        />

        {/* A Popover, not a Tooltip.
            
            The content moved off hover because a rich panel opening on a 28-card grid
            fires while the mouse is merely crossing it, and because hover does not exist
            on touch — that made the blurb, the move order and the diagram unreachable on a
            tablet rather than merely awkward.

            A Popover is the right primitive for the click version: it traps focus, closes
            on Escape and on click-away, and is anchored without the caller doing the
            maths. Its paper is dark, which is why the tip's gilt still works while the card
            beneath it is all ink. */}
        <Popover
          open={infoOpen}
          anchorEl={infoAnchor}
          onClose={() => setInfoAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{
            paper: {
              sx: {
                backgroundColor: SURFACE_BLACK,
                border: `1px solid ${SURFACE_BORDER}`,
                borderRadius: "6px",
                boxShadow: "0 8px 24px rgba(0, 0, 0, 0.6)",
                backgroundImage: "none",
                p: 1.25,
              },
            },
          }}
        >
          <AcademyThemeDetail themeKey={theme.themeKey} label={theme.label} />
        </Popover>
      </Box>
    </Tooltip>
  );
}
