// Full-square art for a Board Effect's own square (e.g. Poison's green puddle),
// glob-based like elixirIcons.ts/pieceAssets.ts — drop a new {kebab-code}.webp
// into assets/images/board-effect-overlays/ and it's available immediately.
//
// Distinct from elixirIconSrc: that resolves the small Elixir Shop item icon
// (and the old bottom-left corner badge); this is the big image meant to cover
// the whole square once the effect is active on the board. Not every Board
// Effect has one yet — boardEffectOverlaySrc() returns undefined for the rest,
// and callers fall back to the corner-badge treatment.

const files = import.meta.glob("../assets/images/board-effect-overlays/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;

const byKey: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.webp$/, "");
  byKey[name] = url;
}

/** URL for a Board Effect's full-square overlay art, or undefined if none exists yet. */
export function boardEffectOverlaySrc(code: string): string | undefined {
  return byKey[code.toLowerCase().replace(/_/g, "-")];
}
