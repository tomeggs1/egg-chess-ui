import { Box } from "@mui/material";
import { SmallIcon } from "./SmallIcon";

/**
 * A price in Gems — the gem mark and an amount, set tight against each other.
 *
 * Its own component because a price is a UNIT: inside a `GameButton` every child
 * becomes a flex item and picks up the button's `0.55em` icon-to-label gap, which
 * pushes the amount away from the gem it belongs to and reads as two separate
 * things. Wrapping them makes the pair one item, so the button's gap separates
 * the label from the price and this narrower gap holds the price together.
 *
 * Deliberately no "gems" wording — the mark says it, and a plaque must never wrap.
 */
/**
 * Optical correction, in em so it holds at every button size.
 *
 * `align-items: center` centres BOXES, and the gem's box is not the same shape as
 * a line of capitals: with `line-height: 1` the text box reserves descender space
 * that Cinzel's caps never occupy, so the caps' ink sits above its box centre
 * while the gem's ink is centred in its own. Measured at 8x zoom, the gem landed
 * 0.62 / 0.75 / 0.94px low at the small / medium / large sizes — 0.047em in all
 * three, hence one value rather than three.
 *
 * What makes it visible rather than merely measurable is that the overhang is
 * lopsided: the gem clears the capitals by about 0.7px above and 2.3px below, so
 * the eye reads it as sitting low even though its box is centred.
 */
const OPTICAL_RISE = "0.05em";

export function GemCost({ amount, size }: { amount: number; size?: number }) {
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.28em",
        lineHeight: 1,
        // Transform, not margin: it must not move anything around it.
        "& img": { transform: `translateY(-${OPTICAL_RISE})` },
      }}
    >
      {/* `size` only matters OUTSIDE a GameButton. Inside one, the button's own
          `& img { height: ... }` rule overrides it so the gem tracks the button's icon
          size — which is why this went unnoticed until the cost appeared in a dialog,
          where nothing set a height and SmallIcon's 24px default towered over 0.85rem
          text. Callers on a plain surface should pass a size near their own font size. */}
      <SmallIcon name="gem" size={size} />
      {amount}
    </Box>
  );
}

export default GemCost;
