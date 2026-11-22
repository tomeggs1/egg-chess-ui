# HP Chess Tutorial chapter art

The painted header at the top of each chapter column on `/learn/hp-tutorial`.

## Adding one

Drop `<pillar-key>.webp` (the painting) and optionally `<pillar-key>-banner.webp`
(the heraldic banner) here. **No code change is needed**: `src/data/hpChapterArt.ts`
resolves these by filename via `import.meta.glob`, so Vite picks up, hashes and emits
each one like any other asset import.

The three keys come from `HP_PUZZLE_PILLARS` in `src/data/hpPuzzleThemes.ts`:

```
hp_mechanics.webp          hp_mechanics-banner.webp
elixir_mechanics.webp      elixir_mechanics-banner.webp
hybrid_tactics.webp        hybrid_tactics-banner.webp
```

A chapter with no painting falls back to a plain styled header — the same one the
page used before any art existed. That is the normal state until the art lands, and
it is deliberately not a broken image.

Only `.webp` is picked up. Keep the `.png` here as the lossless source; it is NOT
matched, so it never ships alongside the compressed file. (Same rule as
`academy-positions/` — see that README for why.)

## Format

**Painting: ~5:2 landscape**, e.g. 1000x400. This is NOT the Academy's `1058x1487`
portrait: these are column headers roughly 100px tall, not full cards.

The composition recipe transfers from the hall cards, which is the part worth
copying:

- the scene fills the upper ~60%
- the lower ~40% **fades to near-black**, which is where the chapter name sits

Without that fade the title needs its own scrim and the header stops looking painted.

**Banner: portrait**, roughly 1:1.4, transparent background, drawn with its hanging
ROD at the very top of the canvas. It is centred on the header's top border and
pulled up by `rodOffset` (see `hpChapterArt.ts`) so the rod lands ON that border.

That offset is **per painting**, not shared: it is a property of where each banner
draws its rod, and the Academy's three already differ by enough that one shared
value clipped a rod off entirely.
