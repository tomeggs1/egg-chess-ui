// Painted headers for the three HP Chess Tutorial chapters.
//
// Wired up by FILENAME rather than an import per chapter, the same way the
// Academy's position diagrams are: drop `<pillarKey>.webp` into
// assets/images/hp-chapters and it appears, with no code change here. See that
// folder's README for the format.
//
// A chapter with no painting renders a plain styled header instead. That is the
// normal state until the art is drawn, and it is deliberately a graceful
// fallback rather than a broken image — the course page shipped and worked for
// weeks before any of this existed.

/** Painting per pillar key, resolved at build time. */
const PAINTINGS: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<{ default: string }>("../assets/images/hp-chapters/*.webp", { eager: true }),
  )
    .map(([path, mod]) => [path.replace(/^.*\/(.+)\.webp$/, "$1"), mod.default] as const)
    // Banners live in the same folder and are matched by the same glob; they
    // are split out below rather than given a folder of their own.
    .filter(([name]) => !name.endsWith("-banner")),
);

const BANNERS: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<{ default: string }>("../assets/images/hp-chapters/*-banner.webp", { eager: true }),
  ).map(([path, mod]) => [path.replace(/^.*\/(.+)-banner\.webp$/, "$1"), mod.default] as const),
);

/**
 * How far up to shift a banner so its hanging ROD lands on the header's top
 * border, as a percentage of the banner's own height.
 *
 * PER PAINTING, not shared — it is a property of where each banner draws its
 * rod. The Academy learned this the hard way: with one shared value the Opening
 * Hall's rod was clipped off above the card edge entirely, leaving cloth
 * hanging from nothing.
 *
 * Expressed as a percentage and applied through `transform`, never `top`: a
 * pixel value only lines up at one width, and `top: -N%` resolves against the
 * PARENT's height rather than the banner's own.
 *
 * Measure from the alpha channel — the row where the silhouette first reaches
 * near-full width is the rod. Default until then.
 */
const ROD_OFFSET: Record<string, string> = {};

const DEFAULT_ROD_OFFSET = "30%";

export interface HpChapterArt {
  painting: string;
  banner?: string;
  rodOffset: string;
}

/** A chapter's art, or undefined while it has none — the caller falls back. */
export function hpChapterArt(pillarKey: string): HpChapterArt | undefined {
  const painting = PAINTINGS[pillarKey];
  if (!painting) {
    return undefined;
  }
  return {
    painting,
    banner: BANNERS[pillarKey],
    rodOffset: ROD_OFFSET[pillarKey] ?? DEFAULT_ROD_OFFSET,
  };
}
