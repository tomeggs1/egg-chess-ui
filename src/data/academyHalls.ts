// The three Academy halls. Shared by the dashboard's "Choose your path" cards and
// the hall page itself, so a name, count or painting is defined exactly once.

import type { AcademyPhase } from "../api/academy";
import OpeningHallArt from "../assets/images/opening-hall-background.webp";
import MiddlegameGroundsArt from "../assets/images/middlegame-grounds-background.webp";
import EndgameChamberArt from "../assets/images/endgame-chamber-background.webp";
import OpeningHallBanner from "../assets/images/opening-hall-banner.webp";
import MiddlegameGroundsBanner from "../assets/images/middlegame-grounds-banner.webp";
import EndgameChamberBanner from "../assets/images/endgame-chamber-banner.webp";

/**
 * URL segment for a hall. Lowercased phase — kept as an explicit field rather than
 * computed at each call site so the route and the config can't disagree, and so a
 * future rename of the segment doesn't have to touch the phase enum.
 */
export type HallSlug = "opening" | "middlegame" | "endgame";

/**
 * Where a training session lives.
 *
 * A sibling of the halls rather than nested under one ("…/opening/session"), because a
 * session is not a place in a hall — the server holds exactly one per player and the view
 * fetches it by identity, not by phase. A nested path would carry a phase the page then
 * has to ignore, and would let two URLs describe the same session.
 *
 * It also sits at the same depth as `:phase`, so it MUST stay a static segment: React
 * Router ranks static above dynamic, which is what keeps `hallForSlug("session")` from
 * ever being asked.
 */
export const ACADEMY_PATH = "/puzzles/academy";
export const ACADEMY_SESSION_PATH = `${ACADEMY_PATH}/session`;

export interface AcademyHall {
  phase: AcademyPhase;
  slug: HallSlug;
  name: string;
  /** Themes in this hall. Matches the server's count; used before the API loads. */
  themeCount: number;
  /**
   * One-line pitch, shown under the hall's name in its header.
   *
   * NOTE: only the Opening Hall's line is final copy. The other two are drafts
   * written to match its shape ("Do this. Then do that and gain the payoff.") so all
   * three halls read alike — replace them.
   */
  subtitle: string;
  /** Full-bleed painting, composed for a portrait card: scene top, dark fade below. */
  art: string;
  /** Heraldic banner overlaid on the card, carrying the hall's colour identity. */
  banner: string;
  /**
   * How far up to shift the banner so its hanging ROD lands on the card's top
   * border, as a percentage of the banner's own height.
   *
   * Per hall, not shared: it is a property of where the rod was drawn in each
   * painting, and they differ. Measured from the alpha channel — the row where the
   * silhouette first reaches near-full width is the rod. With one shared value the
   * Opening Hall's rod was clipped off above the card edge entirely, leaving cloth
   * hanging from nothing.
   *
   * RE-MEASURE after reprocessing a banner. These are percentages of the image
   * height, so trimming the transparent margin (webp-art --trim) moves them.
   */
  rodOffset: string;
  color: string;
}

/**
 * Separates a hung banner from whatever is behind it, and sells it as an object in
 * front of the wall rather than printed on it. Shared by the dashboard cards and
 * the hall header so both hang a banner the same way.
 *
 * `drop-shadow`, NOT `box-shadow`. box-shadow follows the element's RECTANGLE, so
 * on a cut-out banner it paints a hard-edged box over the art behind it;
 * drop-shadow follows the alpha channel, so it traces the rod's finials and the
 * pennant's notched hem. Offset straight down, because light comes from above in
 * all three paintings.
 *
 * It earns its place most in the Endgame Chamber: measured, the art directly behind
 * the banner and the banner's own edge differ by only 25 luminance there (dark
 * purple on a dim candle-lit hall) against ~60 for the other two. A glow was tried
 * instead and rejected — it vanished against the middlegame's bright sky and read
 * as a lamp switched on behind the cloth on the endgame's.
 */
export const BANNER_SHADOW = "drop-shadow(0 4px 10px rgba(0, 0, 0, 0.75))";

/** In the order a game is played. */
export const HALLS: readonly AcademyHall[] = [
  {
    phase: "OPENING",
    slug: "opening",
    name: "Opening Hall",
    themeCount: 28,
    subtitle: "Master the foundations. Build strong openings and seize the advantage from the very beginning.",
    art: OpeningHallArt,
    banner: OpeningHallBanner,
    rodOffset: "7.2%",
    color: "#b3da6a",
  },
  {
    phase: "MIDDLEGAME",
    slug: "middlegame",
    name: "Middlegame Grounds",
    themeCount: 18,
    subtitle: "Sharpen your vision. Find the tactics that turn a balanced position into a winning one.",
    art: MiddlegameGroundsArt,
    banner: MiddlegameGroundsBanner,
    rodOffset: "9.3%",
    color: "#7eb9d3",
  },
  {
    phase: "ENDGAME",
    slug: "endgame",
    name: "Endgame Chamber",
    themeCount: 9,
    subtitle: "Convert with precision. Master the technique that turns a small edge into a finished game.",
    art: EndgameChamberArt,
    banner: EndgameChamberBanner,
    rodOffset: "9.5%",
    color: "#a96db6",
  },
];

/**
 * The hall a phase belongs to.
 *
 * The session view has the phase and needs the hall: a session knows which phase it was
 * drawn from, but nothing about the URL it was started from — the player may have
 * refreshed, or followed the resume banner from the dashboard. So the trail back is
 * DERIVED from the session rather than remembered.
 */
export function hallForPhase(phase: AcademyPhase | undefined): AcademyHall | undefined {
  return HALLS.find((h) => h.phase === phase);
}

/** The hall for a URL segment, or undefined — callers redirect on undefined. */
export function hallForSlug(slug: string | undefined): AcademyHall | undefined {
  return HALLS.find((h) => h.slug === slug);
}

/**
 * "Opening Hall" -> "Enter Hall", "Middlegame Grounds" -> "Enter Grounds".
 *
 * Derived from the hall's own name rather than stored per hall, so a rename can't
 * leave the button saying something else. Exactly mechanical for all three; add an
 * explicit field if the copy ever needs to stop matching the name.
 */
export function enterLabel(name: string): string {
  const words = name.trim().split(/\s+/);
  return `Enter ${words[words.length - 1]}`;
}

/**
 * Shelf headings come from `groupKey` ALONE, which only openings have — the other
 * two halls render as one flat grid.
 *
 * Endgame themes do carry a MATERIAL/CONCEPT `kind`, and an earlier draft shelved
 * by `groupKey ?? kind` so that split would show. It is deliberately not used:
 * the distinction is an internal one about how a theme resolves to puzzles, not
 * something a player needs to navigate 9 items by.
 */
export const SHELF_LABELS: Readonly<Record<string, string>> = {
  OPEN: "Open Games",
  SEMI_OPEN: "Semi-Open",
  CLOSED: "Closed",
  FLANK: "Flank & Other",
};
