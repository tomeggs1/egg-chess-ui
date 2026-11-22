import { Children, Fragment, type ReactNode } from "react";
import { Button as MuiButton } from "@mui/material";
import type { ButtonProps } from "@mui/material";
import { BUTTON, BUTTON_FRAME, FONT } from "../theme/tokens";

/**
 * The app's button — a raster gilt or slate plaque.
 *
 * `variant` is the only colour input, deliberately. The `Button` this replaces
 * declared a `type` prop that never reached its styling — the colour actually
 * came from `style.backgroundColor` — so every call site passed its own hex and
 * no two buttons agreed. Adding a colour prop here would recreate that.
 *
 * HOW THE ART IS ASSEMBLED
 * ------------------------
 * Four slices: two ornamental caps and two long halves of the field. Each half
 * is keyed to its own cap — mid-left's first column is the very next column
 * after the left cap's last — and laid down at 1:1, so nothing that touches a
 * cap is ever stretched. They crossfade where they meet. See BUTTON_FRAME for
 * why a single stretched centre could not be made to work.
 *
 * Three stacked layers, which is why the art is a child element rather than a
 * pseudo — an element brings its own ::before and ::after:
 *
 *   .art          the two caps, plus mid-left STRETCHED across the whole span
 *   .art::before  mid-left at 1:1, keyed to the left cap, fading out
 *   .art::after   mid-right at 1:1, keyed to the right cap, fading in
 *
 * The stretched copy underneath does nothing on a normal button; it guarantees
 * coverage on one too wide for two natural halves to reach across, and it shows
 * only in the middle, behind both crossfades. Past roughly 230px at `medium`
 * there is a slightly smoother band there. It never reaches a cap.
 *
 * Both halves are INSET to the span between the caps, and that inset is what
 * keeps the chamfered corners transparent: a half at natural size overhangs a
 * narrow button, and clipping it here throws the overhang away instead of
 * letting it bury a cap's ornament or fill in its corners.
 *
 * The geometry is computed in JS from `size` rather than with CSS `round()`, so
 * every layer lands on whole pixels without depending on a fairly new function
 * whose absence would break the art entirely rather than degrade it. The
 * consequence: HEIGHT COMES FROM `size`. Overriding it through `sx` scales the
 * art's box without rescaling the slices, and the caps will smear.
 *
 * Four states:
 *
 *   default   the painted plaque
 *   hover     the same art, lit by a filter — the sheet's painted hover row
 *             reads as a different button rather than this one highlighted
 *   pressed   the painted pressed plaque, bevel inverted in the art itself
 *   disabled  the painted disabled plaque, muted label, dark-only text shadow
 */

export type GameButtonVariant = "primary" | "secondary";

export interface GameButtonProps extends Omit<ButtonProps, "variant" | "color"> {
  variant?: GameButtonVariant;
  /**
   * Marks a destructive action by tinting the label red. The fill is unchanged.
   *
   * Only legible on `secondary` — no red clears AA on the gilt primary fill
   * (2.05:1 at best). See BUTTON.dangerText for the measurements.
   */
  danger?: boolean;
  /** Stretch to the container. `fullWidth` on MuiButton also works. */
  block?: boolean;
}

/**
 * Split a text label so the initial of each word can outrank the rest.
 *
 * Done in JS rather than with `text-transform: capitalize` because the two do
 * not compose: once the tail of a word is wrapped in its own element, browsers
 * disagree about whether that element begins a new word, and `capitalize` can
 * raise a letter mid-word. Casing here is explicit, so the result is the same
 * everywhere.
 *
 * Only string children are touched. An icon, or any element a caller passes,
 * goes through untouched.
 */
function raiseInitials(node: ReactNode, ratio: number): ReactNode {
  if (typeof node === "number") node = String(node);
  if (typeof node !== "string") return node;
  // ONE wrapper, and it is load-bearing. The button is display:inline-flex with
  // a gap, so every bare text node and every span would otherwise become its own
  // flex item and the gap would open up mid-word — "P lay N ow". Wrapping the
  // whole label makes it a single flex item, and normal inline layout applies
  // inside it. The gap then does only its real job: icon to label.
  return (
    <span className="GameButton-label">
      {/* Split on whitespace but KEEP it, or the label loses its word spacing. */}
      {node.split(/(\s+)/).map((part, i) => {
        if (!part || /^\s+$/.test(part)) return part;
        const rest = part.slice(1);
        return (
          <Fragment key={i}>
            {part[0].toUpperCase()}
            {rest && (
              <span className="GameButton-smalls" style={ratio === 1 ? undefined : { fontSize: `${ratio}em` }}>
                {rest.toLowerCase()}
              </span>
            )}
          </Fragment>
        );
      })}
    </span>
  );
}

/** CSS custom properties for one state's four slices, at this button's own size tier. */
function slices(size: "small" | "medium" | "large", variant: GameButtonVariant, state: "default" | "pressed" | "disabled") {
  const a = BUTTON_FRAME.art[size][variant][state];
  return {
    "--gb-l": `url(${a.left})`,
    "--gb-r": `url(${a.right})`,
    "--gb-ml": `url(${a.midLeft})`,
    "--gb-mr": `url(${a.midRight})`,
  };
}

export function GameButton({
  variant = "secondary",
  danger,
  block,
  size = "medium",
  sx,
  disabled,
  children,
  ...rest
}: GameButtonProps) {
  const f = BUTTON_FRAME;
  const h = f.height[size];
  const s = h / f.source;
  // Whole pixels, so the caps and the halves resample onto one grid. At a
  // fractional cap the two images land on different subpixel phases and the
  // join shows as a visible edge.
  const px = (n: number) => `${Math.round(n * s)}px`;
  const cap = px(f.cap);
  const nat = px(f.mid);
  const fade = px(f.fade);

  return (
    <MuiButton
      disableElevation
      disableRipple
      disabled={disabled}
      size={size}
      sx={[
        {
          position: "relative",
          // Without this the z-index:-1 art escapes to the root stacking
          // context and paints UNDER whatever panel the button sits on, i.e.
          // the button disappears entirely. Isolating keeps it behind the label.
          isolation: "isolate",
          height: h,
          minWidth: block ? 0 : px(f.minWidth),
          width: block ? "100%" : undefined,
          padding: `0 ${px(f.padX)}`,
          // The plaque IS the border and the corners are cut into the art.
          border: "none",
          borderRadius: 0,
          background: "none",
          boxShadow: "none",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "0.55em",
          fontFamily: FONT.display,
          // none, not `capitalize` — raiseInitials() sets the casing itself.
          textTransform: "none",
          letterSpacing: "0.09em",
          // A plaque must never wrap. The art is a fixed-height slab, so a
          // second line spills straight out of it — that is what happened to
          // "Flip board" in the explorer and to "Draw offered" beside Resign,
          // both times because a flex parent squeezed the button below its
          // label. nowrap converts a silent, ugly wrap into a visible overflow,
          // which is far easier to catch. If one overflows, the container is
          // too narrow: shorten the label or give it more room.
          whiteSpace: "nowrap",
          // Per variant, correcting an optical difference rather than setting a
          // style — see BUTTON_FRAME.weight for the measurements.
          fontWeight: f.weight[variant],
          fontSize: px(f.fontSize),
          lineHeight: 1,
          color: danger ? BUTTON.dangerText : f.label[variant],
          textShadow: f.textShadow,

          "& .GameButton-art": {
            position: "absolute",
            inset: 0,
            zIndex: -1,
            pointerEvents: "none",
            transition: "filter 0.15s ease",
            ...slices(size, variant, "default"),
            // Caps first so they paint ON TOP of the stretched filler; the
            // filler is sized to the span so it never reaches them anyway.
            background:
              `var(--gb-l) left center / ${cap} 100% no-repeat,` +
              `var(--gb-r) right center / ${cap} 100% no-repeat,` +
              `var(--gb-ml) calc(${cap} - 1px) center /` +
              ` calc(100% - 2 * ${cap} + 2px) 100% no-repeat`,
          },
          // Inset to the span, overlapping each cap by 1px: at some widths the
          // layers round apart and show the page through the join as a hairline.
          "& .GameButton-art::before, & .GameButton-art::after": {
            content: '""',
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `calc(${cap} - 1px)`,
            right: `calc(${cap} - 1px)`,
            backgroundRepeat: "no-repeat",
            backgroundSize: `${nat} 100%`,
          },
          // Fades out at its own right edge, or the span's, whichever comes
          // first — so a narrow button fades at the edge rather than off the
          // end of the box.
          "& .GameButton-art::before": {
            "--gb-y": `min(100%, ${nat})`,
            backgroundImage: "var(--gb-ml)",
            backgroundPosition: "left center",
            maskImage: `linear-gradient(to right, #000 calc(var(--gb-y) - ${fade}), transparent var(--gb-y))`,
          },
          // Fades in at its own left edge — but never left of the midpoint, or
          // on a narrow button it reaches across and takes over the LEFT cap's
          // join, which is the one thing this must not do.
          "& .GameButton-art::after": {
            "--gb-x": `max(50%, calc(100% - ${nat}))`,
            backgroundImage: "var(--gb-mr)",
            backgroundPosition: "right center",
            maskImage: `linear-gradient(to right, transparent var(--gb-x), #000 calc(var(--gb-x) + ${fade}))`,
          },

          "&:hover": { background: "none" },
          "&:hover:not(.Mui-disabled) .GameButton-art": { filter: f.hover },
          // After :hover so a press while hovering wins.
          "&:active:not(.Mui-disabled) .GameButton-art": {
            filter: "none",
            ...slices(size, variant, "pressed"),
          },
          "&.Mui-disabled": {
            color: f.disabledText,
            textShadow: f.disabledShadow,
          },
          "&.Mui-disabled .GameButton-art": slices(size, variant, "disabled"),
          // Mute the icon with the label. The plaque and the text both go dead in
          // the disabled state, and raster art left at full strength then reads as
          // the one live thing on a dead button — very obvious with the saturated
          // blue of the gem cost. Saturation comes down further than opacity
          // because the crests are gold: dimming alone leaves them looking merely
          // darker rather than inactive.
          "&.Mui-disabled img": { opacity: 0.5, filter: "saturate(0.45)" },

          // Height only, both for raster crests and for SVG icons — `width:
          // auto` resolves off the intrinsic ratio in both cases, and pinning
          // width would distort any glyph whose viewBox is not square.
          //
          // Note this sizes the BOX, not the ink. A SmallIcon crest fills its
          // box; the glyphs in src/icons occupy 40-90% of theirs, so the same
          // box reads smaller for them. That is what ICON_SCALE compensates,
          // and it is an SVG transform inside the viewBox, so it survives this.
          "& img, & svg": { height: px(f.icon), width: "auto", display: "block" },
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
      {...rest}
    >
      <i className="GameButton-art" aria-hidden="true" />
      {Children.map(children, (c) => raiseInitials(c, f.capsRatio))}
    </MuiButton>
  );
}

export default GameButton;
