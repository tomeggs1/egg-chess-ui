// Resolves per-piece HP heart icons to build-optimized URLs, mirroring
// pieceAssets.ts's glob-based approach: drop a new hp{max}-{current}-{tier}.webp
// into assets/images/hp-hearts/ and it's available immediately, no registry to update.
//
// .webp only, NOT the original .png files that are still sitting in that
// folder — those are scripts/downscale-hp-hearts-tiers.py's own source
// material (the highest-res "lg" art it derives the real tiers from), kept
// for regeneration, not for the app to read. Globbing both would collide on
// the same key ("hp3-0-lg" from both the old .png and the new .webp).
const files = import.meta.glob("../assets/images/hp-hearts/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;

const byKey: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.webp$/, "");
  byKey[name] = url;
}

export type HeartSize = "xxs" | "xs" | "sm" | "lg";

/** URL for a piece's HP heart icon, or undefined if no art exists for this max/current/size. */
export function hpHeartSrc(maxHp: number, currentHp: number, size: HeartSize): string | undefined {
  return byKey[`hp${maxHp}-${currentHp}-${size}`];
}
