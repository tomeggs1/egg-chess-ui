// Resolves an elixir item's icon, glob-based like pieceAssets.ts/hpHearts.ts —
// drop a new {kebab-code}.webp into assets/images/elixir-items/ (see
// scripts/slice-elixir-icons.py) and it's available immediately.
//
// Not every item has art yet (only Restoration's 5, as of this writing) —
// elixirIconSrc() returns undefined for the rest, and callers fall back to
// text-only.

const files = import.meta.glob("../assets/images/elixir-items/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;

const byKey: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.webp$/, "");
  byKey[name] = url;
}

/** URL for an elixir item's icon, or undefined if no art exists for it yet. */
export function elixirIconSrc(itemCode: string): string | undefined {
  return byKey[itemCode.toLowerCase().replace(/_/g, "-")];
}
