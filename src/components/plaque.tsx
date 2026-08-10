import { Fragment, type ReactNode } from "react";
import { BUTTON_FRAME } from "../theme/tokens";

/**
 * What GameButton and GameToggle genuinely share.
 *
 * NOT the background layering. That was the tempting thing to extract and it
 * would have been wrong: a button carries caps at BOTH ends and needs the
 * two-natural-halves-plus-filler machinery that keeps grain continuous across a
 * wide span, while a toggle segment carries a cap on at most one end and is
 * narrow enough that a single fill covers it. Sharing that would mean either
 * forcing the segment to haul machinery it never uses, or a helper with a
 * parameter for every difference. Each owns its own composition; what lives
 * here is the geometry and the lettering, which really are identical.
 */

/** Every derived dimension for one size tier, in whole pixels. */
export function plaqueMetrics(size: "small" | "medium" | "large") {
  const f = BUTTON_FRAME;
  const height = f.height[size];
  const scale = height / f.source;
  // Whole pixels, so the caps and the fill resample onto one grid. At a
  // fractional cap the two images land on different subpixel phases and the
  // join shows as a visible edge.
  const px = (n: number) => Math.round(n * scale);
  return {
    height,
    px,
    cap: px(f.cap),
    nat: px(f.mid),
    fade: px(f.fade),
    padX: px(f.padX),
    icon: px(f.icon),
    fontSize: px(f.fontSize),
  };
}

/**
 * Split a text label so the initial of each word outranks the rest.
 *
 * Done in JS rather than with `text-transform: capitalize` because the two do
 * not compose: once the tail of a word is wrapped in its own element, browsers
 * disagree about whether that element begins a new word, and `capitalize` can
 * raise a letter mid-word. Casing here is explicit, so the result is the same
 * everywhere.
 *
 * ACRONYMS ARE LEFT ALONE. A word that is already all-caps in source is an
 * abbreviation, not a title-cased word — the toggle in the move list offers UCI
 * and SAN, and lowercasing their tails rendered them "Uci" and "San". The test
 * is the source casing, so a caller who wants the small-cap treatment on an
 * abbreviation can simply write it as "Uci".
 *
 * Only string children are touched. An icon, or any element a caller passes,
 * goes through untouched.
 */
export function raiseInitials(node: ReactNode, ratio: number): ReactNode {
  if (typeof node === "number") node = String(node);
  if (typeof node !== "string") return node;
  // ONE wrapper, and it is load-bearing. These plaques are display:inline-flex
  // with a gap, so every bare text node and every span would otherwise become
  // its own flex item and the gap would open up mid-word — "P lay N ow".
  // Wrapping the whole label makes it a single flex item, and normal inline
  // layout applies inside it. The gap then does only its real job: icon to label.
  return (
    <span className="Plaque-label">
      {/* Split on whitespace but KEEP it, or the label loses its word spacing. */}
      {node.split(/(\s+)/).map((part, i) => {
        if (!part || /^\s+$/.test(part)) return part;
        const acronym = part.length > 1 && part === part.toUpperCase() && /[A-Z]/.test(part);
        if (acronym) return <Fragment key={i}>{part}</Fragment>;
        const rest = part.slice(1);
        return (
          <Fragment key={i}>
            {part[0].toUpperCase()}
            {rest && (
              <span
                className="Plaque-smalls"
                style={ratio === 1 ? undefined : { fontSize: `${ratio}em` }}
              >
                {rest.toLowerCase()}
              </span>
            )}
          </Fragment>
        );
      })}
    </span>
  );
}
