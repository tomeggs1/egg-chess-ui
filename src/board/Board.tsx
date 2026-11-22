import { Box } from "@mui/material";
import { keyframes } from "@emotion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePieceTheme } from "../pieces/PieceThemeContext";
import { pieceSrc, type PieceRenderTier } from "../data/pieceAssets";
import { pieceHeightRatio, type PieceColor, type PieceType } from "../data/pieceThemes";
import { parsePlacement, STANDARD_START, type PlacedPiece } from "./fen";
import { useBoardTheme } from "./BoardThemeContext";
import { BoardDecals } from "./BoardDecals";
import { BoardSeams } from "./BoardSeams";
import { boardTileSrc, boardVariantCount, boardDecals } from "../data/boardAssets";
import { tileVariant, tileRotation, squaresFor } from "../data/boardThemes";
import { hpHeartSrc, type HeartSize } from "../data/hpHearts";
import { elixirIconSrc } from "../data/elixirIcons";
import { boardEffectOverlaySrc } from "../data/boardEffectOverlays";
import type { MoveTarget } from "./moves";
import { ACCENT_BRIGHT, ACCENT_DECOR, COLOR_ERROR, CTA_PRIMARY } from "../constants";
import { DIALOG_FRAME, ELIXIR, SURFACE_900, SURFACE_BORDER, TEXT_PRIMARY, TEXT_SECONDARY } from "../theme/tokens";
import { ELIXIR_ITEMS } from "../data/elixirItems";

/** An arrow drawn from one square to another (e.g. a suggested move). */
export interface BoardArrow {
  from: { file: number; rank: number };
  to: { file: number; rank: number };
  /** Stroke/fill color (edge color: green favors mover, red against). */
  color: string;
  /** 1-based rank, shown as a badge at the arrowhead. */
  rank: number;
}

interface BoardProps {
  /** FEN placement field (or full FEN). Defaults to the standard start. */
  position?: string;
  /** Which side is at the bottom. */
  orientation?: PieceColor;
  /** Show file/rank labels along the edges. */
  showCoordinates?: boolean;
  /** Max size of a single square in px (board caps at 8×). Squares shrink below this on narrow screens. */
  maxSquareSize?: number;
  /**
   * Stone border thickness in px. Defaults to FRAME_PAD, which is tuned for a
   * full-size board; pass a smaller value when rendering a small diagram, or the
   * border dominates it. The corner radius scales with it.
   */
  framePad?: number;
  /** The currently selected square, or null. Shown by LIFTING the piece standing on it. */
  selectedSquare?: { file: number; rank: number } | null;
  /** The king square to flag as in check, or null. */
  checkSquare?: { file: number; rank: number } | null;
  /** A move to preview (from/to squares outlined), or null. Used for suggestions. */
  hintMove?: {
    from: { file: number; rank: number };
    to: { file: number; rank: number };
  } | null;
  /** The most recent move's from/to squares, tinted so the last move is visible. */
  lastMove?: {
    from: { file: number; rank: number };
    to: { file: number; rank: number };
  } | null;
  /** When set (a finished game), the frame fades from gray to this gradient —
   *  a win/loss/draw accent. Left unset for active games (the gray stone frame). */
  outcomeAccent?: string | null;
  /** Suggestion arrows to draw over the board (top explorer moves). */
  arrows?: BoardArrow[];
  /** Squares to mark as available moves/captures for the selection. */
  moveTargets?: MoveTarget[];
  /**
   * Elixir item target-picking overlay (see prototypes/elixir-targeting-mode.html
   * for the interaction this backs). While `validSquares` is non-empty, every
   * square that's neither valid nor already picked dims, valid squares pulse a
   * violet glow at their base (the CHECK_GLOW/checkPulse treatment, recolored),
   * and picked squares get a persistent ring + pick-order badge. Once all targets
   * are picked, pass an empty `validSquares` (dimming lifts, normal move
   * selection resumes) while keeping `pickedSquares` so the markers stay visible
   * until the cast attaches to a submitted move.
   */
  elixirTargeting?: {
    validSquares: { file: number; rank: number }[];
    pickedSquares: { file: number; rank: number }[];
    /**
     * A faint preview of the piece that would occupy an otherwise-EMPTY valid
     * or picked square — Revive's whole target list is empty squares (an
     * exhausted piece's home), so without this the board shows nothing
     * clickable there at all. Only meaningful on a square with no real piece;
     * ignored anywhere one already stands.
     */
    ghostPieces?: {
      file: number;
      rank: number;
      color: PieceColor;
      type: PieceType;
    }[];
  } | null;
  /** Called with the clicked square. Presence makes squares interactive. */
  onSquareClick?: (file: number, rank: number) => void;
  /** Which occupied squares a drag may start from. Defaults to any piece —
   *  pass the caller's "is this mine, is it my turn" rule so players can't lift
   *  pieces they aren't allowed to move (it would only snap back). */
  canDragFrom?: (file: number, rank: number) => boolean;
  /** Pieces with stable ids — enables smooth square-to-square animation. Falls
   *  back to parsing `position` (no animation) when omitted. */
  pieces?: PlacedPiece[];
  /**
   * Active Board Effects (elixir phase 2's square-targeted items — Poison,
   * Barricade, Quicksand, Sanctuary, Healing Rune) currently in the position.
   * Unlike `elixirTargeting`, this is part of the game state itself, not the
   * targeting UI — it's shown whether or not an item is currently armed, same
   * as a piece's own HP/enchantment badges.
   */
  boardEffects?: { file: number; rank: number; code: string; turnsRemaining: number | null }[];
}

// --- king in check -------------------------------------------------------------
//
// All three layers key off COLOR_ERROR. They previously used a raw rgba(239,68,68) — #ef4444, the
// pre-medieval error red the palette moved AWAY from because it sits on hue 0, which is reserved
// for HP. Capture targets use COLOR_ERROR too, so the board has one red and the two meanings are
// told apart by SHAPE: check gets a WASH plus a hard continuous ring plus a pulsing pool at the
// king's feet; a capture target gets a soft centred glow with no ring and no wash. They also never
// share a square, since a king is never a capture target.
//
// Alpha as an 8-digit hex suffix, matching COLOR_ERROR_TRANSPARENT's own form.
const CHECK_WASH = `${COLOR_ERROR}52`; // 32%
const CHECK_GLOW = `radial-gradient(ellipse at center, ${COLOR_ERROR}e6 0%, ${COLOR_ERROR}73 40%, ${COLOR_ERROR}00 72%)`;

/**
 * Ring thickness as a share of a square, because squares are fluid (`1fr` in a grid) and range from
 * 80px in a session down to ~23px in a theme tooltip's diagram. A fixed 2px would be a heavy band at
 * the small end. Derived from `maxSquareSize`, which is the cap rather than the rendered size, so the
 * ring is very slightly heavy on a board narrower than its cap — a pixel at worst.
 */
const CHECK_RING_RATIO = 0.02;

// --- selected piece ------------------------------------------------------------
//
// The selected piece is LIFTED — raised a little and given a cast shadow — and the square
// itself is left alone. There used to be a gold wash plus a CTA_PRIMARY ring here, and both
// failed on the default parchment board: the two square shades are only 2.38:1 apart, and
// CTA_PRIMARY measures 1.27:1 against the dark one, so the ring vanished on half the board
// and the wash sat on a warm surface of its own family.
//
// Lifting the piece instead of marking the square has a structural payoff: selection now
// occupies NO part of the square, so it cannot collide with the hint ring, the last-move
// wash or the check ring — all of which land on the same square often (taking a hint also
// selects the piece).
const LIFT_SCALE = 1.07;
const LIFT_TRANSFORM = `translateY(-5%) scale(${LIFT_SCALE})`;
const LIFT_SHADOW = "drop-shadow(0 5px 4px rgba(0,0,0,0.65))";

// --- HP badge (hit points phase 1) ---------------------------------------------
//
// Real per-piece heart art (see hp-heart-badge-direction.md): 25% of the square,
// bottom-right corner. On selection it grows by the same LIFT_SCALE as the piece
// and sits above it (the piece has no z-index of its own to beat, so DOM order —
// the badge renders after the piece image — already does that; the explicit
// z-index below is just insurance against future reordering).
const HP_BADGE_PCT = 25;
// Active Enchantments (elixir phase 2): a row of icon badges, top-right
// corner — the opposite corner from the HP heart badge (bottom-right) and
// from the coordinate labels (both on the left edge), so none of the three
// ever compete for the same pixels.
const ENCHANT_BADGE_PCT = 20;
/** Item code -> catalog label, for the hover pill's text (icons alone aren't self-explanatory). */
const ENCHANT_LABEL: Record<string, string> = Object.fromEntries(ELIXIR_ITEMS.map((i) => [i.code, i.label]));
// Active Board Effects (elixir phase 2): bottom-left corner, ABOVE the piece
// layer (unlike the enchant/HP badges, which are drawn as part of a piece's
// own slot) — a board effect has to stay visible on an EMPTY square, and has
// to keep showing even once a piece walks onto it, which a Layer-1 (behind
// the piece) treatment couldn't do once the square fills up. Bottom-left can
// collide with the file-letter coordinate on the board's own bottom rank —
// accepted for now rather than another round of coordinate repositioning.
const BOARD_EFFECT_BADGE_PCT = 26;
// Four size tiers (scripts/downscale-hp-hearts-tiers.py), each generated at
// roughly 2x (retina headroom) the real ceiling for its band — measured
// against every maxSquareSize actually used in the app (23 to 200px, i.e.
// badges of ~6px to 50px at HP_BADGE_PCT). Picking the smallest tier that
// still comfortably covers the target keeps the browser's remaining
// downscale ratio mild (~0.4-0.9x) everywhere, instead of the old scheme's
// worst case (~0.09x, the Academy theme picker's ~6px badges against a
// 64px "xs") — that ratio is what Safari's weaker CSS/img downscaling
// turns into visible grain that Chrome's resampling was hiding.
const HP_BADGE_AUTO_LG_PX = 45; // -> sm below this, lg at/above (lg native 120px, covers up to the real 50px ceiling)
const HP_BADGE_AUTO_SM_PX = 26; // -> xs below this, sm at/above (sm native 90px)
const HP_BADGE_AUTO_XS_PX = 12; // -> xxs below this, xs at/above (xs native 52px; xxs native 24px)

// Same fix, same reasoning, applied to piece art (scripts/downscale-piece-tiers.py):
// a piece renders at up to KING_HEIGHT_PCT/SQUARE_CANVAS_FILL_PCT of maxSquareSize,
// i.e. roughly 22px (AcademyThemeDetail) to 188px (DailyPuzzlePage) across the app.
// "lg" is the theme's own original art (no dedicated asset) since it's already
// close enough to that 188px ceiling.
const PIECE_TIER_MD_PX = 95; // -> sm below this, md at/above (md native 176px)
const PIECE_TIER_SM_PX = 30; // -> below this uses sm (native 64px)
// A king down to its last attack has no "check"-style early warning otherwise —
// see hp-heart-badge-direction.md decision #1.
const hpDangerPulse = keyframes`
  0%, 100% { opacity: 0.45; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.3); }
`;

// --- HP removal effect (prototypes/hp-piece-removal.html, option 5) -------------
//
// A piece exhausting its last attack flashes and buckles while its heart badge
// simultaneously cracks apart — ties the effect to *why* the piece is gone
// (out of attacks) rather than reading as a generic capture death.
const dyingFlash = keyframes`
  0%, 100% { filter: drop-shadow(0 2px 2px rgba(0,0,0,0.55)) brightness(1); }
  30% { filter: drop-shadow(0 0 14px rgba(255,90,60,0.95)) brightness(2.2); }
`;
// Two variants — squareCanvas art has no translateX(-50%) baseline to preserve,
// standing art does (see the piece transform logic below).
const dyingCollapseStanding = keyframes`
  0% { transform: translateX(-50%) translateY(0) scale(1); opacity: 1; }
  30% { transform: translateX(-50%) translateY(0) scale(1.04); opacity: 1; }
  100% { transform: translateX(-50%) translateY(16%) scale(0.2); opacity: 0; }
`;
const dyingCollapseSquareCanvas = keyframes`
  0% { transform: scale(1); opacity: 1; }
  30% { transform: scale(1.04); opacity: 1; }
  100% { transform: translateY(16%) scale(0.2); opacity: 0; }
`;
const heartShatterFly = keyframes`
  0% { transform: translate(0, 0) rotate(0deg) scale(1); opacity: 1; }
  100% { transform: translate(var(--dx), var(--dy)) rotate(var(--rot)) scale(0.7); opacity: 0; }
`;
const HEART_BURST_COUNT = 5;
const HEART_BURST_TRAVEL_PCT = 130; // of the badge's own box, per CSS % translate
/**
 * Precomputed once (count/travel are fixed): a wedge-shaped clip-path per shard
 * plus its outward travel and a stable per-index "random" rotation. Stable
 * across re-renders is what matters here — an incidental re-render mid-animation
 * (e.g. the clock ticking) must not reroll these, or the shatter would jump.
 */
const HEART_BURST_SHARDS = Array.from({ length: HEART_BURST_COUNT }, (_, i) => {
  const startDeg = (360 / HEART_BURST_COUNT) * i;
  const endDeg = (360 / HEART_BURST_COUNT) * (i + 1);
  const midDeg = (startDeg + endDeg) / 2;
  const toXY = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [50 + 70 * Math.cos(rad), 50 + 70 * Math.sin(rad)] as const;
  };
  const [x1, y1] = toXY(startDeg);
  const [x2, y2] = toXY(endDeg);
  const rad = ((midDeg - 90) * Math.PI) / 180;
  return {
    clipPath: `polygon(50% 50%, ${x1}% ${y1}%, ${x2}% ${y2}%)`,
    dx: `${(Math.cos(rad) * HEART_BURST_TRAVEL_PCT).toFixed(1)}%`,
    dy: `${(Math.sin(rad) * HEART_BURST_TRAVEL_PCT).toFixed(1)}%`,
    rot: `${((i * 53) % 120) - 60}deg`,
    delay: (i * 0.02).toFixed(2),
  };
});

// --- legal move targets --------------------------------------------------------
//
// Borderless, and the fill FOLLOWS THE SQUARE: one hue cannot hold both shades when the
// shades are 2.38:1 apart and the dot's gold sits between them. Composited through its own
// alpha, CTA gold reads 1.75:1 on a light square but collapses to 1.14:1 on a dark one;
// gilt at 70% brings the dark square back to 1.72:1, so neither shade is the weak one.
//
// The old dot used the same fill on both plus a black hairline and a cast shadow to survive
// the dark square. Adapting the fill does that job without an outline.
const MOVE_DOT_LIGHT = `${CTA_PRIMARY}89`; // 54%
const MOVE_DOT_DARK = `${ACCENT_BRIGHT}b3`; // 70%

// --- hint ----------------------------------------------------------------------
//
// A DUAL RING: a dark ring with a teal one inside it. The dark outer ring is what carries
// the mark on both square shades — ACCENT_DECOR alone is 2.21:1 on light and 1.08:1 on
// dark, so on its own it would disappear exactly like the old selection ring did.
//
// The wash is gone with it. It was a raw rgba(34,211,238) — #22d3ee, an off-palette cyan of
// the same kind as the #ef4444 the check layers already moved away from.
const HINT_RING_DARK = "rgba(0,0,0,0.7)";

// --- capture targets -----------------------------------------------------------
//
// A soft red glow BEHIND the piece, replacing the four corner ticks that used to frame it.
//
// The reticle framed the piece because the square is OCCUPIED and anything drawn over the
// piece hides it — a player who cannot tell what they are about to take has lost more than
// the highlight gave them. Backlighting solves that outright: the glow sits in the cell, and
// cells are below the piece layer, so the piece is never covered by it.
//
// The gradient stops at 60% of the disc. That is far enough out to clear a piece's shoulders
// and read around the silhouette, and close enough in that the red never reaches the square's
// edge — past roughly 66% it starts approaching the seam and reads as a tinted square rather
// than as light behind a piece.
const CAPTURE_GLOW_SIZE_PCT = 96;
const CAPTURE_GLOW = `radial-gradient(circle at 50% 55%, ${COLOR_ERROR}eb 0%, ${COLOR_ERROR}9e 35%, ${COLOR_ERROR}00 60%)`;

// --- drag drop-target ring ------------------------------------------------------
//
// The same dark-outer/accent-inner dual ring as the hint ring above, so the ring
// that follows a drag reads as the same visual language rather than a separate,
// unthemed "generic UI" affordance (it used to be a plain white/black ring).
// Tinted gold for a quiet move, red for a capture — matching the move-dot/
// capture-glow split those two kinds already get everywhere else on the board.
const DROP_RING_MOVE = `inset 0 0 0 3px ${HINT_RING_DARK}, inset 0 0 0 4px ${ACCENT_BRIGHT}`;
const DROP_RING_CAPTURE = `inset 0 0 0 3px ${HINT_RING_DARK}, inset 0 0 0 4px ${COLOR_ERROR}`;

/**
 * How long a piece takes to slide from one square to the next.
 *
 * Exported because sound has to agree with it: a knock belongs at the moment the
 * piece LANDS, so callers that play a move sound on a position update schedule it
 * this far ahead. At 400ms the knock landed a beat before the piece did and the
 * move read as sluggish; 200ms still reads as a slide rather than a snap.
 */
export const SLIDE_MS = 200;

// Pulsing red glow at the base of a king in check.
const checkPulse = keyframes`
  0%, 100% { opacity: 0.35; transform: translateX(-50%) scale(0.85); }
  50% { opacity: 0.9; transform: translateX(-50%) scale(1.1); }
`;

// Same treatment, violet: pulsing glow at the base of a piece eligible to be
// picked as an elixir item's target (see BoardProps.elixirTargeting). Reuses
// checkPulse's keyframes (colorless — just opacity/scale) rather than
// duplicating them. rgba() literals, not ELIXIR.fill + a hex alpha suffix —
// unlike a JS template string, a CSS var() substitution can't have
// characters appended to it; that exact mistake is what silently dropped
// this gradient in the elixir-targeting-mode.html prototype's first draft.
const ELIXIR_GLOW = "radial-gradient(ellipse at center, rgba(168,85,247,.9) 0%, rgba(168,85,247,.45) 40%, rgba(168,85,247,0) 72%)";

// --- the frame ------------------------------------------------------------
//
// The board is framed by GameDialog's own eight-slice carved art (DIALOG_FRAME),
// not by the CSS stone band this used to draw. Inside the art sits a two-part
// ring: a 2px gold inlay, and a 1px black line between it and the playfield.
//
// The padding is DERIVED from the art rather than set beside it —
//
//     framePad = art edge thickness + inlay + black line
//
// — so the inlay's outer edge lands exactly on the art's inner edge and the
// playfield fills everything the frame encloses. Nothing shows between them.
//
// Read backwards, that also makes `framePad` the single knob callers already
// have: the art scales to whatever pad it is given, so the ~23px-square theme
// tooltips keep a frame proportional to their board instead of one sized for a
// 640px one. FRAME_PAD is chosen so the default lands at ~0.5, the scale the
// art was cut for.
const ART_EDGE = DIALOG_FRAME.edge.top.thickness; // 29 source px, all four sides
/** Gold band and the black line inside it. Fixed px: these are hairlines, and a
 *  hairline that scales stops being one. */
const INLAY_W = 2;
const BLACK_W = 1;
const FRAME_PAD = ART_EDGE / 2 + INLAY_W + BLACK_W + 0.5; // 18
/**
 * The right edge seats 1px proud to line its band up with the corners — the
 * rendered-px counterpart of DIALOG_FRAME.nudge, and left unscaled for the same
 * reason: it corrects the output pixel grid, not the art.
 */
const RIGHT_NUDGE = 1;
// Brushed metal: dark → bright → dark → bright, so the ring turns through two
// lit faces and two shadowed ones as it goes around.
const GOLD_STOPS = "#7d5a1e, #d2a84c 35%, #8a6323 70%, #d6ad54";
/** One full turn of the gradient. Long and linear, so it reads as light moving
 *  over metal rather than as an animation playing. */
const SWEEP_MS = 40000;
// A full turn, so the loop point is seamless: the gradient at 360° is the
// gradient at 0° and nothing pops when it restarts.
const goldSweep = keyframes`
  from { --board-spin: 0deg; }
  to { --board-spin: 360deg; }
`;

// Square colors now come from the active board theme (see squaresFor). Each
// theme supplies flat fills plus an optional diagonal sheen — a hair lighter at
// the top-left, darker at the bottom-right — so the board reads as a subtly lit
// surface rather than flat color.
// Faint procedural grain (SVG turbulence, no asset file) for a bit of material.
const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";
const FILE_LETTERS = "abcdefgh";
// King fills this share of a square's height; other pieces scale down from it.
const KING_HEIGHT_PCT = 94;
// Square-canvas sprite sets (theme.squareCanvas) fill this share of the cell,
// centered. Near-full since their art already includes internal padding.
const SQUARE_CANVAS_FILL_PCT = 96;
// Pointer travel (px) before a press turns from a click into a drag. Below it,
// the gesture stays a click so a slightly-shaky tap still selects.
const DRAG_THRESHOLD_PX = 5;
// The lifted piece grows a touch and casts a longer shadow while in hand.
const DRAG_SCALE = 1.08;
// How long a dropped piece may sit on its destination before the position has
// caught up. Only reached when no position update arrives at all — e.g. the
// server rejected the move and the placement came back byte-identical, leaving
// nothing to re-render off. Long enough to cover a normal round trip.
const DROP_PIN_TIMEOUT_MS = 2000;
/**
 * The playfield's own edge. The ring around it is no longer drawn here: the
 * black line and the gold band are separate elements, because a box-shadow only
 * takes a flat colour (so the gradient band cannot be one) and shadow order is
 * fixed by the list (so the black could never sit above that band).
 */
const GRID_RING = "inset 0 0 0 1px rgba(0,0,0,0.35)";

// --- coordinates ----------------------------------------------------------
//
// Tucked into the square corners, a-file ranks and rank-1 files.
//
// PARCHMENT, not the near-white this used to be: at the same lightness it costs
// nothing in legibility, and white was the only pure-cool element on a board
// that is otherwise entirely warm. Gilt and verdigris were the other candidates
// and both are ruled out as already-spoken-for rather than as unreadable — gilt
// is the legal-move dot (MOVE_DOT_DARK) and verdigris the hint ring
// (ACCENT_DECOR), and a coordinate must never read as a game state.
const COORD_SIZE = 12;
// The outline is what carries the label across BOTH square shades and every
// tile theme, so the hue only ever has to work once.
const COORD_SHADOW = [
  "-1px -1px 0 rgba(0,0,0,0.75)",
  "1px -1px 0 rgba(0,0,0,0.75)",
  "-1px 1px 0 rgba(0,0,0,0.75)",
  "1px 1px 0 rgba(0,0,0,0.75)",
  "0 1px 3px rgba(0,0,0,0.6)",
].join(", ");

/**
 * A presentational chess board. Given a position and orientation it renders an
 * 8×8 grid and the pieces (using the active piece theme). It knows nothing about
 * turns, move legality, or where the position came from — rules layer on top.
 *
 * Input is reported purely as onSquareClick(file, rank). Both supported gestures
 * reduce to it: click a piece then click a destination, or drag the piece to the
 * destination (which fires the same origin-then-destination pair). Callers need
 * only the one handler to get both.
 */
export function Board({
  position = STANDARD_START,
  orientation = "white",
  showCoordinates = true,
  maxSquareSize = 80,
  framePad = FRAME_PAD,
  selectedSquare = null,
  checkSquare = null,
  hintMove = null,
  lastMove = null,
  outcomeAccent = null,
  arrows = [],
  moveTargets,
  elixirTargeting = null,
  onSquareClick,
  canDragFrom,
  pieces,
  boardEffects,
}: BoardProps) {
  const { theme } = usePieceTheme();
  const { theme: boardTheme } = useBoardTheme();
  const squares = squaresFor(boardTheme);
  const boardVariants = boardVariantCount(boardTheme);
  const decals = boardDecals(boardTheme);

  const targetKind = useMemo(() => {
    const map = new Map<string, MoveTarget["kind"]>();
    for (const t of moveTargets ?? []) map.set(`${t.file},${t.rank}`, t.kind);
    return map;
  }, [moveTargets]);

  const elixirValidSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of elixirTargeting?.validSquares ?? []) set.add(`${s.file},${s.rank}`);
    return set;
  }, [elixirTargeting]);
  const elixirPickedIndex = useMemo(() => {
    const map = new Map<string, number>();
    (elixirTargeting?.pickedSquares ?? []).forEach((s, i) => map.set(`${s.file},${s.rank}`, i));
    return map;
  }, [elixirTargeting]);
  const elixirGhostByKey = useMemo(() => {
    const map = new Map<string, { color: PieceColor; type: PieceType }>();
    for (const g of elixirTargeting?.ghostPieces ?? []) map.set(`${g.file},${g.rank}`, { color: g.color, type: g.type });
    return map;
  }, [elixirTargeting]);
  const boardEffectsByKey = useMemo(() => {
    const map = new Map<string, { code: string; turnsRemaining: number | null }[]>();
    for (const e of boardEffects ?? []) {
      const key = `${e.file},${e.rank}`;
      const list = map.get(key);
      if (list) list.push(e);
      else map.set(key, [e]);
    }
    return map;
  }, [boardEffects]);
  // Dimming only while there are still squares left to pick — once ready
  // (validSquares empty), the board returns to normal so any piece can be
  // selected and moved, independent of what the cast targets.
  const elixirDimming = (elixirTargeting?.validSquares.length ?? 0) > 0;
  const ELIXIR_DIM_FILTER = "brightness(.45) saturate(.6)";

  const occupant = useMemo(() => {
    const map = new Map<string, ReturnType<typeof parsePlacement>[number]>();
    for (const piece of parsePlacement(position)) map.set(`${piece.file},${piece.rank}`, piece);
    return map;
  }, [position]);

  // Prefer the id-carrying pieces (animated); fall back to the parsed position.
  const pieceList: PlacedPiece[] = pieces ?? Array.from(occupant.values());
  // The authoritative "is this square occupied" set, for callers (like the
  // elixir ghost below) that need the REAL current board rather than
  // `occupant`, which is parsed from `position` alone — a caller that drives
  // the board purely off `pieces` (no `position` string, e.g. the HP Puzzle
  // solver) leaves `position` at its STANDARD_START default, so `occupant`
  // would wrongly report a1/h1/etc. as occupied by the opening rooks.
  const occupiedSquares = useMemo(() => new Set(pieceList.map((p) => `${p.file},${p.rank}`)), [pieceList]);

  // Top→bottom rows and left→right columns depend on orientation.
  const ranks = orientation === "white" ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const files = orientation === "white" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const bottomRank = ranks[7];
  const firstFile = files[0];

  // ── Drag to move ────────────────────────────────────────────────────────
  // Click-to-move is the baseline and is untouched. Dragging layers on top by
  // synthesizing the SAME two onSquareClick calls the click path makes — the
  // origin on drag start, the destination on drop — so legality, promotion,
  // castling and en passant behave identically whichever input is used.
  //
  // Pointer events (not HTML5 drag-and-drop) so mouse, touch and pen share one
  // path, and pointer capture keeps the drag alive outside the board.
  const playfieldRef = useRef<HTMLDivElement | null>(null);
  // Live drag bookkeeping lives in a ref: following the pointer must not
  // re-render 64 cells per frame, so the lifted piece is transformed
  // imperatively. React state only carries what styling depends on (below).
  const dragRef = useRef<{
    pointerId: number;
    from: { file: number; rank: number };
    /** Id of the piece being lifted, when the caller supplies stable ids. */
    pieceId?: string;
    startX: number;
    startY: number;
    /** Whether this square is even allowed to be lifted. */
    canDrag: boolean;
    /** Set once the pointer passes the threshold — a click until then. */
    active: boolean;
  } | null>(null);
  // The square being dragged from, or null. Changes once per drag, so the
  // re-render it triggers is cheap.
  const [dragFrom, setDragFrom] = useState<{
    file: number;
    rank: number;
  } | null>(null);
  // A piece released onto `to` whose move the position hasn't applied yet.
  //
  // Callers that commit through a server (the live game) don't update the
  // position until the response lands. Without this the piece would spring back
  // to `from` on release and only slide to `to` a beat later. Instead it is held
  // where it was dropped, so when the position catches up the slot is already
  // there and the piece never visibly moves at all.
  //
  // Held declaratively (not as an inline style like the live drag) because it
  // changes at most twice per move: the pin must be released in the SAME commit
  // that moves the slot, which only React can guarantee.
  const [pinnedDrop, setPinnedDrop] = useState<{
    pieceId: string;
    from: { file: number; rank: number };
    to: { file: number; rank: number };
  } | null>(null);

  const pieceAt = (file: number, rank: number) => pieceList.find((p) => p.file === file && p.rank === rank);

  const isDraggable = (file: number, rank: number) => onSquareClick != null && pieceAt(file, rank) != null && (canDragFrom?.(file, rank) ?? true);

  // Let go of a pinned piece once the position has moved it (the pin becomes
  // redundant, and that render is visually identical), or if nothing ever
  // arrives to move it.
  useEffect(() => {
    if (!pinnedDrop) return;
    const piece = pieceList.find((p) => p.id === pinnedDrop.pieceId);
    if (!piece || piece.file !== pinnedDrop.from.file || piece.rank !== pinnedDrop.from.rank) {
      setPinnedDrop(null);
      return;
    }
    const t = window.setTimeout(() => setPinnedDrop(null), DROP_PIN_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, [pinnedDrop, pieceList]);

  /** Client coords → board square, or null when outside the playfield. */
  const squareAt = (clientX: number, clientY: number) => {
    const rect = playfieldRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    // files/ranks already encode orientation, so this reads out board coords.
    return { file: files[col], rank: ranks[row] };
  };

  // A single ring element parked over whichever square the pointer is over
  // during a drag. Moved imperatively (like the lifted piece) so tracking the
  // pointer costs no re-renders.
  //
  // Shown only over squares the piece may actually land on — ringing every
  // square the pointer crossed implied any of them was a valid drop.
  const hoverRingRef = useRef<HTMLDivElement | null>(null);
  const placeHoverRing = (sq: { file: number; rank: number } | null) => {
    const el = hoverRingRef.current;
    if (!el) return;
    const kind = sq ? targetKind.get(`${sq.file},${sq.rank}`) : undefined;
    if (!sq || !kind) {
      el.style.opacity = "0";
      return;
    }
    const col = orientation === "white" ? sq.file : 7 - sq.file;
    const row = orientation === "white" ? 7 - sq.rank : sq.rank;
    el.style.left = `${col * 12.5}%`;
    el.style.top = `${row * 12.5}%`;
    el.style.boxShadow = kind === "capture" ? DROP_RING_CAPTURE : DROP_RING_MOVE;
    el.style.opacity = "1";
  };

  /** The lifted piece's slot element, found by the marker it renders with. */
  const dragNode = (from: { file: number; rank: number }) =>
    playfieldRef.current?.querySelector<HTMLElement>(`[data-drag-slot="${from.file},${from.rank}"]`) ?? null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onSquareClick) return;
    // Primary button only (mouse). Touch/pen report button 0 as well.
    if (e.button !== 0) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (!sq) return;
    dragRef.current = {
      pointerId: e.pointerId,
      from: sq,
      pieceId: pieceAt(sq.file, sq.rank)?.id,
      startX: e.clientX,
      startY: e.clientY,
      canDrag: isDraggable(sq.file, sq.rank),
      active: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) {
      // No pointer-down in progress: an ordinary hover while a piece is
      // selected by click, not a drag gesture. Same ring, same legal-target
      // gating as the drag case below — just triggered by hover instead.
      placeHoverRing(squareAt(e.clientX, e.clientY));
      return;
    }
    if (d.pointerId !== e.pointerId || !d.canDrag) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < DRAG_THRESHOLD_PX) return;
      d.active = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      // Only one piece can be held at a time; a new lift retires any previous
      // pin (which will have been a stale position we no longer need to cover).
      setPinnedDrop(null);
      // Select the origin so the highlight and legal-move dots are visible for
      // the duration of the drag. Skipped when it's already selected, because
      // callers treat a repeat click on the selection as "deselect".
      if (!(selectedSquare?.file === d.from.file && selectedSquare?.rank === d.from.rank)) {
        onSquareClick?.(d.from.file, d.from.rank);
      }
      setDragFrom(d.from);
    }
    // Offset dragging (the piece keeps the grab point) rather than snapping its
    // center to the cursor — steadier for the tall pieces that stand on a square.
    const node = dragNode(d.from);
    if (node) {
      node.style.transform = `translate(${e.clientX - d.startX}px, ${e.clientY - d.startY}px) scale(${DRAG_SCALE})`;
    }
    // Ring the square this would land on, so the drop point is never a guess.
    placeHoverRing(squareAt(e.clientX, e.clientY));
  };

  /** Drop the piece back into its slot; the position update then animates it. */
  const releaseDrag = (from: { file: number; rank: number }) => {
    const node = dragNode(from);
    if (node) node.style.transform = "";
    placeHoverRing(null);
    setDragFrom(null);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (d.active) {
      releaseDrag(d.from);
      const to = squareAt(e.clientX, e.clientY);
      // Off-board or back onto the origin: keep the selection and let it snap
      // home — the player changed their mind, they didn't make a move.
      if (to && !(to.file === d.from.file && to.rank === d.from.rank)) {
        // Hold the piece where it was dropped until the position applies the
        // move, so it never springs back to the origin first.
        //
        // ONLY for a legal destination. Pinning an illegal drop would park the
        // piece on a square it never moved to until the timeout expired — the
        // move gets refused, so the piece must return immediately instead.
        // moveTargets is the caller's own legality answer for the dragged piece
        // (it selected on drag start), and an absent one means "don't pin".
        const legal = targetKind.has(`${to.file},${to.rank}`);
        // Set before the callback: callers that update synchronously move the
        // piece in this same batch, and the pin still suppresses the slide.
        if (legal && d.pieceId != null) setPinnedDrop({ pieceId: d.pieceId, from: d.from, to });
        onSquareClick?.(to.file, to.rank);
      }
      return;
    }
    // Never became a drag → an ordinary click, as long as it ended where it began.
    const sq = squareAt(e.clientX, e.clientY);
    if (sq && sq.file === d.from.file && sq.rank === d.from.rank) onSquareClick?.(sq.file, sq.rank);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (d.active) releaseDrag(d.from);
  };

  /** Clears the hover ring when the pointer leaves the board — not during an
   * active drag, which keeps it lit at the drop point via pointer capture. */
  const handlePointerLeave = () => {
    if (!dragRef.current?.active) placeHoverRing(null);
  };

  // The art fills whatever pad it is given, minus the two hairlines that sit
  // inside it. Floored at 1px so a caller passing an absurdly small pad degrades
  // to a thin frame rather than inverting the arithmetic.
  const artThickness = Math.max(1, framePad - INLAY_W - BLACK_W);
  const artScale = artThickness / ART_EDGE;
  /** A corner slice at the current scale, in rendered px. */
  const corner = (c: keyof typeof DIALOG_FRAME.corner) => ({
    w: DIALOG_FRAME.corner[c].w * artScale,
    h: DIALOG_FRAME.corner[c].h * artScale,
  });
  const [tl, tr, bl, br] = (["tl", "tr", "bl", "br"] as const).map(corner);
  // Edges stop one overlap short of each corner and pass under it, so the butt
  // joint lands where the corner art is opaque and never shows.
  const lap = DIALOG_FRAME.overlap * artScale;
  // See CHECK_RING_RATIO.
  const checkRing = Math.max(1, Math.round(maxSquareSize * CHECK_RING_RATIO));
  // The hint's dual ring stacks TWO of these, so each band is half the check ring's
  // weight — the pair then occupies the same total width as the single check ring and
  // the two states stay comparable. Floored at 1px, where a 23px tooltip board lands.
  const hintRing = Math.max(1, Math.round((maxSquareSize * CHECK_RING_RATIO) / 2));
  // Same idea as heartBadgePx below: a fixed px would be too heavy on a 23px
  // tooltip board and too light on a 200px one.
  const elixirBadgePx = Math.max(14, Math.round(maxSquareSize * 0.16));
  const heartBadgePx = (maxSquareSize * HP_BADGE_PCT) / 100;
  const enchantBadgePx = (maxSquareSize * ENCHANT_BADGE_PCT) / 100;
  const boardEffectBadgePx = (maxSquareSize * BOARD_EFFECT_BADGE_PCT) / 100;
  const heartSize: HeartSize =
    heartBadgePx <= HP_BADGE_AUTO_XS_PX ? "xxs" : heartBadgePx <= HP_BADGE_AUTO_SM_PX ? "xs" : heartBadgePx <= HP_BADGE_AUTO_LG_PX ? "sm" : "lg";
  // Worst case (king's own ratio, ~94-96%) so every piece on this board picks
  // a tier that comfortably covers it, not just the average piece.
  const pieceTier: PieceRenderTier = maxSquareSize <= PIECE_TIER_SM_PX ? "sm" : maxSquareSize <= PIECE_TIER_MD_PX ? "md" : "lg";

  return (
    <Box
      sx={{
        position: "relative",
        width: "100%",
        maxWidth: maxSquareSize * 8 + framePad * 2,
        p: `${framePad}px`,
        userSelect: "none",
        // No background and no box-shadow here. The corner slices are genuinely
        // cut out, so anything painted on this rectangle shows through the
        // carving. The grounding shadow moves onto the art layer instead — see
        // there for why it is a filter and why it is not on this element.
      }}
    >
      {/*
        The gold inlay, behind the playfield and poking out by inlay + black on
        every side.

        The gradient is declared HERE rather than hoisted into a shared constant
        or a :root variable, and it has to be: a custom property resolves its own
        var() references on the element that declares it, so a --gold-gradient
        defined further up would bake in that element's --board-spin (0deg) and
        every child would inherit the frozen string. The sweep would silently do
        nothing.

        On a finished game the gold is REPLACED by the win/loss/draw gradient
        rather than being tinted by an overlay on top of it — an overlay would
        need a rectangle to paint on, which is exactly what the cut-out corners
        no longer provide.
      */}
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          zIndex: 0,
          inset: `${framePad - BLACK_W - INLAY_W}px`,
          borderRadius: "2px",
          background: outcomeAccent ?? `linear-gradient(calc(135deg + var(--board-spin)), ${GOLD_STOPS})`,
          transition: "background 0.8s ease",
          animation: outcomeAccent ? undefined : `${goldSweep} ${SWEEP_MS}ms linear infinite`,
          pointerEvents: "none",
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      />
      {/*
        The black line, hard against the playfield and drawn ABOVE the gold. A
        ring rather than a fill: border-box keeps the border inside the element's
        own footprint, so its inner edge lands exactly on the playfield's edge.
        At 1px, gold showing through even fractionally on a subpixel layout is
        enough to make the line look muddy instead of crisp.
      */}
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          zIndex: 2,
          inset: `${framePad - BLACK_W}px`,
          border: `${BLACK_W}px solid #000`,
          borderRadius: "2px",
          pointerEvents: "none",
        }}
      />
      {/*
        The carved frame: four tiling edges, then the four corners over them.
        Corners sit ABOVE the playfield (z-index 3) because they are far deeper
        than the edges — up to 68 source px against 29 — so they overhang the
        board, and the board would otherwise square off the scrollwork.
      */}
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          // A box-shadow would trace this element's RECTANGLE and hang a hard
          // edge behind the cut corners; drop-shadow follows the painted alpha,
          // so the shadow takes the frame's real carved silhouette.
          //
          // Scoped to the art rather than to the board root deliberately: a
          // filter on the root would re-rasterise all 64 squares and every piece
          // behind the shadow on each frame of a drag. Here it only ever covers
          // eight static slices.
          filter: "drop-shadow(0 12px 22px rgba(0,0,0,0.55))",
        }}
      >
        {(
          [
            [
              "top",
              {
                top: 0,
                left: tl.w - lap,
                right: tr.w - lap,
                height: artThickness,
              },
              "repeat-x",
              "auto 100%",
            ],
            [
              "bottom",
              {
                bottom: 0,
                left: bl.w - lap,
                right: br.w - lap,
                height: artThickness,
              },
              "repeat-x",
              "auto 100%",
            ],
            [
              "left",
              {
                left: 0,
                top: tl.h - lap,
                bottom: bl.h - lap,
                width: artThickness,
              },
              "repeat-y",
              "100% auto",
            ],
            [
              "right",
              {
                right: -RIGHT_NUDGE,
                top: tr.h - lap,
                bottom: br.h - lap,
                width: artThickness,
              },
              "repeat-y",
              "100% auto",
            ],
          ] as const
        ).map(([side, pos, repeat, size]) => (
          <Box
            key={side}
            sx={{
              position: "absolute",
              zIndex: 0,
              ...pos,
              backgroundImage: `url(${DIALOG_FRAME.art[side]})`,
              backgroundRepeat: repeat,
              backgroundSize: size,
            }}
          />
        ))}
        {(
          [
            ["tl", { top: 0, left: 0 }, tl],
            ["tr", { top: 0, right: 0 }, tr],
            ["bl", { bottom: 0, left: 0 }, bl],
            ["br", { bottom: 0, right: 0 }, br],
          ] as const
        ).map(([key, pos, size]) => (
          <Box
            key={key}
            sx={{
              position: "absolute",
              zIndex: 3,
              ...pos,
              width: size.w,
              height: size.h,
              backgroundImage: `url(${DIALOG_FRAME.art[key]})`,
              backgroundRepeat: "no-repeat",
              backgroundSize: "100% 100%",
            }}
          />
        ))}
      </Box>
      <Box
        ref={playfieldRef}
        onPointerDown={onSquareClick ? handlePointerDown : undefined}
        onPointerMove={onSquareClick ? handlePointerMove : undefined}
        onPointerUp={onSquareClick ? handlePointerUp : undefined}
        onPointerCancel={onSquareClick ? handlePointerCancel : undefined}
        onPointerLeave={onSquareClick ? handlePointerLeave : undefined}
        sx={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          aspectRatio: "1 / 1",
          // Matches the black line and the inlay behind it; a 4px playfield
          // inside a 2px ring showed the ring's corners standing off the board.
          borderRadius: "2px",
          // A dragged piece leaves its cell; without this it'd be clipped at
          // the board edge mid-drag.
          overflow: dragFrom ? "visible" : "hidden",
          boxShadow: GRID_RING,
        }}
      >
        {/* Layer 1 — tiles + coordinate labels */}
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "grid",
            gridTemplateColumns: "repeat(8, 1fr)",
            gridTemplateRows: "repeat(8, 1fr)",
          }}
        >
          {ranks.map((rank) =>
            files.map((file) => {
              // a1 (file 0, rank 0) is a dark square.
              const isLight = (file + rank) % 2 === 1;
              // Image board theme: a randomized tile variant; otherwise CSS gradient.
              const tile = boardTileSrc(boardTheme, isLight ? "white" : "black", tileVariant(file, rank, boardVariants));
              const rotation = tile ? tileRotation(file, rank) : 0;
              // No isSelected here: the selected square is not marked at all — its PIECE is
              // lifted instead, in the piece layer below.
              const isCheck = checkSquare?.file === file && checkSquare?.rank === rank;
              const isHint = (hintMove?.from.file === file && hintMove?.from.rank === rank) || (hintMove?.to.file === file && hintMove?.to.rank === rank);
              const isLastMove = (lastMove?.from.file === file && lastMove?.from.rank === rank) || (lastMove?.to.file === file && lastMove?.to.rank === rank);
              const kind = targetKind.get(`${file},${rank}`);
              const canLift = isDraggable(file, rank);
              const squareKey = `${file},${rank}`;
              const isElixirValid = elixirValidSet.has(squareKey);
              const elixirPickedIdx = elixirPickedIndex.get(squareKey);
              const isElixirPicked = elixirPickedIdx !== undefined;
              // Only on an EMPTY square — a ghost has nothing useful to add
              // where a real piece already stands.
              const elixirGhost = (isElixirValid || isElixirPicked) && !occupiedSquares.has(squareKey) ? elixirGhostByKey.get(squareKey) : undefined;
              return (
                <Box
                  key={`${file},${rank}`}
                  sx={{
                    position: "relative",
                    // Clicks are handled by the playfield's pointer handlers (one
                    // code path for click and drag), so cells only style the cursor.
                    // Pointer only where a click actually does something — a legal
                    // move/capture destination for the current selection, or a
                    // valid elixir target — not the whole board just because
                    // onSquareClick exists. Everything else reads as "default" so
                    // the cursor itself hints at what's clickable.
                    cursor: dragFrom ? "grabbing" : canLift ? "grab" : isElixirValid || kind === "move" || kind === "capture" ? "pointer" : "default",
                    // Suppress the browser's own touch gestures only on squares a
                    // drag can start from, so swipes over the rest of the board
                    // still scroll the page.
                    touchAction: canLift ? "none" : undefined,
                    // Solid color is always the fallback (also the Classic look base).
                    backgroundColor: isLight ? squares.light : squares.dark,
                    // CSS sheen only; image tiles render as a rotated child layer below.
                    backgroundImage: tile ? undefined : isLight ? squares.lightBg : squares.darkBg,
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14)",
                    // Elixir target-picking: every square that isn't a valid pick
                    // and isn't already picked dims, so the eye goes straight to
                    // what's actually clickable.
                    ...(elixirDimming && !isElixirValid && !isElixirPicked ? { filter: ELIXIR_DIM_FILTER } : null),
                    minWidth: 0,
                    minHeight: 0,
                    // Selection no longer draws anything on the square, so there is nothing here
                    // to raise above the neighbouring cells — the lifted piece lives in the piece
                    // layer, which is already above every cell.
                    // Faint grain overlay for the CSS Classic theme only.
                    ...(tile
                      ? {}
                      : {
                          "&::before": {
                            content: '""',
                            position: "absolute",
                            inset: 0,
                            backgroundImage: NOISE,
                            backgroundSize: "120px 120px",
                            opacity: isLight ? 0.05 : 0.08,
                            mixBlendMode: "overlay",
                            pointerEvents: "none",
                          },
                        }),
                  }}
                >
                  {tile && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        inset: 0,
                        backgroundImage: `url(${tile})`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                        // Square tile in a square cell → 90/270° still fills it exactly.
                        transform: `rotate(${rotation}deg)`,
                        pointerEvents: "none",
                      }}
                    />
                  )}
                  {showCoordinates && file === firstFile && (
                    <Box
                      component="span"
                      sx={{
                        position: "absolute",
                        top: 2,
                        left: 3,
                        fontSize: COORD_SIZE,
                        fontWeight: 700,
                        lineHeight: 1,
                        color: TEXT_PRIMARY,
                        textShadow: COORD_SHADOW,
                        zIndex: 2,
                      }}
                    >
                      {rank + 1}
                    </Box>
                  )}
                  {showCoordinates && rank === bottomRank && (
                    <Box
                      component="span"
                      sx={{
                        position: "absolute",
                        bottom: 2,
                        // LEFT, not right: the HP heart badge (hit points phase
                        // 2) sits bottom-right of every square that has one, and
                        // was covering the file letter there on the bottom rank
                        // the instant a game started. Rank numbers (top-left)
                        // never had this conflict and are untouched.
                        left: 3,
                        fontSize: COORD_SIZE,
                        fontWeight: 700,
                        lineHeight: 1,
                        color: TEXT_PRIMARY,
                        textShadow: COORD_SHADOW,
                        zIndex: 2,
                      }}
                    >
                      {FILE_LETTERS[file]}
                    </Box>
                  )}
                  {isLastMove && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        inset: 0,
                        // Flat squares take a bright amber wash. On textured image
                        // tiles amber blends into the sand, so instead darken the
                        // square with a warm radial glow centered under the piece —
                        // darkest at the center, fading to clear at the edges — so
                        // it reads via brightness (independent of hue).
                        ...(tile
                          ? {
                              backgroundImage: "radial-gradient(circle closest-side, rgba(30,18,0,0.56) 0%, rgba(30,18,0,0) 92%)",
                            }
                          : { backgroundColor: "rgba(255,199,64,0.40)" }),
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {isCheck && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        inset: 0,
                        backgroundColor: CHECK_WASH,
                        // The ring rides on the wash's own element rather than a third layer, and is
                        // an INSET SHADOW rather than a border so it cannot shift what the square
                        // contains. Steady, not pulsing: the glow beneath the piece already moves,
                        // and a constant edge is what makes the square legible at a glance —
                        // especially since the king covers most of the wash.
                        boxShadow: `inset 0 0 0 ${checkRing}px ${COLOR_ERROR}`,
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {isCheck && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        left: "50%",
                        bottom: "4%",
                        width: "80%",
                        height: "42%",
                        transform: "translateX(-50%)",
                        borderRadius: "50%",
                        background: CHECK_GLOW,
                        filter: "blur(1px)",
                        pointerEvents: "none",
                        zIndex: 1,
                        animation: `${checkPulse} 1.3s ease-in-out infinite`,
                      }}
                    />
                  )}
                  {elixirGhost && (
                    <Box
                      component="img"
                      aria-hidden
                      src={pieceSrc(theme, elixirGhost.color, elixirGhost.type, pieceTier)}
                      alt=""
                      draggable={false}
                      sx={{
                        position: "absolute",
                        left: "50%",
                        bottom: "8%",
                        transform: "translateX(-50%)",
                        height: "82%",
                        width: "auto",
                        opacity: 0.4,
                        filter: "grayscale(0.5)",
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {isElixirValid && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        left: "50%",
                        bottom: "4%",
                        width: "80%",
                        height: "42%",
                        transform: "translateX(-50%)",
                        borderRadius: "50%",
                        background: ELIXIR_GLOW,
                        filter: "blur(1px)",
                        pointerEvents: "none",
                        zIndex: 1,
                        animation: `${checkPulse} 1.3s ease-in-out infinite`,
                      }}
                    />
                  )}
                  {/* No layer for the selected square: selection is the LIFTED PIECE (see
                      LIFT_TRANSFORM, applied in the piece layer below). */}
                  {isHint && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        inset: 0,
                        // Dual ring, no wash: dark outside, teal inside it. Drawn as one
                        // element's stacked inset shadows rather than two layers — the outer
                        // shadow is the narrower spread, so the teal lands inside it.
                        boxShadow: `inset 0 0 0 ${hintRing}px ${HINT_RING_DARK}, inset 0 0 0 ${hintRing * 2}px ${ACCENT_DECOR}`,
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {kind === "move" && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        top: "50%",
                        left: "50%",
                        width: "26%",
                        height: "26%",
                        transform: "translate(-50%, -50%)",
                        borderRadius: "50%",
                        // Borderless; the fill adapts to the square instead. See MOVE_DOT_LIGHT.
                        backgroundColor: isLight ? MOVE_DOT_LIGHT : MOVE_DOT_DARK,
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {kind === "capture" && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        top: "50%",
                        left: "50%",
                        width: `${CAPTURE_GLOW_SIZE_PCT}%`,
                        height: `${CAPTURE_GLOW_SIZE_PCT}%`,
                        transform: "translate(-50%, -50%)",
                        borderRadius: "50%",
                        backgroundImage: CAPTURE_GLOW,
                        pointerEvents: "none",
                        // Behind the piece: cells are below the piece layer, so this needs no
                        // special handling — which is the whole point of backlighting.
                        zIndex: 1,
                      }}
                    />
                  )}
                </Box>
              );
            }),
          )}
        </Box>

        {/* Layer 2 — organic seams (dark crease) then decals, above tiles/below pieces */}
        {boardTheme.seams && <BoardSeams />}
        {decals.length > 0 && <BoardDecals decals={decals} />}

        {/* Layer 2.5 — full-square Board Effect overlay art (e.g. Poison's
            puddle), above tiles/seams but BELOW the pieces (zIndex 2, same
            band as the decals above) so a piece standing on the square stays
            legible on top of it. Scaled up from the square's own box rather
            than laid out separately, so it overflows symmetrically into
            neighboring squares the same way the source art's own wispy edges
            already bleed past a hard boundary — see boardEffectOverlaySrc's
            doc. Only effects with their own art use this layer; the rest
            still fall back to Layer 5's corner badge below. */}
        {boardEffectsByKey.size > 0 && (
          <Box sx={{ position: "absolute", inset: 0, zIndex: 2, pointerEvents: "none" }}>
            {Array.from(boardEffectsByKey.entries()).flatMap(([key, effects]) => {
              const [file, rank] = key.split(",").map(Number);
              const screenCol = orientation === "white" ? file : 7 - file;
              const screenRow = orientation === "white" ? 7 - rank : rank;
              return effects.flatMap((e) => {
                const src = boardEffectOverlaySrc(e.code);
                if (!src) return [];
                return [
                  <Box
                    key={`${key}-${e.code}`}
                    aria-hidden
                    component="img"
                    src={src}
                    alt=""
                    draggable={false}
                    sx={{
                      position: "absolute",
                      left: `${screenCol * 12.5}%`,
                      top: `${screenRow * 12.5}%`,
                      width: "12.5%",
                      height: "12.5%",
                      transform: "scale(1.28)",
                      transformOrigin: "center",
                      objectFit: "contain",
                      display: "block",
                    }}
                  />,
                ];
              });
            })}
          </Box>
        )}

        {/* Drop target ring — follows the pointer during a drag (hidden otherwise).
            Above the tiles, below the pieces. */}
        {onSquareClick && (
          <Box
            ref={hoverRingRef}
            aria-hidden
            sx={{
              position: "absolute",
              left: 0,
              top: 0,
              width: "12.5%",
              height: "12.5%",
              opacity: 0,
              zIndex: 2,
              pointerEvents: "none",
              // Real value is set imperatively in placeHoverRing (gold for a move,
              // red for a capture) — this is just a default before the first drag.
              boxShadow: DROP_RING_MOVE,
              transition: "opacity 0.1s ease",
            }}
          />
        )}

        {/* Layer 3 — pieces (above the selection highlight, which can lift a cell to z-index 2).
            Each piece is an absolutely-positioned slot keyed by its stable id, so moving a piece
            just changes its left/top and CSS transitions it across the board. */}
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            zIndex: 3,
            pointerEvents: "none",
          }}
        >
          {pieceList.map((piece) => {
            // Board coords → screen slot (depends on orientation).
            const screenCol = orientation === "white" ? piece.file : 7 - piece.file;
            const screenRow = orientation === "white" ? 7 - piece.rank : piece.rank;
            const isDragging = dragFrom?.file === piece.file && dragFrom?.rank === piece.rank;
            // Selection is drawn HERE rather than on the square — see LIFT_TRANSFORM. A piece
            // being dragged is already lifted by the drag itself, so it is excluded: stacking
            // both would scale the piece under the pointer.
            const isLifted = !isDragging && selectedSquare?.file === piece.file && selectedSquare?.rank === piece.rank;
            // A dropped piece awaiting its position update. The offset is held
            // only while the piece is still recorded at the origin: the moment
            // the position moves it, this goes false in the same commit that
            // moves the slot, so the two cancel and nothing visibly shifts.
            const isPinned = pinnedDrop != null && piece.id === pinnedDrop.pieceId;
            const holdAtDrop = isPinned && piece.file === pinnedDrop.from.file && piece.rank === pinnedDrop.from.rank;
            // Slots are exactly one square wide, so a whole-square offset is a
            // plain 100%-per-square translate — no pixel math, resize-proof.
            const dropShift = holdAtDrop
              ? {
                  x: (orientation === "white" ? 1 : -1) * (pinnedDrop.to.file - pinnedDrop.from.file),
                  y: (orientation === "white" ? -1 : 1) * (pinnedDrop.to.rank - pinnedDrop.from.rank),
                }
              : null;
            // Dims the piece (art + HP badge together, as one slot) exactly like
            // its square dims below — see elixirDimming above.
            const pieceElixirKey = `${piece.file},${piece.rank}`;
            const pieceElixirDim = elixirDimming && !elixirValidSet.has(pieceElixirKey) && !elixirPickedIndex.has(pieceElixirKey);
            return (
              <Box
                key={piece.id ?? `${piece.file},${piece.rank}`}
                // Marker the drag handlers use to find this slot and transform it
                // directly, instead of re-rendering the board on every pointer move.
                data-drag-slot={`${piece.file},${piece.rank}`}
                sx={{
                  position: "absolute",
                  left: `${screenCol * 12.5}%`,
                  top: `${screenRow * 12.5}%`,
                  width: "12.5%",
                  height: "12.5%",
                  // The lifted piece must track the pointer with no easing, and
                  // sit above every other piece it passes over. A pinned piece
                  // keeps easing off too: the slide it would otherwise animate
                  // is the origin→destination hop the pin exists to hide.
                  transition: isDragging || isPinned ? "none" : `left ${SLIDE_MS}ms ease, top ${SLIDE_MS}ms ease`,
                  ...(dropShift && {
                    transform: `translate(${dropShift.x * 100}%, ${dropShift.y * 100}%)`,
                  }),
                  ...(isDragging && {
                    filter: "drop-shadow(0 10px 10px rgba(0,0,0,0.45))",
                  }),
                  ...(pieceElixirDim && { filter: ELIXIR_DIM_FILTER }),
                  ...((isDragging || holdAtDrop) && { zIndex: 1 }),
                }}
              >
                <Box
                  component="img"
                  src={pieceSrc(theme, piece.color, piece.type, pieceTier)}
                  alt={`${piece.color} ${piece.type}`}
                  draggable={false}
                  sx={{
                    position: "absolute",
                    ...(theme.squareCanvas
                      ? {
                          // Pre-proportioned square sprites: fill the cell,
                          // centered. Relative piece sizes are baked into the
                          // art, so the per-type ratios don't apply.
                          inset: 0,
                          margin: "auto",
                          width: `${SQUARE_CANVAS_FILL_PCT}%`,
                          height: `${SQUARE_CANVAS_FILL_PCT}%`,
                          objectFit: "contain",
                        }
                      : {
                          // Tall art bled to the canvas edges: size by the
                          // king-relative ratios and stand it on the square.
                          bottom: "10%",
                          left: "50%",
                          // The lift composes with the centering translate this art needs —
                          // replacing it outright would shift the piece half a square right.
                          transform: isLifted ? `translateX(-50%) ${LIFT_TRANSFORM}` : "translateX(-50%)",
                          height: `${(pieceHeightRatio(theme, piece.type) * KING_HEIGHT_PCT).toFixed(1)}%`,
                          width: "auto",
                        }),
                    // Square-canvas sets have no centering transform to preserve, so the lift
                    // stands alone. Applied on the IMG rather than on the slot, which the drag
                    // handlers transform directly. Always a real value (never absent) for the
                    // same reason as the HP badge below — toggling the property's presence
                    // thrashes this image's GPU compositing layer on every select/deselect.
                    ...(theme.squareCanvas && {
                      transform: isLifted ? LIFT_TRANSFORM : "scale(1)",
                    }),
                    // Only the lifted piece gets a filter. `filter` forces WebKit to
                    // promote its element to its own GPU compositing layer for as
                    // long as the filter is present — applying PIECE_SHADOW to every
                    // piece unconditionally meant every piece on the board was
                    // layer-promoted at all times, which is exactly the condition
                    // under which Safari's composited-layer backing-store-scale bug
                    // shows up (grainy after a reflow elsewhere on the page, e.g. a
                    // move updating the move list/captured tray — clears on a real
                    // relayout like a window resize). Dropping the idle ambient
                    // shadow trades a subtle static polish detail for far fewer
                    // persistently-promoted layers.
                    filter: isLifted ? LIFT_SHADOW : "none",
                    transition: "transform 0.13s ease, filter 0.13s ease",
                    // Exhausted on its last attack: flash + buckle, overriding the
                    // static transform/filter above for the animation's duration.
                    ...(piece.dying && {
                      animation: `${dyingFlash} 0.45s ease-out, ${
                        theme.squareCanvas ? dyingCollapseSquareCanvas : dyingCollapseStanding
                      } 0.55s 0.12s ease-in forwards`,
                    }),
                  }}
                />
                {piece.currentHp != null &&
                  piece.maxHp != null &&
                  (() => {
                    const heartSrc = hpHeartSrc(piece.maxHp, piece.currentHp, heartSize);
                    if (!heartSrc) return null;
                    const isKingInDanger = !piece.dying && piece.type === "king" && piece.currentHp === 1;
                    return (
                      <Box
                        aria-hidden
                        sx={{
                          position: "absolute",
                          bottom: "2%",
                          right: "2%",
                          width: `${HP_BADGE_PCT}%`,
                          height: `${HP_BADGE_PCT}%`,
                          zIndex: isLifted ? 2 : 1,
                          transform: isLifted ? `scale(${LIFT_SCALE})` : "scale(1)",
                          transition: "transform 0.13s ease",
                        }}
                      >
                        {isKingInDanger && (
                          <Box
                            aria-hidden
                            sx={{
                              position: "absolute",
                              inset: "-40%",
                              borderRadius: "50%",
                              background: `radial-gradient(circle, ${COLOR_ERROR}cc 0%, ${COLOR_ERROR}00 70%)`,
                              animation: `${hpDangerPulse} 1.1s ease-in-out infinite`,
                            }}
                          />
                        )}
                        {piece.dying ? (
                          HEART_BURST_SHARDS.map((shard, i) => (
                            <Box
                              key={i}
                              component="img"
                              src={heartSrc}
                              alt=""
                              draggable={false}
                              sx={{
                                position: "absolute",
                                inset: 0,
                                width: "100%",
                                height: "100%",
                                objectFit: "contain",
                                clipPath: shard.clipPath,
                                animation: `${heartShatterFly} 0.6s ${shard.delay}s ease-out forwards`,
                                "--dx": shard.dx,
                                "--dy": shard.dy,
                                "--rot": shard.rot,
                              }}
                            />
                          ))
                        ) : (
                          <Box
                            component="img"
                            src={heartSrc}
                            alt={`${piece.currentHp}/${piece.maxHp} HP`}
                            draggable={false}
                            sx={{
                              position: "relative",
                              width: "100%",
                              height: "100%",
                              objectFit: "contain",
                              // No static filter — see the matching comment on the
                              // piece <img> above. This one was unconditional on
                              // EVERY heart badge on the board, all the time.
                            }}
                          />
                        )}
                      </Box>
                    );
                  })()}
                {piece.enchantments != null && piece.enchantments.length > 0 && (
                  <Box
                    className="enchant-hover-zone"
                    sx={{
                      position: "absolute",
                      top: "2%",
                      right: "2%",
                      // Re-enables pointer events for just this small corner —
                      // the whole piece layer is pointer-events:none (clicks
                      // route through the playfield's own hit-testing instead),
                      // so :hover needs a deliberate exception here to fire at
                      // all. Small enough that it landing on a badge instead of
                      // the square underneath is a rare, low-cost miss.
                      pointerEvents: "auto",
                      cursor: "default",
                      zIndex: isLifted ? 2 : 1,
                      "&:hover .enchant-hover-pill": { opacity: 1 },
                    }}
                  >
                    {/* Hover: names what's active — the corner badges alone
                        (icon + turns-remaining dot) aren't self-explanatory. */}
                    <Box
                      className="enchant-hover-pill"
                      aria-hidden
                      sx={{
                        position: "absolute",
                        bottom: "100%",
                        right: 0,
                        marginBottom: "6px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        whiteSpace: "nowrap",
                        background: SURFACE_900,
                        border: `1px solid ${SURFACE_BORDER}`,
                        borderRadius: "999px",
                        boxShadow: "0 6px 16px rgba(0,0,0,.5)",
                        padding: "3px 9px",
                        opacity: 0,
                        pointerEvents: "none",
                        transition: "opacity 0.13s ease",
                        zIndex: 25,
                      }}
                    >
                      {piece.enchantments.map((e) => (
                        <Box
                          key={e.code}
                          sx={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "3px",
                            fontSize: 11,
                            color: TEXT_SECONDARY,
                          }}
                        >
                          {elixirIconSrc(e.code) && (
                            <Box
                              component="img"
                              src={elixirIconSrc(e.code)}
                              alt=""
                              sx={{
                                width: 14,
                                height: 14,
                                objectFit: "contain",
                              }}
                            />
                          )}
                          {ENCHANT_LABEL[e.code] ?? e.code}
                          {e.turnsRemaining != null ? ` ${e.turnsRemaining}` : ""}
                        </Box>
                      ))}
                    </Box>
                    <Box
                      aria-hidden
                      sx={{
                        display: "flex",
                        flexDirection: "row-reverse",
                        gap: `${Math.max(1, Math.round(enchantBadgePx * 0.15))}px`,
                      }}
                    >
                      {piece.enchantments.map((e) => {
                        const src = elixirIconSrc(e.code);
                        if (!src) return null;
                        return (
                          <Box
                            key={e.code}
                            sx={{
                              position: "relative",
                              width: enchantBadgePx,
                              height: enchantBadgePx,
                              flex: "0 0 auto",
                            }}
                          >
                            <Box
                              component="img"
                              src={src}
                              alt=""
                              draggable={false}
                              sx={{
                                width: "100%",
                                height: "100%",
                                objectFit: "contain",
                                display: "block",
                                filter: "drop-shadow(0 1px 2px rgba(0,0,0,.65))",
                              }}
                            />
                            {/* Ward/Immunity's turns-remaining clock — omitted for
                              Sword/Shield/Vengeance, which wait for a trigger
                              rather than counting down. */}
                            {e.turnsRemaining != null && (
                              <Box
                                sx={{
                                  position: "absolute",
                                  bottom: -enchantBadgePx * 0.12,
                                  right: -enchantBadgePx * 0.12,
                                  width: enchantBadgePx * 0.5,
                                  height: enchantBadgePx * 0.5,
                                  minWidth: 11,
                                  minHeight: 11,
                                  borderRadius: "50%",
                                  background: ELIXIR.fill,
                                  color: "#fff",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  fontSize: Math.max(8, enchantBadgePx * 0.42),
                                  fontWeight: 700,
                                  lineHeight: 1,
                                  boxShadow: "0 0 4px rgba(0,0,0,.6)",
                                }}
                              >
                                {e.turnsRemaining}
                              </Box>
                            )}
                          </Box>
                        );
                      })}
                    </Box>
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>

        {/* Layer 4 — elixir picked-target markers, ABOVE the pieces (zIndex 4).
            Square-driven rather than piece-driven, unlike the valid-glow above:
            Revive's target is an EMPTY square (an exhausted piece's home), so
            this can't assume a piece is standing there. A steady ring (not
            pulsing — it's already locked in) plus a pick-order badge, so a
            2-target item like Transfusion reads unambiguously as "1st, 2nd". */}
        {elixirTargeting && elixirTargeting.pickedSquares.length > 0 && (
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              zIndex: 4,
              pointerEvents: "none",
            }}
          >
            {elixirTargeting.pickedSquares.map((sq, i) => {
              const screenCol = orientation === "white" ? sq.file : 7 - sq.file;
              const screenRow = orientation === "white" ? 7 - sq.rank : sq.rank;
              return (
                <Box
                  key={`${sq.file},${sq.rank}`}
                  aria-hidden
                  sx={{
                    position: "absolute",
                    left: `${screenCol * 12.5}%`,
                    top: `${screenRow * 12.5}%`,
                    width: "12.5%",
                    height: "12.5%",
                  }}
                >
                  <Box
                    sx={{
                      position: "absolute",
                      left: "50%",
                      bottom: "4%",
                      width: "84%",
                      height: "84%",
                      transform: "translateX(-50%)",
                      borderRadius: "50%",
                      boxShadow: `0 0 0 2px ${ELIXIR.fill}, 0 0 14px 2px ${ELIXIR.fill}b3`,
                    }}
                  />
                  <Box
                    sx={{
                      position: "absolute",
                      top: -elixirBadgePx * 0.3,
                      right: -elixirBadgePx * 0.15,
                      width: elixirBadgePx,
                      height: elixirBadgePx,
                      borderRadius: "50%",
                      background: ELIXIR.fill,
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: elixirBadgePx * 0.55,
                      fontWeight: 700,
                      boxShadow: "0 0 6px rgba(0,0,0,.5)",
                    }}
                  >
                    {i + 1}
                  </Box>
                </Box>
              );
            })}
          </Box>
        )}

        {/* Layer 5 — active Board Effects (elixir phase 2), ABOVE the pieces
            (zIndex 5) so they stay visible even once a piece stands on them —
            see BOARD_EFFECT_BADGE_PCT's own comment for why bottom-left and
            why this can't just live in Layer 1 with the check/hint washes. */}
        {boardEffectsByKey.size > 0 && (
          <Box sx={{ position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none" }}>
            {Array.from(boardEffectsByKey.entries()).map(([key, effects]) => {
              const [file, rank] = key.split(",").map(Number);
              const screenCol = orientation === "white" ? file : 7 - file;
              const screenRow = orientation === "white" ? 7 - rank : rank;
              return (
                <Box
                  key={key}
                  aria-hidden
                  sx={{
                    position: "absolute",
                    left: `${screenCol * 12.5}%`,
                    top: `${screenRow * 12.5}%`,
                    width: "12.5%",
                    height: "12.5%",
                  }}
                >
                  <Box
                    sx={{
                      position: "absolute",
                      bottom: "2%",
                      left: "2%",
                      display: "flex",
                      flexDirection: "column",
                      gap: `${Math.max(1, Math.round(boardEffectBadgePx * 0.15))}px`,
                    }}
                  >
                    {effects.map((e) => {
                      // The icon itself is already shown via its own
                      // full-square art in Layer 2.5 — only the turns-left
                      // counter still needs a home, as a standalone badge
                      // (no icon box to nest inside anymore).
                      if (boardEffectOverlaySrc(e.code)) {
                        if (e.turnsRemaining == null) return null;
                        return (
                          <Box
                            key={e.code}
                            sx={{
                              width: boardEffectBadgePx * 0.56,
                              height: boardEffectBadgePx * 0.56,
                              minWidth: 15,
                              minHeight: 15,
                              borderRadius: "50%",
                              background: ELIXIR.fill,
                              color: "#fff",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: Math.max(9, boardEffectBadgePx * 0.34),
                              fontWeight: 700,
                              lineHeight: 1,
                              boxShadow: "0 0 4px rgba(0,0,0,.6)",
                            }}
                          >
                            {e.turnsRemaining}
                          </Box>
                        );
                      }
                      const src = elixirIconSrc(e.code);
                      if (!src) return null;
                      return (
                        <Box
                          key={e.code}
                          sx={{
                            position: "relative",
                            width: boardEffectBadgePx,
                            height: boardEffectBadgePx,
                          }}
                        >
                          <Box
                            component="img"
                            src={src}
                            alt=""
                            draggable={false}
                            sx={{
                              width: "100%",
                              height: "100%",
                              objectFit: "contain",
                              display: "block",
                              filter: "drop-shadow(0 1px 2px rgba(0,0,0,.65))",
                            }}
                          />
                          {e.turnsRemaining != null && (
                            <Box
                              sx={{
                                position: "absolute",
                                bottom: -boardEffectBadgePx * 0.12,
                                right: -boardEffectBadgePx * 0.12,
                                width: boardEffectBadgePx * 0.5,
                                height: boardEffectBadgePx * 0.5,
                                minWidth: 11,
                                minHeight: 11,
                                borderRadius: "50%",
                                background: ELIXIR.fill,
                                color: "#fff",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: Math.max(8, boardEffectBadgePx * 0.42),
                                fontWeight: 700,
                                lineHeight: 1,
                                boxShadow: "0 0 4px rgba(0,0,0,.6)",
                              }}
                            >
                              {e.turnsRemaining}
                            </Box>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
              );
            })}
          </Box>
        )}

        {/* Suggestion arrows — below the pieces (zIndex 2) so pieces sit on top.
            viewBox is 0..8 in board squares; centers sit at (col+0.5, row+0.5). */}
        {arrows.length > 0 && (
          <Box
            component="svg"
            viewBox="0 0 8 8"
            preserveAspectRatio="xMidYMid meet"
            aria-hidden
            sx={{
              position: "absolute",
              inset: 0,
              zIndex: 2,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
            }}
          >
            {(() => {
              const matches = (a: BoardArrow) =>
                hintMove != null &&
                a.from.file === hintMove.from.file &&
                a.from.rank === hintMove.from.rank &&
                a.to.file === hintMove.to.file &&
                a.to.rank === hintMove.to.rank;
              const anyHover = arrows.some(matches);
              return arrows.map((a) => {
                const fCol = orientation === "white" ? a.from.file : 7 - a.from.file;
                const fRow = orientation === "white" ? 7 - a.from.rank : a.from.rank;
                const tCol = orientation === "white" ? a.to.file : 7 - a.to.file;
                const tRow = orientation === "white" ? 7 - a.to.rank : a.to.rank;
                const x1 = fCol + 0.5;
                const y1 = fRow + 0.5;
                const x2 = tCol + 0.5;
                const y2 = tRow + 0.5;
                const len = Math.hypot(x2 - x1, y2 - y1) || 1;
                const ux = (x2 - x1) / len;
                const uy = (y2 - y1) / len;
                const nx = -uy;
                const ny = ux;
                const headLen = 0.48;
                const headHalf = 0.28;
                const sx0 = x1; // origin square center
                const sy0 = y1;
                const tipX = x2; // destination square center
                const tipY = y2;
                const baseX = tipX - ux * headLen;
                const baseY = tipY - uy * headLen;
                // Rank badge sits at the arrow's midpoint (clear of both pieces).
                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;
                const isHover = matches(a);
                const opacity = anyHover ? (isHover ? 1 : 0.28) : 0.7;
                return (
                  <g key={`${a.from.file},${a.from.rank}-${a.to.file},${a.to.rank}`} opacity={opacity}>
                    <line x1={sx0} y1={sy0} x2={baseX} y2={baseY} stroke={a.color} strokeWidth={isHover ? 0.3 : 0.25} strokeLinecap="round" />
                    <polygon
                      points={`${tipX},${tipY} ${baseX + nx * headHalf},${baseY + ny * headHalf} ${baseX - nx * headHalf},${baseY - ny * headHalf}`}
                      fill={a.color}
                    />
                    <circle cx={midX} cy={midY} r={0.26} fill={a.color} stroke="rgba(0,0,0,0.4)" strokeWidth={0.03} />
                    <text x={midX} y={midY} fill="#fff" fontSize={0.32} fontWeight={700} textAnchor="middle" dominantBaseline="central">
                      {a.rank}
                    </text>
                  </g>
                );
              });
            })()}
          </Box>
        )}
      </Box>
    </Box>
  );
}
