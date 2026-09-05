// Resolves per-piece HP heart icons to build-optimized URLs, mirroring
// pieceAssets.ts's glob-based approach: drop a new hp{max}-{current}-{sm|lg}.png
// into assets/images/hp-hearts/ and it's available immediately, no registry to update.

const files = import.meta.glob("../assets/images/hp-hearts/*.png", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;

const byKey: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.png$/, "");
  byKey[name] = url;
}

export type HeartSize = "sm" | "lg";

/** URL for a piece's HP heart icon, or undefined if no art exists for this max/current/size. */
export function hpHeartSrc(maxHp: number, currentHp: number, size: HeartSize): string | undefined {
  return byKey[`hp${maxHp}-${currentHp}-${size}`];
}
