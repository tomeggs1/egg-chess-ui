import { useEffect, useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import { GemGain } from "./GemGain";
import { GiltBar } from "./GiltBar";
import { MasteryStars } from "./MasteryStars";
import type { AcademyReportCard as ReportCard, AcademySessionPuzzleResult } from "../api/academy";
import {
  ACCENT_AMBER,
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  COLOR_ERROR,
  COLOR_SUCCESS,
  FONT,
  SURFACE_800,
  SURFACE_900,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";
import GradeSealA from "../assets/images/grade-seal-a.webp";
import GradeSealB from "../assets/images/grade-seal-b.webp";
import GradeSealC from "../assets/images/grade-seal-c.webp";
import GradeSealD from "../assets/images/grade-seal-d.webp";
import StatusComplete from "../assets/images/puzzle-status-complete.webp";
import StatusSkipped from "../assets/images/puzzle-status-skipped.webp";
import TrophyIcon from "../assets/images/puzzle-trophy.webp";
import AccuracyIcon from "../assets/images/puzzle-accuracy.webp";
import HourglassIcon from "../assets/images/puzzle-hourglass.webp";
import MissesIcon from "../assets/images/puzzle-status-skipped.webp";

/**
 * Grade colours, A down to D.
 *
 * A ladder through the palette rather than a red/green pair, because there is no pass mark to be
 * either side of — the server grades on a curve of quality (A from 85%, D below 50%) and awards
 * points continuously. D is the error tone all the same: it is not a failure, but it is the one
 * grade worth wanting to move off.
 *
 * A takes the GILT, which it did not when there were five grades and an "S" sat above it. Gilt is
 * this app's "best" everywhere else — mastery points, filled bars, earned stars — so the top grade
 * should wear it rather than green.
 */
/**
 * The painted seal per grade. Each one has its letter drawn into it, so the report card shows the
 * art alone rather than a letter over a ring.
 *
 * Keyed by the server's grade string, with a fallback at the call site: a grade this map does not
 * know would otherwise render a broken image, and the letters come from AcademyScoring.gradeFor
 * rather than from anything the client controls.
 */
/**
 * Top mastery level, mirroring AcademyMastery.MAX_LEVEL on the server.
 *
 * The point THRESHOLDS stay server-side, deliberately, but the number of levels is already assumed
 * by MasteryStars (five stars) — so reading "mastered" off the level is not a second copy of the
 * ladder, just the same count the star row already uses.
 */
const MASTERY_MAX_LEVEL = 5;

const GRADE_SEAL: Record<string, string> = {
  A: GradeSealA,
  B: GradeSealB,
  C: GradeSealC,
  D: GradeSealD,
};

/**
 * Seal height. The art is 240px tall, so this leaves it comfortably above 2x for a retina display
 * while reading as the headline of the panel it sits in.
 */
const SEAL_HEIGHT = 132;

const GRADE_COLOR: Record<string, string> = {
  A: ACCENT_BRIGHT,
  B: COLOR_SUCCESS,
  C: ACCENT_AMBER,
  D: COLOR_ERROR,
};

/**
 * The three panels all take GamePanel, matching every other page-level surface in the Academy.
 *
 * `isolation: "isolate"` is REQUIRED on each, not optional styling: GamePanel paints `surface`
 * on a z-index:-1 layer so it can be clipped to the frame's chamfered corners, and a negative
 * z-index child paints behind the background of any ancestor that is not a stacking context —
 * which <main> is not, and it carries the page's tiled stone. Without this each panel shows the
 * page texture instead of its own fill. Same trap the mastery band documents.
 */
const PANEL_SX = {
  isolation: "isolate" as const,
};

/** Per-puzzle rows, sized so ten of them fit without scrolling. */
const ROW_HEIGHT = 38;

interface AcademyReportCardProps {
  report: ReportCard;
  results: AcademySessionPuzzleResult[];
  difficultyLabel: string;
  /** Opens a puzzle for review. Omit and the rows stay static. */
  onReview?: (ordinal: number) => void;
}

/**
 * The end-of-session report card.
 *
 * Everything here comes from one response — the last move's. Nothing is refetched, and
 * nothing is derived from the mastery ladder: the frontend deliberately does not know the
 * point thresholds (see api/academy), so the mastery movement is shown as the numbers the
 * server sent, `before -> after`, plus the star count it derived. A progress bar would need
 * the ladder to place those numbers inside a level, and re-implementing it here is exactly
 * how the two would drift.
 *
 * The four mastery-delta fields are NULLABLE and null means "not applicable" — re-reading an
 * old session returns null rather than zeroes, because mastery has moved on since. So the
 * whole movement block is conditional, and never renders "0 -> 0".
 */
export function AcademyReportCard({ report, results, difficultyLabel, onReview }: AcademyReportCardProps) {
  const gradeColor = GRADE_COLOR[report.grade] ?? TEXT_PRIMARY;

  /**
   * The mastery delta, or null when the server did not report one.
   *
   * Every field is normalised through `?? null` FIRST, and that is the fix for two bugs, not
   * style. An omitted JSON field arrives as `undefined`, and the type says `number | null` — so
   * `field !== null` passes for a missing field and TypeScript cannot see it. That produced
   * "NaN to Lvl 3" from `undefined - undefined`, and a bar with a `NaN%` width.
   *
   * `?? null` collapses undefined into null while leaving 0 alone, which matters: the server sends
   * a span of 0 for a mastered theme, and an earlier `?? 0` conflated "absent" with "no next level"
   * and claimed a theme 21 points short was mastered.
   */
  const num = (value: number | null | undefined) => value ?? null;
  const before = num(report.themePointsBefore);
  const after = num(report.themePointsAfter);
  const levelAfter = num(report.levelAfter);
  const movement =
    before !== null && after !== null && levelAfter !== null
      ? {
          before,
          after,
          levelBefore: num(report.levelBefore) ?? 0,
          levelAfter,
          leveledUp: report.leveledUp === true,
          masteredNow: report.masteredNow === true,
          intoLevel: num(report.themePointsIntoLevel),
          span: num(report.themePointsForNextLevel),
        }
      : null;

  /**
   * The bar's two positions, as percentages of the CURRENT level.
   *
   * The level's floor is `after - intoLevel`, which is what lets the BEFORE figure be placed on the
   * same bar — the server sends no "before" span, and it would be the wrong level's anyway after a
   * level-up.
   *
   * `span` is 0 once mastered, so both ends read 100: there is no next level to be partway into,
   * and a full bar is the honest picture of a finished theme.
   */
  // Mastery is read from the LEVEL, not from the span. Level 5 is mastered by definition, and that
  // holds whether or not the span fields arrived — where "span is 0" only coincidentally implied it.
  const mastered = movement !== null && movement.levelAfter >= MASTERY_MAX_LEVEL;

  const bar = ((): { from: number; to: number } | null => {
    if (!movement) {
      return null;
    }
    if (mastered) {
      return { from: 100, to: 100 };
    }
    if (movement.intoLevel === null || movement.span === null || movement.span <= 0) {
      // No span to measure against — draw no bar rather than an arbitrary one.
      return null;
    }
    const floor = movement.after - movement.intoLevel;
    const span = movement.span;
    const pct = (points: number) => Math.max(0, Math.min(100, (100 * (points - floor)) / span));
    // A level-up puts `before` below this level's floor, which clamps to 0 — so the bar sweeps the
    // whole width, which is exactly what earning a star should look like.
    const from = pct(movement.before);
    const to = pct(movement.after);
    // Non-finite means an input was not the number its type promised. Draw nothing rather than a
    // bar with a `NaN%` width, which CSS silently ignores and which reads as 0% progress.
    return Number.isFinite(from) && Number.isFinite(to) ? { from, to } : null;
  })();

  return (
    <Box sx={{ width: "100%" }}>
      <Stack
        direction="row"
        sx={{
          justifyContent: "space-between",
          mb: 1,
          "& > *": { flex: 1, minWidth: 0 },
          "& > *:not(:first-of-type)": GROOVE_SECTION,
        }}
      >
        <Stat
          label="Score"
          value={report.solved + " / " + report.size}
          color={TEXT_PRIMARY}
          icon={TrophyIcon}
          subLabel={(report.solved / report.size) * 100 + "%"}
        />
        <Stat
          label="Accuracy"
          value={report.qualityPercent + "%"}
          color={TEXT_PRIMARY}
          icon={AccuracyIcon}
          subLabel={
            report.qualityPercent >= 99
              ? "Perfect!"
              : report.qualityPercent > 85
                ? "Great job!"
                : report.qualityPercent > 70
                  ? "Good"
                  : report.qualityPercent > 55
                    ? "Fair"
                    : "Poor"
          }
        />
        <Stat
          label="Time"
          value={formatTime(report.elapsedSeconds)}
          color={TEXT_PRIMARY}
          icon={HourglassIcon}
          subLabel={"Avg: " + formatTime(report.elapsedSeconds / report.size)}
        />
        <Stat
          label="Wrong Moves"
          value={report.totalWrongMoves + ""}
          color={TEXT_PRIMARY}
          icon={MissesIcon}
          subLabel={"Hints: " + report.totalHints}
        />
      </Stack>

      <Stack direction="row" sx={{ width: "100%", gap: 2, flexWrap: { xs: "wrap", md: "nowrap" } }}>
        <Stack direction="column" sx={{ width: { xs: "100%", md: 350 }, gap: 0, flexShrink: 0 }}>
          <GamePanel inset={0} surface={SURFACE_800} sx={{ ...PANEL_SX, mt: 2 }}>
            <Stack direction="column" sx={{ alignItems: "center", gap: 1.5 }}>
              <Typography sx={{ color: ACCENT_BRIGHT, fontFamily: FONT.display, fontSize: "1.1rem", fontWeight: 700 }}>
                Session Grade
              </Typography>
              {/* The painted seal, which carries its own letter — so nothing is drawn over it.
                  A CSS ring is a poor companion to a rosette with a notched gilt edge, and the
                  glow behind it is keyed to the grade so a D does not read as an award.

                  Sized by HEIGHT with the width left to follow: the seals are portrait (240x287
                  to 240x290 after processing, since each has a differently shaped ribbon), so a
                  square box would squash them by a few percent, differently per grade. */}
              <Box
                component="img"
                src={GRADE_SEAL[report.grade] ?? GradeSealD}
                alt={`Grade ${report.grade}`}
                sx={{
                  height: SEAL_HEIGHT,
                  width: "auto",
                  display: "block",
                  mx: "auto",
                  filter: `drop-shadow(0 2px 6px rgba(0, 0, 0, 0.7)) drop-shadow(0 0 14px ${gradeColor}55)`,
                }}
              />
              <Typography sx={{ color: TEXT_SECONDARY, fontSize: "1rem", mb: 1 }}>{difficultyLabel}</Typography>
            </Stack>
          </GamePanel>
          <GamePanel inset={0} surface={SURFACE_800} sx={{ ...PANEL_SX, mt: 2 }}>
            <Stack direction="column">
              <Typography sx={{ color: ACCENT_BRIGHT, fontFamily: FONT.display, fontSize: "1.1rem", fontWeight: 700 }}>
                Mastery Progress
              </Typography>
              <Stack direction="row" sx={{ alignItems: "baseline", gap: 1, mt: 0.5 }}>
                <Typography
                  sx={{
                    color: TEXT_PRIMARY,
                    fontFamily: FONT.numeric,
                    fontSize: "2rem",
                    fontWeight: 700,
                    lineHeight: 1,
                  }}
                >
                  +{report.pointsEarned}
                </Typography>
                <Typography sx={{ color: TEXT_SECONDARY, fontSize: "1rem" }}>mastery points</Typography>
              </Stack>
              {movement && (
                <Box sx={{ mt: 1.5 }}>
                  {/* Stars first, then the bar: the stars say WHICH level, the bar says how far into
                      it. Both are needed — a bar alone cannot distinguish halfway through level 1
                      from halfway through level 4. */}
                  <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                    <MasteryStars level={movement.levelAfter} size={20} />
                    <Typography sx={{ color: TEXT_MUTED, fontSize: "0.85rem", fontWeight: 600 }}>
                      {mastered ? "Mastered" : `Level ${movement.levelAfter}`}
                    </Typography>
                  </Stack>

                  {/* Animated from where the theme WAS to where it is now, so the session's
                      contribution is something the player watches happen rather than a number they
                      have to difference themselves. See MasteryBar. */}
                  {bar && <MasteryBar from={bar.from} to={bar.to} />}

                  <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
                    <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem", fontWeight: 600 }}>
                      {movement.before} → {movement.after} pts
                    </Typography>
                    {/* Only when there is a next level AND the span to measure it. */}
                    {!mastered && movement.span !== null && movement.intoLevel !== null && (
                      <Typography sx={{ color: TEXT_MUTED, fontSize: "0.85rem" }}>
                        {Math.max(0, movement.span - movement.intoLevel)} to Lvl {movement.levelAfter + 1}
                      </Typography>
                    )}
                  </Stack>

                  {/* The reward moment. Mastered outranks a level-up: reaching level 5 sets both
                  flags, and announcing "level up" for the session that finished the theme
                  would bury the larger news. */}
                  {(movement.masteredNow || movement.leveledUp) && (
                    <Typography
                      sx={{
                        mt: 1,
                        px: 1.25,
                        py: 0.75,
                        display: "inline-block",
                        borderRadius: "6px",
                        backgroundColor: SURFACE_900,
                        color: ACCENT_BRIGHT,
                        border: `1px solid ${ACCENT_PRIMARY}`,
                        fontFamily: FONT.display,
                        fontSize: "0.9rem",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                      }}
                    >
                      {movement.masteredNow
                        ? "Theme mastered"
                        : `Level ${movement.levelBefore} → ${movement.levelAfter}`}
                    </Typography>
                  )}
                </Box>
              )}
              <Box sx={{ mt: 1, pt: 0, borderTop: `1px solid ${SURFACE_BORDER}` }}>
                <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mt: 1 }}>
                  <Stack direction="row" sx={{ alignItems: "center", gap: 1.5 }}>
                    <Typography sx={{ color: COLOR_SUCCESS, fontSize: "0.95rem", fontWeight: 700 }}>
                      +{report.xpEarned} XP
                    </Typography>
                    {/* Gems the session paid: mastery levels crossed, plus anything its XP
                        level-ups granted. Beside XP because both are account-wide rewards,
                        unlike the per-theme mastery figures above.

                        Truthiness rather than `!= null`, unlike ratingChange below: a zero
                        gem award is reported as null by the server, so there is no
                        "genuinely zero" case to distinguish. */}
                    {report.gemAward && <GemGain amount={report.gemAward.amount} size={16} />}
                  </Stack>
                  {/* The session's net puzzle-rating movement, beside XP because both are
                      account-wide rewards from this session — as opposed to the mastery figures
                      above, which belong to this theme alone.

                      `!= null` rather than a truthiness check: a net 0 is a real outcome (wins and
                      losses cancelling out) and must show, where null means nothing was rated. */}
                  {report.ratingChange != null && <RatingChange delta={report.ratingChange} />}
                </Stack>
              </Box>
            </Stack>
          </GamePanel>
        </Stack>
        <GamePanel
          inset={0}
          surface={SURFACE_800}
          sx={{ ...PANEL_SX, mt: 2, width: { xs: "100%", md: "auto" }, flex: 1 }}
        >
          <Stack
            direction="row"
            sx={{ ...ROW_SX, ...LABEL_SX, color: TEXT_MUTED, borderBottom: `1px solid ${SURFACE_BORDER}` }}
          >
            <Box sx={CELL.ordinal}>#</Box>
            <Box sx={CELL.outcome}>Result</Box>
            <Box sx={CELL.number}>Rating</Box>
            <Box sx={CELL.number}>Moves</Box>
            <Box sx={CELL.number}>Misses</Box>
            <Box sx={CELL.number}>Hints</Box>
            <Box sx={CELL.score}>Score</Box>
          </Stack>
          {onReview && (
            <Typography sx={{ ...ROW_SX, color: TEXT_MUTED, fontSize: "0.75rem", py: 0.5, minHeight: 0 }}>
              Select a puzzle to step through its solution
            </Typography>
          )}
          {results.map((row) => (
            <ResultRow key={row.ordinal} row={row} onReview={onReview} />
          ))}
        </GamePanel>
      </Stack>
    </Box>
  );
}

/**
 * The session's net puzzle-rating movement.
 *
 * The one figure on this card that can be NEGATIVE — every other reward here only rises — so it
 * carries an explicit sign and takes its colour from the direction. A bare "-8" in the success
 * green the XP beside it uses would read as a gain.
 *
 * Zero is shown, and shown neutrally: it means the session's wins and losses cancelled, which is
 * a real result and different from not being rated at all (the caller checks for null).
 */
function RatingChange({ delta }: { delta: number }) {
  const tone = delta > 0 ? COLOR_SUCCESS : delta < 0 ? COLOR_ERROR : TEXT_MUTED;
  const sign = delta > 0 ? "+" : ""; // a negative number brings its own sign
  return (
    <Typography sx={{ color: tone, fontSize: "0.95rem", fontWeight: 700 }}>
      {sign}
      {delta} rating
    </Typography>
  );
}

/**
 * Seconds as m:ss.
 *
 * Rounds first, because the per-puzzle average is a division and `seconds % 60` on a fractional
 * value produces "1:23.4000000001". Whole seconds are the only useful precision here anyway.
 */
/**
 * The mastery bar, animated from `from` to `to` on mount.
 *
 * GiltBar already transitions its width, so the animation is nothing more than rendering the BEFORE
 * value first and setting the AFTER value once. That has to happen in an effect rather than during
 * render: setting the final width in the same paint gives the browser nothing to interpolate from
 * and the bar simply appears full.
 *
 * `requestAnimationFrame`, not a timeout — one frame is the shortest delay that guarantees the
 * first width has been painted, and it keeps the sweep tied to the compositor rather than to a
 * timer that might fire before layout.
 */
function MasteryBar({ from, to }: { from: number; to: number }) {
  const [percent, setPercent] = useState(from);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPercent(to));
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <GiltBar percent={percent} height={10} sx={{ my: 0.75 }} />;
}

const formatTime = (seconds: number) => {
  const whole = Math.max(0, Math.round(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};

const GROOVE_SECTION = {
  borderTop: { xs: "1px solid rgba(0, 0, 0, 0.6)", md: 0 },
  borderLeft: { xs: 0, md: "1px solid rgba(0, 0, 0, 0.6)" },
  boxShadow: {
    xs: `inset 0 1px 0 ${SURFACE_BORDER}`,
    md: `inset 1px 0 0 ${SURFACE_BORDER}`,
  },
} as const;

function Stat({
  label,
  value,
  color,
  icon,
  subLabel,
}: {
  label: string;
  value: string;
  color: string;
  icon: string;
  subLabel?: string;
}) {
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
      }}
    >
      <Typography sx={{ color: TEXT_SECONDARY, fontSize: "1.3rem", letterSpacing: "0.04em", mt: 0.4 }}>
        {label}
      </Typography>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: 1.5, mt: 0.5 }}>
        <Box
          component="img"
          src={icon}
          alt=""
          aria-hidden
          sx={{ width: 35, height: 35, flexShrink: 0, objectFit: "contain", display: "block" }}
        />
        <Typography
          sx={{
            fontFamily: FONT.display,
            fontSize: "1.5rem",
            fontWeight: 700,
            lineHeight: 1,
            color,
            marginTop: "5px",
          }}
        >
          {value}
        </Typography>
      </Stack>

      {subLabel && (
        <Typography sx={{ color: "#b3da6a", fontSize: "1.2rem", letterSpacing: "0.04em", mt: 0.2 }}>
          {subLabel}
        </Typography>
      )}
    </Box>
  );
}

const LABEL_SX = {
  fontSize: "0.72rem",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase" as const,
};

const ROW_SX = {
  alignItems: "center",
  minHeight: ROW_HEIGHT,
  px: 1.5,
  gap: 1,
};

/** Fixed widths so the columns line up down the table without a real grid. */
const CELL = {
  ordinal: { width: 24, color: TEXT_MUTED, fontFamily: FONT.numeric, fontSize: "0.8rem", flexShrink: 0 },
  outcome: { flex: 1, minWidth: 90, display: "flex", fontFamily: FONT.numeric, alignItems: "center", gap: 0.75 },
  number: { width: 58, textAlign: "right" as const, fontFamily: FONT.numeric, fontSize: "0.8rem", flexShrink: 0 },
  score: { width: 54, textAlign: "right" as const, fontFamily: FONT.numeric, fontSize: "0.8rem", flexShrink: 0 },
};

/**
 * One puzzle's line.
 *
 * `outcome` may be null — a session can complete with puzzles never reached only if the
 * server ends it early, but the field is nullable so this must not assume otherwise.
 *
 * The badge art is the SAME as the session's step row, so a puzzle that showed green while
 * playing is green here too.
 */
function ResultRow({ row, onReview }: { row: AcademySessionPuzzleResult; onReview?: (ordinal: number) => void }) {
  const solved = row.outcome === "SOLVED";
  const skipped = row.outcome === "SKIPPED";
  // Only a puzzle that was reached has a line to step through.
  const reviewable = Boolean(onReview) && (solved || skipped);
  return (
    <Stack
      direction="row"
      {...(reviewable
        ? {
            component: "button" as const,
            type: "button" as const,
            onClick: () => onReview?.(row.ordinal),
            "aria-label": `Review puzzle ${row.ordinal}`,
          }
        : {})}
      sx={{
        ...ROW_SX,
        "&:not(:last-of-type)": { borderBottom: `1px solid ${SURFACE_900}` },
        ...(reviewable
          ? {
              // A row is a whole-width button here, unlike the theme cards where the same idea
              // needed an overlay: a table row holds only phrasing content, so it can BE the
              // button without invalid nesting.
              width: "100%",
              appearance: "none",
              background: "transparent",
              border: "none",
              font: "inherit",
              textAlign: "left",
              cursor: "pointer",
              transition: "background-color 0.12s ease",
              "&:hover": { backgroundColor: SURFACE_900 },
              "&:focus-visible": { outline: `2px solid ${ACCENT_BRIGHT}`, outlineOffset: "-2px" },
            }
          : {}),
      }}
    >
      <Box sx={CELL.ordinal}>{row.ordinal}</Box>
      <Box sx={CELL.outcome}>
        {(solved || skipped) && (
          <Box
            component="img"
            src={solved ? StatusComplete : StatusSkipped}
            alt=""
            aria-hidden
            sx={{ width: 18, height: 18, display: "block", flexShrink: 0 }}
          />
        )}
        <Typography
          sx={{
            color: solved ? COLOR_SUCCESS : skipped ? COLOR_ERROR : TEXT_MUTED,
            fontSize: "0.82rem",
            fontWeight: 600,
          }}
        >
          {solved ? "Solved" : skipped ? "Skipped" : "Not reached"}
        </Typography>
      </Box>
      <Box sx={{ ...CELL.number, color: TEXT_SECONDARY }}>{row.rating}</Box>
      <Box sx={{ ...CELL.number, color: TEXT_MUTED }}>{row.solverMoves}</Box>
      <Box sx={{ ...CELL.number, color: row.wrongMoves > 0 ? COLOR_ERROR : TEXT_MUTED }}>{row.wrongMoves}</Box>
      <Box sx={{ ...CELL.number, color: row.hintLevel > 0 ? COLOR_ERROR : TEXT_MUTED }}>{row.hintLevel}</Box>
      {/* Score as a percentage: it arrives 0..1 and is this puzzle's contribution to the
          session's quality, so the same units as the headline figure. */}
      <Box sx={{ ...CELL.score, color: row.score > 0 ? TEXT_PRIMARY : TEXT_MUTED, fontWeight: 700 }}>
        {Math.round(row.score * 100)}%
      </Box>
    </Stack>
  );
}
