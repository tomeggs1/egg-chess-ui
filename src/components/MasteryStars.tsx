import { Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import GoldStar from "../assets/images/gold-star.webp";

/** Mastery tops out at 5 levels — see AcademyMastery on the server. */
const DEFAULT_MAX = 5;

/**
 * Default star WIDTH in px. The art is 71x66 after trimming, so this is ~4x and
 * there is headroom to about 32px before it softens — comfortably more than the
 * first source (31x33) allowed.
 *
 * Width, not a square: the star is very slightly wider than tall (71:66), so
 * pinning both axes to one number stretched it ~8% vertically. Height is left to
 * follow the aspect, and since every star is the same asset the row still lines up
 * exactly.
 */
const DEFAULT_SIZE = 18;

/**
 * Unearned stars are the SAME asset, desaturated and dimmed, rather than a second
 * piece of art — so the two states can never drift apart if the star is redrawn.
 *
 * 0.4 is measured, not guessed: against the dark surfaces these sit on, 0.55 still
 * reads as earned silver and 0.28 all but disappears. 0.4 is unmistakably "not
 * yet" while staying visible enough to count at a glance.
 */
const UNEARNED_FILTER = "grayscale(1) brightness(0.6)";

interface MasteryStarsProps {
  /** Stars earned. Clamped into 0..max, so a raw server value is safe to pass. */
  level: number;
  /** Total stars shown. Defaults to the 5 mastery levels. */
  max?: number;
  /** Star width in px; height follows the art's aspect. */
  size?: number;
  /** Space between stars in px. */
  gap?: number;
  /**
   * Overrides the dimming applied to unearned stars.
   *
   * Exists for parchment: UNEARNED_FILTER is tuned against the dark surfaces these
   * normally sit on, and on a light sheet `brightness(0.6)` leaves a grey star at
   * almost exactly the parchment's own value — visible as a shape but not as
   * "unearned". Callers on parchment pass a heavier filter.
   */
  unearnedFilter?: string;
  /** Applied to the wrapper, for positioning at the call site. */
  sx?: SxProps<Theme>;
}

/**
 * Mastery as a row of stars: earned ones gold, the rest dark.
 *
 * Intentionally dumb — it takes a level and draws it. The points-to-level ladder
 * lives server-side and arrives on each theme as `level`, so nothing here needs to
 * know the thresholds.
 *
 * `inline-flex` so it can sit inline beside a theme name, and the whole row is one
 * `role="img"` with a single label: five separately-announced stars would be noise,
 * and the count is the only thing a screen reader needs.
 */
export function MasteryStars({
  level,
  max = DEFAULT_MAX,
  size = DEFAULT_SIZE,
  gap = 2,
  unearnedFilter = UNEARNED_FILTER,
  sx,
}: MasteryStarsProps) {
  const total = Math.max(0, Math.round(max));
  const earned = Math.max(0, Math.min(total, Math.round(level)));

  return (
    <Box
      role="img"
      aria-label={`Mastery ${earned} of ${total}`}
      sx={[
        { display: "inline-flex", alignItems: "center", gap: `${gap}px`, flexShrink: 0, lineHeight: 0 },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {Array.from({ length: total }, (_, i) => (
        <Box
          key={i}
          component="img"
          src={GoldStar}
          alt=""
          aria-hidden
          sx={{
            width: size,
            // Not `size` again — see DEFAULT_SIZE: the art is 71x66, so a square
            // box would stretch it vertically.
            height: "auto",
            display: "block",
            flexShrink: 0,
            ...(i < earned ? {} : { filter: unearnedFilter }),
          }}
        />
      ))}
    </Box>
  );
}
