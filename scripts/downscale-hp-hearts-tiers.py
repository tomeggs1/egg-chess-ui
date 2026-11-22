"""Regenerate the HP heart badge's size tiers from the existing `lg` art,
targeting the sizes actually rendered across the app instead of relying on
the browser to downscale one oversized source at runtime.

    python scripts/downscale-hp-hearts-tiers.py

Reads  src/assets/images/hp-hearts/hp{max}-{current}-lg.png
       (the highest-resolution art that already exists for each state — no
       original source PSD/sheet is in the repo, so this derives from it
       rather than re-cutting from scratch, same approach as the button tiers)
Writes src/assets/images/hp-hearts/hp{max}-{current}-{tier}.webp
       for tier in xxs/xs/sm/lg, replacing the old xs/sm/lg PNGs (and adding
       xxs) — ~100 files.

WHY. Every real usage in the app renders this badge at 25% of a board square,
and the boards actually used range from 23px (AcademyThemeDetail) to 200px
(DailyPuzzlePage) — badge sizes of roughly 6px to 50px. The OLD `lg` art
(natural height ~214-286px depending on segment count) was up to 40x that,
so even the "closest available" tier was often a 0.1-0.2x downscale — a much
more aggressive ratio than the button tiers had, and the same Safari-vs-
Chrome downscaling-quality gap applies. New targets are roughly 2x (retina
headroom) the real ceiling for the size band that picks that tier:

    xxs — badges up to ~12px  -> native height 24px  (covers AcademyThemeDetail)
    xs  — badges up to ~26px  -> native height 52px  (Academy/BoardExplorer)
    sm  — badges up to ~45px  -> native height 90px  (GamePage's 40px ceiling)
    lg  — everything larger   -> native height 120px (DailyPuzzlePage's 50px ceiling)

Output format switched PNG -> WebP (lossless) to match the rest of the app's
raster art and shrink the extra tier count's footprint; hpHearts.ts's glob
needs updating to match (see that file).

Regenerate with this whenever the `lg` PNGs change; never hand-edit the tier
files. The old xs/sm/lg PNGs are left in place (still readable, still the
`lg` tier's own source) rather than deleted — nothing else reads them once
hpHearts.ts switches to the webp glob, so removing them is a separate,
deliberate cleanup step, not a side effect of running this.
"""

import pathlib
import re

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIR = ROOT / "src" / "assets" / "images" / "hp-hearts"

TIERS = {"xxs": 24, "xs": 52, "sm": 90, "lg": 120}


def main():
    written = 0
    sources = sorted(DIR.glob("hp*-lg.png"))
    if not sources:
        raise SystemExit(f"no hp*-lg.png found in {DIR}")
    for src_path in sources:
        m = re.match(r"hp(\d+)-(\d+)-lg\.png$", src_path.name)
        if not m:
            continue
        im = Image.open(src_path).convert("RGBA")
        for tier, h in TIERS.items():
            scale = h / im.height
            w = max(1, round(im.width * scale))
            out = im.resize((w, h), Image.LANCZOS)
            dest = DIR / f"hp{m.group(1)}-{m.group(2)}-{tier}.webp"
            out.save(dest, lossless=True, method=6)
            written += 1

    kb = sum(f.stat().st_size for f in DIR.glob("*.webp")) / 1024
    print(f"wrote {written} tier files ({len(sources)} states x {len(TIERS)} tiers), {kb:.1f} KB -> {DIR.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
