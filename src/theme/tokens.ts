// ============================================================================
// Design tokens — THE single source of truth for the app's visual language.
// ----------------------------------------------------------------------------
// This is the file you edit to re-theme the app. Everything downstream derives
// from here:
//
//   tokens.ts ──┬──> muiTheme.ts   (MUI component defaults, palette, type)
//               ├──> GlobalCss.tsx (--color-* custom properties for CSS files)
//               └──> constants.ts  (backward-compatible named re-exports)
//
// Nothing else should declare a raw hex, radius, or font stack. If you find
// yourself typing "#" outside this file, add a token instead.
//
// THEME: Medieval. Warm stone and aged bronze, gilt interactive elements,
// near-square corners carrying weight in their borders rather than their radii.
// Names here are ROLES, not colors — the previous palette called its interactive
// accent ACCENT_BLUE, which stopped being true the moment it turned gold.
// ============================================================================

// ============================================================================
// Color
// ============================================================================

// --- Surfaces (deep shadow → lit stone) -------------------------------------
/** Recessed wells: bar tracks, icon niches, inset panels. The darkest surface. */
export const SURFACE_BLACK = "#0e0c0a";
/** App background behind everything. */
export const SURFACE_900 = "#16130f";
/** Panels, cards, dialogs — the primary "carved stone" surface. */
export const SURFACE_800 = "#211c17";
/** Raised surfaces: the nav rail. */
export const SURFACE_700 = "#2c251e";
/** Hover and pressed states. */
export const SURFACE_600 = "#3a3128";
/**
 * A panel that wants noticing: SURFACE_800 carried 10% toward ACCENT_PRIMARY.
 *
 * For the surface, NOT another gilt border. Every GamePanel already has a gilt
 * frame, so adding a border to emphasise one just draws a second gold line
 * inside the first — it reads as a heavier frame rather than as a different
 * state. Warming the fill separates cleanly against neighbouring panels.
 *
 * Used where a panel is asking for action rather than reporting: an unfinished
 * game on the dashboard, a puzzle streak about to lapse.
 */
export const SURFACE_ATTENTION = "#322919";
/** Aged bronze edging. Borders are BORDER_WIDTH (2px) in this theme, not 1px. */
export const SURFACE_BORDER = "#4e4133";

// --- Text (parchment on stone) ----------------------------------------------
export const TEXT_PRIMARY = "#f2e9d8"; // 14.01:1 on SURFACE_800
export const TEXT_SECONDARY = "#c3b39a"; // 8.23:1
export const TEXT_MUTED = "#9a8b74"; // 5.08:1 — clears 4.5:1 for small text

export const MAIN_WHITE = "#FFFFFF";

// --- Interactive accents ----------------------------------------------------
/** Primary interactive. Gold is this theme's "you can click this". */
export const ACCENT_PRIMARY = "#c9a227"; // 6.98:1
/** Brighter gilt for hairlines, highlights and hover above ACCENT_PRIMARY. */
export const ACCENT_BRIGHT = "#e0bf6a"; // 9.52:1
/** Aged copper. The cool counterweight in decorative pairings. */
export const ACCENT_DECOR = "#4a9782"; // 4.86:1
/** Cold steel. Neutral accent for secondary and inactive states. */
export const ACCENT_COOL = "#7e93a8"; // 5.33:1
/** Amber, for value highlights (peak rating, caution). */
export const ACCENT_AMBER = "#d98e2b";
/** Moss, for advantage and positive values. */
export const ACCENT_GREEN = "#6f9e4c";
/**
 * Interactive gem-blue — the clickable affordance for the daily-puzzle history
 * calendar (hover, and the active/selected date). This is DELIBERATELY the
 * reserved gem/brand blue (same tone as PLAQUE.lift and the crest gem, which the
 * Gems currency also owns): chosen for this state rather than inventing a second
 * blue. `_SOFT` is the same hue as a translucent fill for the hover wash.
 */
export const ACCENT_INTERACTIVE = "#1d4a92";
export const ACCENT_INTERACTIVE_SOFT = "rgba(29, 74, 146, 0.22)";

// --- Filled call-to-action buttons ------------------------------------------
/** Primary filled button. Deeper than ACCENT_PRIMARY so light text is unnecessary. */
export const CTA_PRIMARY = "#8c6f18";
export const CTA_PRIMARY_DARK = "#5f4a10";
/**
 * Secondary filled button. Was MAIN_PURPLE (#6002c5) — a violet, which this
 * palette forbids outside elixir. Deep verdigris instead: distinct from gold,
 * from HP red, from elixir violet, and 71° off the moss used for success.
 */
export const CTA_SECONDARY = "#2d6b5a";

// --- Semantic ---------------------------------------------------------------
export const COLOR_SUCCESS = "#6f9e4c"; // moss
export const COLOR_WARNING = "#d98e2b"; // amber
// Warm orange-red, not pure red: hue 0 belongs to HP. 16° off HP, and warm
// enough to sit in this palette without retuning.
export const COLOR_ERROR = "#ff6b35";
export const COLOR_ERROR_TRANSPARENT = "#ff6b35d0";
export const COLOR_INFO = "#7e93a8"; // steel
/** Weathered neutral for drawn games. */
export const COLOR_DRAW = "#a1917a";

// --- Result accents (top→bottom gradients) ----------------------------------
// Win / loss / draw gradients, shared by the game-history rows and the
// finished-game board frame. Loss is warmed off pure red and draw is neutral so
// neither can be mistaken for an HP or elixir bar; COLOR_DRAW is the matching
// solid for text.
export const RESULT_ACCENT = {
  win: "linear-gradient(to bottom, #8fbf5c, #35662f)",
  loss: "linear-gradient(to bottom, #f4703f, #8f3a18)",
  draw: "linear-gradient(to bottom, #b3a58c, #4e4437)",
} as const;

// --- Palette groupings (handy for iteration) --------------------------------
export const ACCENTS = [ACCENT_PRIMARY, ACCENT_BRIGHT, ACCENT_DECOR, ACCENT_COOL, ACCENT_AMBER, ACCENT_GREEN] as const;

// ============================================================================
// Gameplay resources
// ----------------------------------------------------------------------------
// HP and elixir own their hues outright: nothing else in the palette may use
// pure red (hue 0) or violet (hue ~271). COLOR_ERROR was moved off red, the
// loss gradient warmed, the draw accent neutralised, and the secondary CTA
// moved off violet specifically to keep these two unambiguous.
// ============================================================================

/**
 * Hit points. Two values because the fill is too dark to double as text.
 *
 * On this palette `fill` is only 2.97:1 against SURFACE_800 — below the 3:1
 * graphical minimum — because warm stone is lighter than the old near-black.
 * It is legible because bars sit in a recessed SURFACE_BLACK track (3.43:1).
 * If you ever place HP.fill directly on a panel, outline it.
 */
export const HP = {
  fill: "#d00100",
  text: "#f4433c", // 4.60:1 on SURFACE_800
} as const;

/**
 * Elixir. `fill` is 4.27:1 on SURFACE_800 — fine for a bar in a track, just
 * under the 4.5:1 text threshold, hence the lighter `text`.
 */
export const ELIXIR = {
  fill: "#a855f7", // 4.93:1 in a SURFACE_BLACK track
  text: "#bf7bff", // 6.03:1 on SURFACE_800
} as const;

// ============================================================================
// Icons
// ----------------------------------------------------------------------------
// How far the metallic gradient on an icon pushes past its own color, toward
// white at the top and black at the bottom. Published as --g-light / --g-dark
// (see GlobalCss) because the gradient stops are declared in SVG markup, which
// can't read TS. One knob for how metallic the whole app reads; 0% on both
// gives flat icons back.
// ============================================================================
export const ICON_GRADIENT = { light: "38%", dark: "34%" } as const;

// ============================================================================
// Data visualization
// ----------------------------------------------------------------------------
// Diverging ramp for a move's net edge (win% − loss%), used by both the
// Suggested Moves bars and the on-board arrows so they stay in sync.
//
// Two hues plus a NEUTRAL midpoint — not the red→yellow→green rainbow this
// replaced. A hue at the midpoint of a diverging scale reads as a third
// category rather than "even", and yellow's high lightness (OKLCH L 0.86 vs
// 0.64/0.72 at the poles) made the *middle* the loudest part of the scale.
//
// The poles are derived from COLOR_ERROR / COLOR_SUCCESS but snapped to equal
// lightness (L≈0.68) and chroma (C≈0.165). The raw semantic tokens differ too
// much in both (L 0.705/0.646, C 0.193/0.123) — used directly, "worst move"
// would read louder than "best move". `bad` stays at hue 16 like COLOR_ERROR,
// clear of HP's reserved hue 0; the old anchor was #ef4444, sitting on it.
// ============================================================================
export const EDGE_SCALE = {
  bad: "#ea6e42", // 5.48:1 on SURFACE_800
  mid: COLOR_DRAW, // near-neutral, C=0.038
  good: "#6ead33", // 6.18:1 on SURFACE_800
} as const;

// ============================================================================
// Chess sides
// ----------------------------------------------------------------------------
// The two playing colors, for UI that represents a *side* rather than a
// surface — the "play as white/black" picker, color legends, side badges.
//
// Semantically these are "light piece" and "dark piece", so they must always
// read as light and dark. They are warmed to ivory and ebony rather than pure
// #fff / #000, which look clinical against stone, but they are NOT palette
// colors and must not be retuned toward gold.
//
// Note EBONY is *darker* than SURFACE_800 (1.10:1 against it), so a dark-side
// swatch needs a border to stay visible on a panel — it cannot rely on its
// own fill for an edge.
// ============================================================================
export const PIECE_IVORY = "#ece2cd"; // 13.13:1 on SURFACE_800
export const PIECE_EBONY = "#17120e"; // 14.46:1 against PIECE_IVORY

// ============================================================================
// Navigation chrome
// ============================================================================
export const NAV = {
  background: SURFACE_700,
  text: TEXT_SECONDARY,
  textActive: TEXT_PRIMARY,
  hover: SURFACE_600,
  active: SURFACE_BORDER,
} as const;

// ============================================================================
// Shape
// ----------------------------------------------------------------------------
// The single biggest lever in this theme. Medieval reads as cut and joined, not
// moulded, so the radius scale is near-square and borders carry the weight that
// rounding used to. The previous scale was 4 / 10 / 16.
// ============================================================================
export const RADIUS = {
  /** Chips, swatches, bar tracks, icon niches. */
  sm: 1,
  /** Default: buttons, inputs, nav rows, list items. */
  md: 3,
  /** Cards, panels, dialogs. */
  lg: 5,
  /** Fully round — avatars, dots. */
  pill: 9999,
} as const;

/** Borders carry the weight that rounding used to. */
export const BORDER_WIDTH = 2;

// ============================================================================
// Typography
// ----------------------------------------------------------------------------
// Cinzel (engraved Roman capitals) for display, EB Garamond (genuine 16th-c.
// lineage, readable at small sizes) for body. Roboto is retained as the numeric
// face so ratings, clocks and HP values stay tabular and don't jitter.
// ============================================================================
const FALLBACK = "Georgia, 'Times New Roman', serif";

export const FONT = {
  body: `'EB Garamond', ${FALLBACK}`,
  display: `'Cinzel', ${FALLBACK}`,
  numeric: "'Roboto', system-ui, sans-serif",
} as const;

export const FONT_WEIGHT = {
  light: 300,
  regular: 400,
  medium: 500,
  bold: 700,
} as const;

// ============================================================================
// Elevation
// ============================================================================
export const SHADOW = {
  sm: "0 1px 3px rgba(0, 0, 0, 0.4)",
  md: "0 4px 12px rgba(0, 0, 0, 0.45)",
  lg: "0 40px 90px rgba(0, 0, 0, 0.85)",
} as const;

/** Inset shadow that makes a panel look carved rather than floating. */
export const CARVED = "inset 0 1px 0 rgba(255, 235, 190, 0.07), inset 0 -2px 4px rgba(0, 0, 0, 0.55)";

/**
 * The gilt hairline rule: brightest at the centre, transparent at both ends.
 *
 * Use as a `background` on a 1px-tall element or `::before`. The fade is what
 * makes it work in narrow places — a flat rule ends in a visible stub, this one
 * simply stops existing. Already the Rankings tab indicator and the rule above
 * the gem balance; extracted here on its third use.
 */
export const GILT_RULE =
  `linear-gradient(90deg, transparent 0%, ${ACCENT_PRIMARY} 28%,`
  + ` ${ACCENT_BRIGHT} 50%, ${ACCENT_PRIMARY} 72%, transparent 100%)`;

// ============================================================================
// Texture
// ----------------------------------------------------------------------------
// Reuses the pebble-stone board tile already in the repo rather than adding an
// asset. Tiled small under a heavy darkening gradient it reads as a stone wall
// while leaving text contrast intact.
// ============================================================================
// NOTE: this path is duplicated in Layout.module.css, which paints the page
// background — plain CSS can't import from TypeScript. Change both together.
//
// It must be the *light* tile. `black1.png` is the dark square: already dark
// AND cool blue-grey, so darkening it further composites to a neutral near
// black and loses the warmth entirely.
export const STONE_TEXTURE = new URL("../assets/images/boards/pebblestone/white1.png", import.meta.url).href;

// ============================================================================
// Panel frame — the GamePanel border
// ----------------------------------------------------------------------------
// A dark navy band with a gilt rim and scrolled corners. Finer than the dialog's
// stone frame and meant for content inside a page: feature cards first.
//
// Unlike the dialog slices these need NO cutting. They are a solid opaque band
// — the dark is the frame's own fill, not a backing to remove — so they are a
// straight PNG -> WebP conversion (254 KB -> 22 KB). Running them through
// `cutout-emblem.py` would eat the fill and leave only the gold rim.
//
// This set is also far more regular than the dialog's: all four corners are
// 17x19, matching the 17px side thickness and the 19px top/bottom thickness. It
// could in principle be a `border-image`; it uses the same eight-piece path only
// so GamePanel and GameDialog share one implementation.
// ============================================================================
const PANEL_ART = (n: string) => new URL(`../assets/images/panel-${n}.webp`, import.meta.url).href;

export const PANEL_FRAME = {
  scale: 1,
  /**
   * Small: the corners are exactly the band thickness, so there is no elbow for
   * an edge to lap over — this only smooths a pixel of mismatch at the butt.
   */
  overlap: 2,
  nudge: { top: 0, right: 0, bottom: 0, left: 0 },
  /** Two corners sit a pixel shy of true; the other two are correct. */
  // br is handled in the art now — the cutter seats that tile against its own
  // bottom edge. A nudge there put the tile 1px OUTSIDE the panel box, and with
  // overflow:visible that propagated a permanent scrollbar to any scrolling
  // ancestor (the board explorer column).
  cornerNudge: { tr: { x: 1 } },
  /**
   * The gilt turns diagonally ~7-8px in at every corner, so the surface has to
   * be chamfered to match or it shows as a filled triangle outside the rule.
   */
  cornerCut: 8,
  corner: {
    tl: { w: 17, h: 19 },
    tr: { w: 17, h: 19 },
    bl: { w: 17, h: 19 },
    br: { w: 17, h: 19 },
  },
  edge: {
    top: { thickness: 19, tile: 202 },
    bottom: { thickness: 19, tile: 204 },
    left: { thickness: 17, tile: 216 },
    right: { thickness: 17, tile: 235 },
  },
  art: {
    tl: PANEL_ART("top-left"),
    tr: PANEL_ART("top-right"),
    bl: PANEL_ART("bottom-left"),
    br: PANEL_ART("bottom-right"),
    top: PANEL_ART("top"),
    bottom: PANEL_ART("bottom"),
    left: PANEL_ART("left"),
    right: PANEL_ART("right"),
  },
} as const;

// ============================================================================
// Buttons
// ----------------------------------------------------------------------------
// Cast metal: a sheen over a base colour, a lit top edge, and a press that
// inverts the bevel rather than just darkening.
//
// `variant` is the ONLY colour input. The Button this replaces declared a
// `type` prop that never reached its styling — the colour came from
// `style.backgroundColor` — so every caller passed a raw hex and no two agreed.
// Nothing here takes a colour.
//
// Text on `primary` is white at 4.77:1. TEXT_PRIMARY would be 3.96:1 and fail
// AA at the 13px the theme sets, so do not "tidy" it to the parchment tone.
// ============================================================================
export const BUTTON = {
  primary: {
    bg: CTA_PRIMARY,
    bgHover: "#a3821d",
    bgActive: CTA_PRIMARY_DARK,
    border: ACCENT_PRIMARY,
    borderHover: ACCENT_BRIGHT,
    text: MAIN_WHITE,
  },
  secondary: {
    bg: SURFACE_600,
    bgHover: "#463c30",
    bgActive: "#2b241d",
    border: SURFACE_BORDER,
    borderHover: ACCENT_PRIMARY,
    text: TEXT_PRIMARY, // 10.56:1
  },
  disabled: {
    bg: SURFACE_800,
    border: SURFACE_BORDER,
    text: TEXT_MUTED, // 5.08:1
  },
  /**
   * Destructive label colour. Tints the TEXT only — the fill stays the
   * variant's, so a destructive action is marked rather than shouted.
   *
   * SECONDARY ONLY, and this is a hard constraint rather than a preference.
   * Measured against every state:
   *
   *              secondary  hover  pressed | primary  hover
   *   COLOR_ERROR     4.49   3.80     5.40 |    1.68   1.28
   *   this            5.48   4.64     6.59 |    2.05   1.57
   *
   * No red is legible on the gilt fill — it is far too light. And COLOR_ERROR
   * itself fails AA on secondary hover, hence this lightened tint of it rather
   * than the semantic token.
   */
  dangerText: "#ff8a5c",
  /** Translucent, so one overlay tints whatever base sits under it. */
  sheen: "linear-gradient(180deg, rgba(255, 255, 255, 0.15) 0%, rgba(0, 0, 0, 0.18) 100%)",
  sheenHover: "linear-gradient(180deg, rgba(255, 255, 255, 0.26) 0%, rgba(0, 0, 0, 0.10) 100%)",
  /** Pressed drops the sheen and inverts the bevel — lit edge moves to the top inside. */
  sheenActive: "linear-gradient(180deg, rgba(0, 0, 0, 0.22) 0%, rgba(255, 255, 255, 0.06) 100%)",
  shadowRest: "inset 0 1px 0 rgba(255, 235, 190, 0.16), 0 2px 6px rgba(0, 0, 0, 0.40)",
  shadowHover: "inset 0 1px 0 rgba(255, 235, 190, 0.24), 0 4px 12px rgba(0, 0, 0, 0.45)",
  shadowActive: "inset 0 2px 5px rgba(0, 0, 0, 0.55)",
} as const;

// ============================================================================
// Button art
// ----------------------------------------------------------------------------
// Cast gilt and slate plaques, sliced from one source sheet. Four pieces per
// state: two 31px ornamental caps and two 248px halves of the field.
//
// WHY TWO HALVES AND NOT ONE STRETCHED CENTRE. A single centre slice has to
// stretch to fill, and on a typical button that is about 2.4x. Stretching
// spreads the grain to roughly half its per-column variation; the caps never
// stretch. A full-texture cap met a smoothed centre and the eye read the point
// where the grain stopped as a seam — while the LEVELS matched to within a
// level of 255, which is why several passes of matching them changed nothing.
//
// So each cap gets its own half laid down at 1:1 and they crossfade where they
// meet. Nothing that touches a cap is ever stretched. Measured, both joins sit
// at the same magnitude as the field's own strongest texture features, against
// 3.9x the field for the stretched centre.
//
// 248px is the largest either half can be: the source tile carries an ornament
// at its midpoint and both halves have to clear it. scripts/slice-button-sheet.py
// measures that and fails the build if this grows past it.
//
// HOVER IS NOT PAINTED. Hover brightens the default art with a filter. The
// sheet's hover row reads as a different button rather than this one lit, so it
// is detected for row alignment and then discarded.
// ============================================================================
/**
 * `tier` picks one of the pre-scaled variants `scripts/downscale-button-tiers.py`
 * derives from the 79px source slices — one per GameButton size, already close
 * to its rendered pixel size rather than one asset scaled at runtime by
 * whichever browser's (Safari's, notably worse) CSS background-size resampler.
 */
const BUTTON_SLICE = (variant: string, state: string, part: string, tier: ButtonSizeTier) =>
  new URL(`../assets/images/buttons/button-${variant}-${state}-${part}-${tier}.webp`, import.meta.url).href;

export type ButtonArtState = "default" | "pressed" | "disabled";
export type ButtonSizeTier = "small" | "medium" | "large";

const buttonArt = (variant: string, state: ButtonArtState, tier: ButtonSizeTier) => ({
  left: BUTTON_SLICE(variant, state, "left", tier),
  right: BUTTON_SLICE(variant, state, "right", tier),
  midLeft: BUTTON_SLICE(variant, state, "mid-left", tier),
  midRight: BUTTON_SLICE(variant, state, "mid-right", tier),
});

const BUTTON_SIZE_TIERS: ButtonSizeTier[] = ["small", "medium", "large"];
const BUTTON_STATES: ButtonArtState[] = ["default", "pressed", "disabled"];
const BUTTON_VARIANTS = ["primary", "secondary"] as const;

/** `art[tier][variant][state]` — one pre-scaled slice set per size tier. */
const buttonArtByTier = Object.fromEntries(
  BUTTON_SIZE_TIERS.map((tier) => [
    tier,
    Object.fromEntries(
      BUTTON_VARIANTS.map((variant) => [
        variant,
        Object.fromEntries(BUTTON_STATES.map((state) => [state, buttonArt(variant, state, tier)])),
      ]),
    ),
  ]),
) as Record<ButtonSizeTier, Record<(typeof BUTTON_VARIANTS)[number], Record<ButtonArtState, ReturnType<typeof buttonArt>>>>;

export const BUTTON_FRAME = {
  /** Source height of every slice. The rendered scale is height / this. */
  source: 79,
  /** Ornamental cap width, source px. */
  cap: 31,
  /** Each long half, source px. */
  mid: 248,
  /** Crossfade width where the halves meet, source px. */
  fade: 48,
  /** Label clearance from each end, source px. Just inside the cap. */
  padX: 30,
  /** Icon height, source px. */
  icon: 30,
  /**
   * Label size, source px, so type and plaque scale together. Renders 13 / 16 /
   * 20px at small / medium / large.
   *
   * Raised from 26 when capsRatio went to 0.8: shrinking the small capitals by
   * a fifth takes size out of most of the word, and the label read smaller
   * overall even though the initials had not moved. The two knobs pull against
   * each other, so they want setting together.
   */
  fontSize: 30,
  /** Narrowest the art reads at, source px — below this the caps crowd out. */
  minWidth: 120,
  /**
   * Button height per MUI size. `medium` is 42px, matching what the theme's
   * MuiButton already produced (20px line + 9px padding + 2px border, doubled),
   * so swapping a call site to GameButton does not move the layout.
   */
  height: { small: 34, medium: 42, large: 52 },
  /** Hover is the default art, lit. */
  hover: "brightness(1.14) saturate(1.06)",
  /**
   * Disabled label. One colour for both variants, with a dark-only shadow — the
   * light top edge of the normal text shadow reads as "raised" and fights the
   * dead state. Measured, 2.88:1 on the gilt field and 4.41:1 on the slate:
   * under AA, which WCAG exempts for inactive controls, and the shadow is doing
   * real legibility work here rather than decoration.
   */
  disabledText: "#b18943",
  disabledShadow: "0 1px 2px rgba(0, 0, 0, 0.7), 0 0 3px rgba(0, 0, 0, 0.5)",
  /** Engraved, not embossed — a hairline of light above, dark below. */
  textShadow: "0 1px rgba(255, 255, 255, 0.25), 0 -1px rgba(0, 0, 0, 0.35)",
  /** Black on the gilt, parchment on the slate. */
  label: { primary: "#000000", secondary: TEXT_PRIMARY },
  /**
   * PER-VARIANT, and not a style choice — it corrects an optical one.
   *
   * Light strokes on a dark field bloom outward; dark strokes on a bright field
   * get eaten into by the surround. So the same nominal weight does not read as
   * the same weight on the two plaques. Measured as glyph ink coverage of the
   * label box, same string, same size:
   *
   *     primary 400   10.71%   0.79x the slate
   *     primary 500   13.67%   1.01x
   *     primary 600   15.06%   1.11x
   *     primary 700   17.20%   1.27x
   *     secondary 400 13.59%   reference
   *
   * At 400 the gilt carries 21% LESS ink than the slate beside it. 500 would be
   * exact parity; 600 is deliberately a little over, because a primary should
   * assert slightly more than its secondary rather than merely match it. 700
   * closes up Cinzel's counters at this size.
   *
   * Both weights are already self-hosted in main.tsx. Changing these values to
   * anything else means adding the matching @fontsource import.
   */
  weight: { primary: 600, secondary: 400 },
  /**
   * `capitalize`, not `uppercase` — this is what raises the first letter of
   * each word above the rest.
   *
   * Cinzel is an inscriptional face and its LOWERCASE SLOTS HOLD SMALL
   * CAPITALS, so once a label is title-cased the shape falls out of the font
   * with no other property. Measured on "Play Now": the initial is 10px and
   * the following letters 8.2px, a ratio of 1.21.
   *
   * Three alternatives were measured and rejected:
   *
   *   font-variant-caps: small-caps   1.43x — the browser synthesises rather
   *                                   than using Cinzel's designed smalls, and
   *                                   the contrast is too strong to read as
   *                                   "slightly" raised
   *   font-feature-settings "smcp"    1.21x — identical output, so it is a
   *                                   no-op here and only adds noise
   *   no transform at all             1.21x, but depends on how each call site
   *                                   happens to case its label. "Flip board"
   *                                   would raise only the F.
   *
   * `capitalize` normalises the casing first, so every word gets its initial
   * regardless of what the caller wrote.
   */
  caps: "capitalize",
  /**
   * THE KNOB for how far the initial rises above the rest of its word.
   *
   * Nothing in CSS sizes only the small capitals, because their height is not a
   * CSS property — it is drawn into Cinzel's lowercase glyphs, measured at 0.82
   * of the cap height. So GameButton splits each word and sets this as a
   * font-size multiplier on everything after the initial.
   *
   * The rendered ratio is 1 / (0.82 * capsRatio):
   *
   *     1.20   1.02x   almost flat
   *     1.10   1.11x   subtle
   *     1.00   1.22x   the font's own proportion  <- current
   *     0.90   1.35x   pronounced
   *     0.85   1.43x   matches synthesised small-caps
   *
   * Scaling REAL small capitals rather than shrinking full caps is what keeps
   * the stroke weight right. Faux small caps — uppercase text scaled down —
   * thin out against the initial, which is the usual reason they look cheap.
   *
   * Changing this changes label widths, and so does fontSize — the two pull
   * against each other, and going 1.0 -> 0.8 while raising fontSize 26 -> 30
   * moved every label by under 3px. The minWidth pins in the dialogs and on
   * ProfilePage were measured at capsRatio 0.8 / fontSize 30. Re-measure if
   * you move either one far.
   */
  capsRatio: 0.8,
  art: buttonArtByTier,
} as const;

// ============================================================================
// Segmented toggle
// ----------------------------------------------------------------------------
// GameToggle reuses the button plaques wholesale, so the only thing it needs of
// its own is the join between segments.
//
// A SEAM, not a divider. Four treatments were rendered side by side: a gilt
// rule competed with the selected fill and read as a line drawn on top; a bare
// inset shadow was so faint that two unselected segments merged; a flat dark
// groove worked but sat flat. This is the groove plus a lit edge on its near
// side, which is how two cast pieces actually meet.
// ============================================================================
export const TOGGLE = {
  /**
   * A BACKGROUND LAYER, not a border — and that is the whole point.
   *
   * It was a `border-left` plus an inset box-shadow, and hover exposed the
   * problem: the segment art lives on a ::before at `inset: 0`, which resolves
   * against the PADDING box and therefore excludes the border. The hover filter
   * brightened everything inside the segment and could not touch that 1px
   * strip, so the seam stayed exactly as dark as before and read as a line
   * appearing out of nowhere. Measured, the step across it grew from 31 to 35
   * while its neighbour lifted.
   *
   * Painting it into the same layer as the art means the filter lifts it too,
   * so the seam keeps its relationship to the field at rest and on hover. It
   * also makes the lit edge visible at last: as an inset shadow it was painted
   * with the element background and then covered by ::before.
   *
   * Groove then highlight, 1px each, in the first two pixels of the segment.
   */
  seam:
    "linear-gradient(to right," +
    " rgba(0, 0, 0, 0.6) 0 1px," +
    " rgba(255, 235, 190, 0.16) 1px 2px," +
    " transparent 2px)",
  /**
   * Icon size for a toggle whose segments carry only a glyph, in source px on
   * the same 79px scale as BUTTON_FRAME.
   *
   * It nearly doubles the labelled 30 — with no words beside it the glyph IS
   * the content, and at label size it read as a stray mark in a wide plaque.
   *
   * There is deliberately no padding here: BUTTON_FRAME.padX suits both modes.
   * A tighter 14 was tried first, to make each segment about as wide as it is
   * tall, and it crowded the glyphs against the seams. At the shared 30 they
   * have room and the whole control keeps one padding value.
   */
  iconOnly: { icon: 52 },
} as const;

// ============================================================================
// Shield checkbox
// ----------------------------------------------------------------------------
// A boolean drawn as a shield: gold rim and tick when set, bare slate when not.
// Raster, cut from the mockup by scripts/cutout-shield.py.
//
// Sized by HEIGHT. The two states share one 52x62 canvas and are aligned on the
// shield body inside it, because the set state carries a glow the unset one
// does not — cut to their own bounds the shield would shift a few pixels every
// time it was toggled. Sizing on width would undo that alignment.
//
// The source art is about 47x57. That covers these sizes at 2x and nothing
// beyond; anything larger needs new art rather than upscaling.
// ============================================================================
const SHIELD_ART = (state: string) => new URL(`../assets/images/shield-${state}.webp`, import.meta.url).href;

export const CHECK = {
  art: { on: SHIELD_ART("on"), off: SHIELD_ART("off") },
  /** Rendered shield height per tier. */
  height: { small: 20, medium: 26 },
  /** Label size per tier, to sit with the shield. */
  fontSize: { small: 13, medium: 15 },
  /** Gap between shield and label. */
  gap: 10,
  /**
   * Set reads gilt, unset reads a step quieter.
   *
   * The mockup paired gold with PARCHMENT, which put the brighter label on the
   * UNSET row — rendered side by side in the board panel, a switched-off
   * setting shouted louder than a switched-on one. Fine for a two-named value
   * like Rated/Casual, where neither state is an absence; wrong for a plain
   * setting, and the settings are the majority.
   *
   * TEXT_SECONDARY rather than TEXT_MUTED for the off state: it is 8.23:1, so
   * it stays comfortably legible, and the gold does the "active" signalling by
   * hue rather than by leaving the other one hard to read.
   */
  label: { on: ACCENT_BRIGHT, off: TEXT_SECONDARY },
} as const;

// ============================================================================
// Dialog close button
// ----------------------------------------------------------------------------
// A red shield with a gold cross, replacing the Material glyph so every dialog
// dismisses the same way. Raster art, so it takes no colour — hover is carried
// by opacity and a slight lift instead of a tint.
//
// Sized by HEIGHT: the shield is portrait (69x89), so a square box would leave
// it floating in dead space on either side.
// ============================================================================
export const DIALOG_CLOSE = {
  art: new URL("../assets/images/close.webp", import.meta.url).href,
  size: 36,
} as const;

// ============================================================================
// Dialog stone frame
// ----------------------------------------------------------------------------
// A carved stone border around every dialog, composed from eight raster slices.
//
// NOT `border-image`. That needs one image with a consistent set of insets, and
// this art has none: the four corners are four different sizes (53x63, 49x68,
// 52x56, 50x53) and not one of them matches the ~28px edge thickness. So the
// frame is eight absolutely-positioned pieces instead.
//
// The corner/edge junctions are crossfaded. Butted together they show a step
// where a corner's bright capstone meets an edge's first block — the mismatch
// is small on three corners (0.5-5.7 of 255 in mean luminance) but 17 on the
// bottom-right. So the edges are drawn OVER the corners with `overlap` px of
// lap and their ends masked to transparent, which dissolves one into the other.
//
// Regenerate the art with `scripts/cutout-dialog-frame.py`, never by hand.
// ============================================================================
const FRAME_ART = (n: string) => new URL(`../assets/images/dialog-${n}.webp`, import.meta.url).href;

export const DIALOG_FRAME = {
  /** Rendered size as a fraction of the source art. */
  scale: 0.5,
  /** Source px of edge lapped over each corner, and faded across. */
  overlap: 14,
  /**
   * Final seating nudges, in RENDERED px — deliberately not scaled, because
   * they correct the output pixel grid rather than the art.
   *
   * All zero now. The gaps that needed a nudge on the right and bottom were
   * caused by the cutter trimming those slices across their band (29->28 and
   * 29->27); it now leaves the edges whole, so there is nothing to compensate
   * for. If a hairline gap reappears at some scale, this is the knob.
   */
  nudge: { top: 0, right: 0, bottom: 0, left: 0 },
  /** Natural slice sizes, straight off the trimmed art. */
  corner: {
    tl: { w: 53, h: 63 },
    tr: { w: 49, h: 68 },
    bl: { w: 52, h: 56 },
    br: { w: 50, h: 53 },
  },
  edge: {
    top: { thickness: 29, tile: 297 },
    bottom: { thickness: 29, tile: 149 },
    left: { thickness: 29, tile: 348 },
    right: { thickness: 29, tile: 313 },
  },
  art: {
    tl: FRAME_ART("top-left"),
    tr: FRAME_ART("top-right"),
    bl: FRAME_ART("bottom-left"),
    br: FRAME_ART("bottom-right"),
    top: FRAME_ART("top"),
    bottom: FRAME_ART("bottom"),
    left: FRAME_ART("left"),
    right: FRAME_ART("right"),
  },
} as const;

// ============================================================================
// Nav plaque — the "you are here" row in the sidebar
// ----------------------------------------------------------------------------
// A dark gem-blue plate with a gilt end cap. Hybrid by design: the plate is CSS
// so it follows the palette, and only the cap is art.
//
// The blue is measured, not chosen. Sampling every blue-dominant pixel across
// the logo and the eight large emblems — 22,022 of them — gives a median hue of
// 259.5°, and the most common gem tones are ALREADY dark navies around #0d295b
// at L≈0.29. So `fill` is that colour, nudged lighter. This is the same blue as
// the crown gem in the nav crest, which is the point: the active row is keyed to
// the brand mark rather than to an invented accent.
//
// Two things this buys over the moss it replaces:
//   - it separates from the rail better, 1.24:1 against moss's 1.14:1 — still
//     small, but the only candidate measured that beat moss on that axis;
//   - green is COLOR_SUCCESS in this palette, so a moss plate could be read as
//     a status. Blue carries no semantic load here.
//
// The cost, stated plainly: 42° from elixir violet, the closest any UI surface
// comes to a reserved hue. Tolerable because the two never resemble each other
// in practice — elixir is a bright violet bar (L 0.63) inside a recessed track,
// this is a dark plate (L 0.34) behind text — and because the blue is anchored
// in shipped brand art rather than picked off a wheel. If elixir ever moves
// toward blue, this is the token that has to give way, not that one.
//
// Even so, the plate does not separate from the rail by lightness alone. It
// separates by hue and by `rim`, which makes the rim structural: take it to zero
// and the active state disappears. Dark oak was tried and rejected for exactly
// that reason — 3° from the rail's own hue, it had neither axis and vanished on
// the collapsed rail, where there is no cap and no label to carry it.
// ============================================================================
const PLAQUE_SRC_H = 62; // the source artwork's height
const PLAQUE_SRC_CAP_W = 27; // ...and the width of its gold end cap
const PLAQUE_SRC_RIM = 6; // ...and its rim, top and bottom
const PLAQUE_ROW_H = 44; // the rendered nav row: 10px padding + 24px icon
const PLAQUE_SCALE = PLAQUE_ROW_H / PLAQUE_SRC_H;

export const PLAQUE = {
  /** Plate fill, and the lighter shoulder the gradient runs to at top/bottom. */
  fill: "#12336e",
  lift: "#1d4a92",
  /**
   * Rim colour as bare channels, so the alpha can be composed in CSS. Taken
   * from the bright face of the crest's crown gem (#8dcef0), so the highlight
   * reads as light catching the same stone.
   */
  rim: "141 206 240",
  rimAlpha: 0.2,
  cap: {
    art: new URL("../assets/images/menu-plaque-cap.webp", import.meta.url).href,
    width: Math.round(PLAQUE_SRC_CAP_W * PLAQUE_SCALE),
    /**
     * A vertical three-slice, not a stretched background. The cap's rim stays
     * this many px top and bottom at any row height while only its middle
     * stretches; `background-size: 100% 100%` would thicken the rim and pull
     * the gem into an oval as the row grew. Left/right slices are 0 because
     * nothing about the cap stretches horizontally.
     */
    rimWidth: Math.round(PLAQUE_SRC_RIM * PLAQUE_SCALE),
    slice: `${PLAQUE_SRC_RIM} 0 ${PLAQUE_SRC_RIM} 0`,
  },
} as const;

// ============================================================================
// Nav divider
// ----------------------------------------------------------------------------
// A carved stone pillar standing between the nav rail and the page. Three
// slices: two fixed capitals and a shaft that tiles to whatever height is left.
//
// Sizing. The .webp slices are 56px wide — the .png originals are 66px, but the
// outer ~10px were fragments of neighbouring columns and have been cut away and
// made transparent by `scripts/cutout-divider.py`. Regenerate the .webp with
// that script, never by hand, and re-read the width it prints.
//
// 56px is close to a ceiling: at the current 30px this renders at 1.9x, just
// under the 2x a HiDPI screen wants. It is fine here because the art is rough
// stone with no fine detail to lose, but going wider means regenerating the
// source larger — not raising this number.
//
// The shaft is deliberately the full 579px strip rather than a single extracted
// course, so the block heights stay irregular (109 / 135 / ~108px) and the
// masonry doesn't read as a repeating stamp. The price is a visible splice
// every 263px where the strip wraps; its rows differ by ~12/255, which is under
// the mortar contrast and reads as another joint.
// ============================================================================
const DIVIDER_SOURCE_WIDTH = 56;

export const DIVIDER = {
  width: 30,
  /** Slice heights at source, used to hold each piece's aspect ratio. */
  capTop: (102 / DIVIDER_SOURCE_WIDTH) * 30,
  capBottom: (119 / DIVIDER_SOURCE_WIDTH) * 30,
  shaftTile: (579 / DIVIDER_SOURCE_WIDTH) * 30,
  art: {
    top: new URL("../assets/images/divider-stone-top.webp", import.meta.url).href,
    middle: new URL("../assets/images/divider-stone-middle.webp", import.meta.url).href,
    bottom: new URL("../assets/images/divider-stone-bottom.webp", import.meta.url).href,
  },
  /**
   * Cast both ways, so the pillar sits proud of the rail and the page alike.
   *
   * drop-shadow, not box-shadow: the slices are transparent outside the stone,
   * so a box-shadow would trace the element's rectangle and hang a shadow off
   * empty pixels wherever the silhouette narrows.
   */
  shadow: "drop-shadow(-2px 0 3px rgba(0, 0, 0, 0.55)) drop-shadow(3px 0 5px rgba(0, 0, 0, 0.55))",
} as const;

// ============================================================================
// Component treatments
// ----------------------------------------------------------------------------
// Named because they were repeated verbatim across many files, not because
// they're primitives.
// ============================================================================

/** Hairline on modal surfaces. A warm wash, so it works over any panel color. */
export const DIALOG_BORDER = "rgba(255, 235, 190, 0.14)";

/** Input interior — a barely-there warm lift off the panel behind it. */
export const INPUT_FILL = "rgba(255, 235, 190, 0.04)";

/** Soft halo on a focused input. ACCENT_PRIMARY at 18%. */
export const INPUT_FOCUS_RING = "0 0 0 4px rgba(201, 162, 39, 0.18)";

/**
 * The corner wash + glow shared by the account and settings dialogs. Applied
 * via DIALOG_GLOW_SX in theme/surfaces.ts. Gilt from the top-left, verdigris
 * from the top-right.
 */
export const DIALOG_GLOW = {
  backgroundImage:
    "radial-gradient(circle at 15% -10%, rgba(201, 162, 39, 0.20), transparent 45%), " +
    "radial-gradient(circle at 110% 0%, rgba(74, 151, 130, 0.18), transparent 42%)",
  boxShadow: `0 0 0 1px rgba(201, 162, 39, 0.28), 0 0 50px rgba(140, 111, 24, 0.30), ${SHADOW.lg}`,
  /**
   * The same glow WITHOUT the 1px gilt ring, for a framed dialog.
   *
   * That ring traces the paper's rounded rect. Behind a stone frame whose
   * corners are chamfered, it shows as a pale rounded outline running outside
   * the stone — the frame's silhouette is not a rounded rectangle, so nothing
   * that assumes one can be drawn at the paper's edge.
   */
  boxShadowFramed: `0 0 50px rgba(140, 111, 24, 0.30), ${SHADOW.lg}`,
} as const;
