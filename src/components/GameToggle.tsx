import { Box } from "@mui/material";
import type { BoxProps, SxProps, Theme } from "@mui/material";
import type { ReactNode } from "react";
import { BUTTON_FRAME, FONT, TOGGLE } from "../theme/tokens";
import { plaqueMetrics, raiseInitials } from "./plaque";

/**
 * The app's segmented selector — one plaque with the gilt fill moving between
 * its segments.
 *
 * SINGLE-SELECT ONLY, because all four call sites are. MUI's ToggleButtonGroup
 * also does multi-select and every one of them passed `exclusive`; supporting a
 * mode nothing uses would mean shipping an untested branch.
 *
 * HOW THE ART WORKS
 * -----------------
 * The same four slices GameButton uses, with the caps SPLIT ACROSS THE GROUP
 * rather than wrapped around each segment:
 *
 *   first segment   left cap + fill
 *   middle segments fill only
 *   last segment    fill + right cap
 *
 * and each segment draws in `primary` art when selected, `secondary` otherwise.
 * So the gilt cap travels with the selection — gold on the left when the first
 * option is active, on the right for the last, dark at both ends when it is one
 * in the middle. That falls out of the construction rather than being special-
 * cased.
 *
 * No new assets, and the group inherits whatever the button art is doing.
 *
 * A segment uses ONE stretched fill, where GameButton lays down two natural
 * halves plus a filler to keep grain continuous. That machinery exists because
 * a button can be 400px wide against a 248px slice. A segment is 80-150px, so
 * the fill is scaled by roughly 0.6-1.2x and the grain never diverges far
 * enough from the cap beside it to show. If segments ever get much wider, that
 * assumption is the thing to revisit.
 */

export interface GameToggleOption<T extends string> {
  value: T;
  label: string;
  /** Leading glyph. Sized to the tier, like GameButton's. */
  icon?: ReactNode;
}

export interface GameToggleProps<T extends string> extends Omit<BoxProps, "onChange"> {
  options: ReadonlyArray<GameToggleOption<T>>;
  value: T;
  onChange: (value: T) => void;
  /** Matches GameButton's tiers, so a toggle beside a button lines up. */
  size?: "small" | "medium";
  /**
   * Draw the glyph alone. `label` is still required and still reaches screen
   * readers as the segment's accessible name — it is only hidden visually.
   */
  iconOnly?: boolean;
  disabled?: boolean;
  /** Labels the group for screen readers, e.g. "Move notation". */
  "aria-label"?: string;
}

export function GameToggle<T extends string>({
  options,
  value,
  onChange,
  size = "medium",
  iconOnly,
  disabled,
  sx,
  ...rest
}: GameToggleProps<T>) {
  const f = BUTTON_FRAME;
  const m = plaqueMetrics(size);
  // Only the glyph changes size in icon-only mode; the padding is shared.
  const iconPx = iconOnly ? m.px(TOGGLE.iconOnly.icon) : m.icon;

  return (
    <Box
      role="group"
      sx={[
        {
          display: "inline-flex",
          // Without this the z-index:-1 art escapes to the root stacking context
          // and paints under whatever panel the group sits on.
          isolation: "isolate",
          height: m.height,
          opacity: disabled ? 0.55 : 1,
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
      {...rest}
    >
      {options.map((o, i) => {
        const selected = o.value === value;
        const art = f.art[size][selected ? "primary" : "secondary"][disabled ? "disabled" : "default"];
        const first = i === 0;
        const last = i === options.length - 1;
        // The fill overlaps each cap it meets by 1px: at some sizes the layers
        // round apart and show the page through the join as a hairline.
        const insetL = first ? m.cap - 1 : 0;
        const insetR = last ? m.cap - 1 : 0;

        // WHICH HALF FILLS THE SEGMENT DEPENDS ON WHICH CAP IT MEETS.
        //
        // The two halves are cut from opposite ends of the source tile:
        // mid-left's first column is the one that follows the left cap, and
        // mid-right's last column is the one that precedes the right cap. Fill
        // a right-capped segment with mid-left and its right edge comes from
        // the START of the tile while the cap continues from the END — two
        // places that were never adjacent, so the join shows as a visible line.
        // It showed most on the gilt, where the field is bright.
        //
        // Stretching preserves the endpoints, so anchoring the correct half to
        // the cap it meets keeps the join exact at any segment width.
        const rightCapped = last && !first;
        const fill = rightCapped ? art.midRight : art.midLeft;
        const fillPos = rightCapped ? `right ${insetR}px center` : `${insetL}px center`;

        const layers = [
          // First, so it paints ON TOP of the art it divides.
          !first && TOGGLE.seam,
          first && `url(${art.left}) left center / ${m.cap}px 100% no-repeat`,
          last && `url(${art.right}) right center / ${m.cap}px 100% no-repeat`,
          `url(${fill}) ${fillPos} /` + ` calc(100% - ${insetL + insetR}px) 100% no-repeat`,
        ]
          .filter(Boolean)
          .join(",");

        const segmentSx: SxProps<Theme> = {
          position: "relative",
          border: 0,
          background: "none",
          padding: `0 ${m.padX}px`,
          cursor: disabled ? "default" : "pointer",
          isolation: "isolate",
          height: m.height,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "0.5em",
          // NOT "inherit" — that picked up the body face and the labels lost the
          // small-capital lettering entirely, because the raised-initial treatment
          // depends on Cinzel having small caps in its lowercase slots.
          fontFamily: FONT.display,
          letterSpacing: "0.09em",
          lineHeight: 1,
          whiteSpace: "nowrap",
          fontWeight: f.weight[selected ? "primary" : "secondary"],
          fontSize: m.fontSize,
          color: selected ? f.label.primary : f.label.secondary,
          textShadow: f.textShadow,
          "&::before": {
            content: '""',
            position: "absolute",
            inset: 0,
            zIndex: -1,
            background: layers,
            transition: "filter 0.15s ease",
          },
          ...(disabled
            ? null
            : { "&:hover::before": { filter: f.hover } }),
          "& img, & svg": { height: iconPx, width: "auto", display: "block" },
        };

        return (
          <Box
            key={o.value}
            component="button"
            type="button"
            // Matches what MUI's ToggleButton reported, so nothing that keyed
            // off the old markup has to change.
            aria-pressed={selected}
            // With no visible text the glyph is the only content, so the label
            // has to reach assistive tech some other way — and `title` gives
            // sighted users the same word on hover.
            aria-label={iconOnly ? o.label : undefined}
            title={iconOnly ? o.label : undefined}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            sx={segmentSx}
          >
            {o.icon}
            {!iconOnly && raiseInitials(o.label, f.capsRatio)}
          </Box>
        );
      })}
    </Box>
  );
}

export default GameToggle;
