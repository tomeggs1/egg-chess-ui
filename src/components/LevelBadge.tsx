import { Box } from "@mui/material";
import badgeSrc from "../assets/images/title-badge-small.webp";
import { FONT, MAIN_WHITE } from "../constants";

/**
 * The numeral's diameter as a fraction of the badge: the art's gold rim leaves a
 * navy hole 72% of the full width (measured off the asset), and the number is
 * kept inside that hole rather than crowding the rim.
 */
const HOLE_RATIO = 0.72;
/**
 * Font size as a fraction of the hole's diameter, sized for two digits.
 *
 * The binding constraint is that the hole is ROUND but the text block is not:
 * what has to fit is the block's CORNER, not its width. For Roboto Bold a
 * two-digit block is ~1.14em wide by ~0.71em tall, putting its corner at 0.67em
 * from the centre — so the font can only reach ~1.49x the hole's RADIUS before
 * the digits start poking into the gold rim. This sits just inside that.
 */
const GLYPH_RATIO = 0.68;

interface LevelBadgeProps {
  /** The player's XP level. Nothing renders until it's known. */
  level?: number | null;
  /** Badge diameter in px. The art is 60px, so keep this at or under ~30. */
  size?: number;
}

/**
 * A gold medallion stamped with the player's XP level. The art is a fixed 60px
 * asset (2x the intended 25-30px render) and the numeral is laid over its navy
 * centre in white.
 *
 * Purely decorative sizing-wise: it has no layout footprint of its own beyond
 * `size`, so callers position it absolutely (NavPlayerCard pins it to the
 * avatar's lower right).
 */
export function LevelBadge({ level, size = 28 }: LevelBadgeProps) {
  if (level == null) return null;

  const digits = String(level).length;
  // Two digits is the design target. Three+ would spill over the rim, so shrink
  // the glyph to keep it inside the hole instead of letting it collide.
  const fontSize = size * HOLE_RATIO * GLYPH_RATIO * (digits >= 3 ? 0.72 : 1);

  return (
    <Box
      // The number is the content, but "12" alone says nothing out of context —
      // label the badge and hide the numeral so it's announced once, with it.
      role="img"
      aria-label={`Level ${level}`}
      sx={{ position: "relative", width: size, height: size, flexShrink: 0, lineHeight: 0 }}
    >
      <Box
        component="img"
        src={badgeSrc}
        alt=""
        aria-hidden
        sx={{ display: "block", width: "100%", height: "100%" }}
      />
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeItems: "center",
          // Roboto is the theme's numeric face (tabular, so the badge doesn't
          // jitter in width as the level ticks over).
          fontFamily: FONT.numeric,
          fontWeight: 700,
          fontSize: `${fontSize.toFixed(2)}px`,
          lineHeight: 1,
          color: MAIN_WHITE,
          // Stamped into the enamel: a hard contact shadow directly beneath the
          // glyph, a soft halo so it holds up over the navy's gradient, and a
          // faint trace above so it sits in the surface rather than floating.
          textShadow: [
            "0 1px 1px rgba(0, 0, 0, 0.9)",
            "0 0 3px rgba(0, 0, 0, 0.55)",
            "0 -1px 0 rgba(0, 0, 0, 0.35)",
          ].join(", "),
        }}
      >
        {level}
      </Box>
    </Box>
  );
}
