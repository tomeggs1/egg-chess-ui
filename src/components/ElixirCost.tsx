import { Box } from "@mui/material";
import { SmallIcon } from "./SmallIcon";

/**
 * A price in elixir — the elixir mark and an amount, set tight together.
 * Mirrors GemCost's shape (wrap as one flex item so a GameButton's icon-to-
 * label gap doesn't split the mark from its number). Unlike GemCost, no
 * measured optical-rise correction here yet — not verified for this icon.
 */
export function ElixirCost({ amount, size }: { amount: number; size?: number }) {
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "0.28em", lineHeight: 1 }}>
      <SmallIcon name="elixir" size={size} />
      {amount}
    </Box>
  );
}

export default ElixirCost;
