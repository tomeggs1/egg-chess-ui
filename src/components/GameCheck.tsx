import { Box } from "@mui/material";
import type { BoxProps } from "@mui/material";
import { BUTTON_FRAME, CHECK, FONT } from "../theme/tokens";
import { raiseInitials } from "./plaque";

/**
 * A boolean, drawn as a shield: gold rim and tick when set, bare slate when not.
 *
 * A CHECKBOX, NOT A SWITCH — `role="checkbox"` with `aria-checked`, so space and
 * enter both toggle it. That is the honest semantic for the places this
 * replaces: none of them are "apply now vs commit later", they are just facts
 * about the form or the board.
 *
 * The label is part of the control, not a sibling: it sits inside the button, so
 * clicking the word toggles the shield the way a real <label> would. Callers
 * that already have a field caption to the left keep it — this label names the
 * VALUE, not the field. StartGameDialog reads "Rated:" as the caption and then
 * "Rated" or "Casual" as the value.
 *
 * Sized by height; see CHECK for why, and for the resolution ceiling on the art.
 */

export interface GameCheckProps extends Omit<BoxProps, "onChange"> {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /**
   * The word beside the shield. It names the value, so it is free to change
   * with state — "Rated" / "Casual" rather than a fixed field name.
   */
  label: string;
  size?: "small" | "medium";
  disabled?: boolean;
}

export function GameCheck({
  checked,
  onChange,
  label,
  size = "medium",
  disabled,
  sx,
  ...rest
}: GameCheckProps) {
  const h = CHECK.height[size];

  return (
    <Box
      component="button"
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      sx={[
        {
          display: "inline-flex",
          alignItems: "center",
          gap: `${CHECK.gap}px`,
          background: "none",
          border: 0,
          padding: "4px 2px",
          cursor: disabled ? "default" : "pointer",
          fontFamily: FONT.display,
          fontSize: CHECK.fontSize[size],
          letterSpacing: "0.05em",
          lineHeight: 1,
          whiteSpace: "nowrap",
          color: checked ? CHECK.label.on : CHECK.label.off,
          textShadow: BUTTON_FRAME.textShadow,
          opacity: disabled ? 0.5 : 1,
          // Only the shield lifts. Moving the label with it makes the whole row
          // twitch, which is a lot of motion for a checkbox.
          "& img": { display: "block", flexShrink: 0, transition: "transform 0.12s ease" },
          ...(disabled ? null : { "&:hover img": { transform: "translateY(-1px)" } }),
          "&:active img": { transform: "translateY(0)" },
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
      {...rest}
    >
      <img src={checked ? CHECK.art.on : CHECK.art.off} alt="" height={h} />
      {raiseInitials(label, BUTTON_FRAME.capsRatio)}
    </Box>
  );
}

export default GameCheck;
