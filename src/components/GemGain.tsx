import { Box } from "@mui/material";
import { SmallIcon } from "./SmallIcon";
import { ACCENT_BRIGHT } from "../theme/tokens";

/**
 * Gems EARNED by an event — "gem, +N".
 *
 * Sibling to `GemCost` rather than a mode of it, because the two say opposite
 * things: a cost is a price you are about to pay and belongs on a button, a gain is
 * a reward that already happened and belongs in a summary. Sharing one component
 * would mean a `sign` or `variant` prop whose only job is to remember which.
 *
 * Gilt rather than the green used for XP gains: green is this palette's "advantage"
 * colour, and gems aren't an advantage — they're a reward. Gold also matches the
 * `+X XP` floater it sits beside.
 */
export function GemGain({ amount, size = 17 }: { amount: number; size?: number }) {
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.3em",
        color: ACCENT_BRIGHT,
        fontWeight: 700,
        fontVariantNumeric: "tabular-nums",
        lineHeight: 1,
        whiteSpace: "nowrap",
      }}
    >
      <SmallIcon name="gem" size={size} />
      +{amount}
    </Box>
  );
}

export default GemGain;
