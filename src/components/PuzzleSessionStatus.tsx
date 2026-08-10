import { Fragment } from "react";
import { Box, Stack, Tooltip, Typography } from "@mui/material";
import type { AcademyPuzzleOutcome } from "../api/academy";
import MasteredShield from "../assets/images/puzzle-theme-mastered.webp";
import StatusComplete from "../assets/images/puzzle-status-complete.webp";
import StatusCurrent from "../assets/images/puzzle-status-current.webp";
import StatusSkipped from "../assets/images/puzzle-status-skipped.webp";
import {
  ACCENT_BRIGHT,
  COLOR_ERROR,
  COLOR_SUCCESS,
  FONT,
  SURFACE_800,
  SURFACE_900,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_SECONDARY,
} from "../constants";

/**
 * Step diameter. The connectors between steps are NOT a fixed width — they flex, so the
 * ten steps spread evenly across whatever width the panel gives them.
 */
const STEP = 42;

/**
 * "Not yet" — greyed and dimmed. Shared by the upcoming steps and the finish shield, which
 * is what keeps the two ends of the row saying the same thing the same way.
 */
const UNREACHED = "grayscale(1) brightness(0.55)";

/** The check badge, tucked into the bottom-right of a finished step. */
const BADGE = 15;

/**
 * The finish shield at the end of the row.
 *
 * Well larger than a step: it is the destination rather than one of the ten, and the art is a
 * shield with its own internal padding, so it reads smaller than its box at any given size.
 */
const SHIELD = 54;

/**
 * The shield art's own transparent margin, as a fraction of its canvas — measured 5px of 72.
 *
 * It is deliberate padding, not a defect: cutout-theme-icons normalises the four hall stat icons
 * onto a common 72px canvas so they render at one size in the header, and their margins differ
 * (2-7px) to achieve that. Trimming the asset would fix the gap here and break that set.
 *
 * In this row it reads as a gap, because the connector stops at the image's BOX while the shield's
 * visible edge starts 7% further in — so the last gap looked wider than the nine before it. Pulling
 * the shield back by the same fraction closes it, and expressing it as a fraction rather than a
 * pixel count keeps it correct if SHIELD changes. Only the left margin matters; nothing follows.
 */
const SHIELD_ART_MARGIN = 15 / 72;

/** Rest required before a step's "Review puzzle N" tooltip opens; long enough that crossing the row fires none. */
const REVIEW_HINT_DELAY_MS = 500;

type StepState = "solved" | "skipped" | "current" | "upcoming";

interface StepArt {
  src: string;
  /** Applied to the art only, never the numeral — see the art layer in the render. */
  filter?: string;
  /** Overrides ART_NUMERAL's colour. */
  numeral?: string;
  /** Grows the art past its box. For a badge that is not a circle and needs to read as
   *  the same mass as one. */
  scale?: number;
}

/**
 * Painted badges, by state.
 *
 * A state with art here is drawn from the image and takes none of the CSS fill, ring or
 * badge below — the artwork carries its own rim and lighting, and a check badge stamped on
 * top would cover the rim it was drawn with. The CSS path stays for any state without art.
 *
 * Two of these are worth explaining:
 *
 * `current` is a SHIELD, not a circle. It is the one step that should not read as another
 * numbered disc, so a different silhouette is doing real work — and it is scaled up a
 * little, because a shield inscribed in a square box covers less of it than a circle does
 * and would otherwise look smaller than its neighbours rather than more important.
 *
 * `upcoming` REUSES the completed badge, greyed and dimmed, rather than having art of its
 * own. Same reasoning as the unearned mastery stars and the finish shield: a step not yet
 * reached is the same thing you are working toward, not a different object, and showing it
 * as one makes the row read as filling in rather than swapping out. It also means the
 * "not yet" treatment is defined in exactly one place per surface.
 */
const STEP_ART: Partial<Record<StepState, StepArt>> = {
  solved: { src: StatusComplete },
  skipped: { src: StatusSkipped },
  current: { src: StatusCurrent, scale: 1.18 },
  upcoming: { src: StatusComplete, filter: UNREACHED, numeral: "rgba(244, 236, 220, 0.55)" },
};

/**
 * The CSS fill for a solved step, used when no art is supplied.
 *
 * Green, not gilt: gold is the Academy's currency — mastery points, filled bars, earned
 * stars — and a row of ten gold circles reads as ten rewards rather than ten answered
 * questions. Green says "correct" without competing, and it frees gilt to mean the step
 * you are ON.
 */
const SOLVED_FILL = `linear-gradient(180deg, #85b85f 0%, ${COLOR_SUCCESS} 55%, #4e7534 100%)`;

/** Still gilt, for the step in play — see SOLVED_FILL. */
const GILT_RING = ACCENT_BRIGHT;

/**
 * Numeral on a painted badge.
 *
 * Light, not the dark used on the CSS fills: all three painted centres are deep — green
 * ~58, red ~45, near-black ~30 — where the CSS gradients are light at their midpoints. The
 * shadow is what keeps it readable over each badge's own lit top arc.
 */
const ART_NUMERAL = {
  color: "#f4ecdc",
  textShadow: "0 1px 2px rgba(0, 0, 0, 0.95), 0 0 4px rgba(0, 0, 0, 0.6)",
};

interface PuzzleSessionStatusProps {
  /** Puzzles in the session — 10 today, but read from the session rather than assumed. */
  size: number;
  /** 1-based ordinal in play. Past `size` once the session is finished. */
  current: number;
  /**
   * Outcome per puzzle, indexed from 0. `null` for one not yet finished.
   *
   * Sparse by nature: a resumed session has outcomes for the puzzles already played and
   * nothing for the rest, so the array is read by index rather than iterated.
   */
  outcomes: Array<AcademyPuzzleOutcome | null>;
  /**
   * Opens a finished puzzle for review. Omit to leave the row purely informational.
   *
   * Only steps WITH an outcome become clickable: an upcoming puzzle has nothing to show, and the
   * current one is already on screen.
   */
  onReview?: (ordinal: number) => void;
  /** Ordinal being reviewed, so the row can mark where the player is looking. */
  reviewing?: number | null;
}

function stateOf(ordinal: number, current: number, outcome: AcademyPuzzleOutcome | null): StepState {
  if (outcome === "SOLVED") {
    return "solved";
  }
  if (outcome === "SKIPPED") {
    return "skipped";
  }
  // The outcome is the authority, not the ordinal: `current` runs one past the end when a
  // session completes, and checking it first would mark the last puzzle as still in play.
  return ordinal === current ? "current" : "upcoming";
}

/**
 * The puzzles of a training session, as a row of numbered steps ending in a finish shield.
 *
 * Replaces a progress bar plus a "Puzzle 4 of 10" line. A bar can only say how far along
 * the player is; this says the same thing AND which puzzles were solved, which were
 * skipped, and where they are now — the whole session at a glance, in the same space.
 *
 * Skipped is called out in its own colour rather than shown as merely "done", because a
 * skip scores zero and is the thing worth seeing on the way to the report card.
 *
 * ONE `role="img"` with a summary label, not ten list items: a screen reader reading out
 * ten steps is noise, and the counts are what matters. Same reasoning as MasteryStars.
 */
export function PuzzleSessionStatus({ size, current, outcomes, onReview, reviewing = null }: PuzzleSessionStatusProps) {
  const solved = outcomes.filter((o) => o === "SOLVED").length;
  const skipped = outcomes.filter((o) => o === "SKIPPED").length;
  // Every puzzle has an OUTCOME — not `current > size`, which was wrong and left the finish
  // shield grey on the report card. The ordinal stops at the last puzzle when a session ends
  // rather than running one past it, so it never satisfies that test. Outcomes are the
  // authority here for the same reason they are in stateOf.
  const done = outcomes.filter(Boolean).length >= size;

  return (
    <Stack
      direction="row"
      role="img"
      aria-label={
        done
          ? `Session complete. ${solved} of ${size} solved, ${skipped} skipped.`
          : `Puzzle ${current} of ${size}. ${solved} solved, ${skipped} skipped.`
      }
      // `width: 100%` with FLEXING connectors, so the ten steps spread across the panel
      // instead of huddling at one end. No wrapping: a stepper that breaks onto a second
      // line stops reading as a sequence.
      sx={{ alignItems: "center", width: "100%" }}
    >
      {/* The row is role="img" with its own summary label, so this heading is decorative
          as far as a screen reader is concerned. */}
      <Typography
        component="span"
        aria-hidden
        sx={{ color: TEXT_SECONDARY, fontSize: "18px", lineHeight: 1.2, mr: "20px", ml: "20px", flexShrink: 0 }}
      >
        Puzzle
        <br />
        Session
      </Typography>

      {Array.from({ length: size }, (_, i) => {
        const ordinal = i + 1;
        const state = stateOf(ordinal, current, outcomes[i] ?? null);
        const finished = outcomes[i] === "SOLVED" || outcomes[i] === "SKIPPED";
        const art = STEP_ART[state];
        const reviewable = Boolean(onReview) && finished;
        return (
          <Fragment key={ordinal}>
            {i > 0 && (
              // Lit once the step BEFORE it is finished, so the run of colour tracks
              // progress rather than merely separating circles. `flex: 1` is what does the
              // spreading — every gap takes an equal share of the leftover width.
              <Box
                aria-hidden
                sx={{
                  flex: 1,
                  minWidth: 6,
                  height: 2,
                  background: outcomes[i - 1] ? COLOR_SUCCESS : SURFACE_BORDER,
                  opacity: outcomes[i - 1] ? 0.8 : 1,
                }}
              />
            )}
            {/* Wrapped only when it is a control. A numbered circle looks like a status dot, so
                without a tooltip the fact that it opens a review is discoverable only by hovering
                and noticing the cursor — and not at all on touch. Delayed, so sweeping the row
                does not fire ten of them. */}
            <Tooltip
              title={reviewable ? `Review puzzle ${ordinal}` : ""}
              arrow
              enterDelay={REVIEW_HINT_DELAY_MS}
              enterNextDelay={REVIEW_HINT_DELAY_MS}
            >
              <Box
                {...(reviewable
                  ? {
                      component: "button" as const,
                      type: "button" as const,
                      onClick: () => onReview?.(ordinal),
                      // NOT aria-hidden once it is a control: the strip's own summary label covers
                      // the row, but a button still needs a name of its own.
                      "aria-label": `Review puzzle ${ordinal}`,
                      "aria-pressed": reviewing === ordinal,
                    }
                  : { "aria-hidden": true })}
                sx={{
                  position: "relative",
                  flexShrink: 0,
                  width: STEP,
                  height: STEP,
                  appearance: "none",
                  padding: 0,
                  border: "none",
                  font: "inherit",
                  cursor: reviewable ? "pointer" : "default",
                  // The step under review is ringed, so the strip says where the player is LOOKING
                  // as well as where they are playing.
                  ...(reviewing === ordinal ? { outline: `2px solid ${ACCENT_BRIGHT}`, outlineOffset: "2px" } : {}),
                  ...(reviewable
                    ? {
                        transition: "transform 0.12s ease",
                        "&:hover": { transform: "scale(1.12)" },
                        "&:focus-visible": { outline: `2px solid ${ACCENT_BRIGHT}`, outlineOffset: "2px" },
                      }
                    : {}),
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  fontFamily: FONT.numeric,
                  fontSize: "0.95rem",
                  fontWeight: 700,
                  lineHeight: 1,
                  transition: "background 0.2s ease, box-shadow 0.2s ease, color 0.2s ease",
                  // The CSS look applies only where there is no art for this state.
                  ...(art ? {} : STEP_SX[state]),
                }}
              >
                {/* The art on its OWN layer, not as the step's background, for two reasons: a
                    `filter` on the step would dim the numeral along with the badge, and a
                    `scale` has to be free to overflow the box. */}
                {art && (
                  <Box
                    sx={{
                      position: "absolute",
                      inset: 0,
                      backgroundImage: `url(${art.src})`,
                      // `contain`, not `cover`: the art is cropped tight to its own silhouette,
                      // so any rounding difference should letterbox rather than crop the rim.
                      backgroundSize: "contain",
                      backgroundPosition: "center",
                      backgroundRepeat: "no-repeat",
                      ...(art.filter ? { filter: art.filter } : {}),
                      ...(art.scale ? { transform: `scale(${art.scale})` } : {}),
                    }}
                  />
                )}
                <Box
                  component="span"
                  sx={{
                    position: "relative",
                    ...(art ? { color: art.numeral ?? ART_NUMERAL.color, textShadow: ART_NUMERAL.textShadow } : {}),
                  }}
                >
                  {ordinal}
                </Box>
                {/* For CSS-drawn states only. The badge exists because colour alone should not
                    be the only carrier of "done vs not" — a solved and a skipped step would
                    otherwise differ by hue. A painted badge does not need it: it differs from
                    its neighbours in form as well as colour, and a stamp on top would cover
                    the rim the artwork was drawn with. */}
                {finished && !art && (
                  <Box
                    sx={{
                      position: "absolute",
                      right: -2,
                      bottom: -2,
                      width: BADGE,
                      height: BADGE,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      backgroundColor: SURFACE_900,
                      color: state === "solved" ? COLOR_SUCCESS : COLOR_ERROR,
                      boxShadow: `inset 0 0 0 1px ${state === "solved" ? COLOR_SUCCESS : COLOR_ERROR}`,
                      fontSize: "0.62rem",
                      fontWeight: 900,
                      lineHeight: 1,
                    }}
                  >
                    {state === "solved" ? "✓" : "–"}
                  </Box>
                )}
              </Box>
            </Tooltip>
          </Fragment>
        );
      })}

      {/* The finish line: the same green shield the halls use for a mastered theme, so the
          row ends in the thing the session is FOR rather than just running out of circles.

          Dimmed until every puzzle has an outcome, then lit — the one moment worth marking
          on this strip. It is the mastered emblem rather than an eleventh numbered step
          because it is not a puzzle; nothing is played there. */}
      <Box
        aria-hidden
        sx={{
          flex: 1,
          minWidth: 6,
          height: 2,
          background: done ? COLOR_SUCCESS : SURFACE_BORDER,
          opacity: done ? 0.8 : 1,
        }}
      />
      <Box
        component="img"
        src={MasteredShield}
        alt=""
        aria-hidden
        sx={{
          width: SHIELD,
          height: SHIELD,
          flexShrink: 0,
          display: "block",
          objectFit: "contain",
          marginLeft: `${-(SHIELD * SHIELD_ART_MARGIN).toFixed(2)}px`,
          transition: "filter 0.3s ease, opacity 0.3s ease",
          // Greyed and dimmed while out of reach, and given a green halo once earned. The
          // shield is already green, so lighting it is a halo rather than a colour change.
          ...(done ? {} : { filter: UNREACHED, opacity: 0.6 }),
        }}
      />
    </Stack>
  );
}

/**
 * Per-state appearance.
 *
 * Solved is the only FILLED step, so a glance down the row reads as "how much green".
 * Current is a gilt RING rather than a fill — it is where you are, not something earned —
 * and carries a halo so it is findable without counting. Skipped keeps the row's rhythm in
 * the error tone, since it scored zero. Upcoming recedes without disappearing.
 */
const STEP_SX: Record<StepState, object> = {
  solved: {
    background: SOLVED_FILL,
    // Dark numeral: cream on this fill is 2.61:1, the dark 6.2:1.
    color: SURFACE_BLACK,
    boxShadow: `inset 0 1px 0 rgba(255, 255, 255, 0.3), 0 1px 3px rgba(0, 0, 0, 0.5)`,
  },
  skipped: {
    backgroundColor: SURFACE_800,
    color: COLOR_ERROR,
    boxShadow: `inset 0 0 0 1px ${COLOR_ERROR}`,
  },
  current: {
    backgroundColor: SURFACE_800,
    color: GILT_RING,
    boxShadow: `inset 0 0 0 2px ${GILT_RING}, 0 0 10px rgba(224, 191, 106, 0.45)`,
  },
  upcoming: {
    backgroundColor: SURFACE_900,
    color: TEXT_MUTED,
    boxShadow: `inset 0 0 0 1px ${SURFACE_BORDER}`,
  },
};
