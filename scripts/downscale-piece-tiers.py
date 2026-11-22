"""Regenerate piece art's size tiers from each theme's existing (highest-res)
source, targeting the sizes actually rendered on a board instead of relying on
Safari to downscale one oversized source at runtime — same fix already applied
to the button and HP-heart art (see downscale-button-tiers.py /
downscale-hp-hearts-tiers.py).

    python scripts/downscale-piece-tiers.py

Reads  src/assets/images/pieces/<Theme>/{color}-{type}.{webp,png}
       (the theme's only art — there is no separate super-high-res master)
Writes src/assets/images/pieces/<Theme>/{color}-{type}-{tier}.webp
       for tier in sm/md, alongside the untouched original.

WHY. A piece's rendered height is maxSquareSize * up to ~94% (king-relative
ratio for "tall art" themes) or ~96% (square-canvas themes), and boards across
the app range from maxSquareSize 23 (AcademyThemeDetail) to 200
(DailyPuzzlePage) - real piece heights of roughly 22px to 188px. Most theme
art is a single ~384px-tall source shared across every board, so the small end
was being downscaled by as much as 0.06x, the same aggressive ratio that made
the HP hearts grainy in Safari. Targets are roughly 2x (retina headroom) the
real ceiling for the size band that picks that tier:

    sm - boards up to ~30px piece height -> native height 64px
    md - boards up to ~95px piece height -> native height 176px
    (nothing larger: the biggest board's ~188px is already within 2x of most
    themes' native ~384px source, so that source IS the "lg" tier - reused
    as-is via pieceAssets.ts's fallback rather than regenerated here)

A tier is only written when it would actually be a downscale (target height <
native height) - a theme whose source is already smaller than a tier's target
(e.g. Basic, native 128px) skips that tier rather than upscaling into a softer
image than the original. pieceAssets.ts falls back to the untiered original
whenever a tier file is absent, so this is safe to skip.

Mono ships only SVGs (already resolution-independent) and is skipped entirely.

Regenerate with this whenever a theme's source art changes; never hand-edit
the tier files.
"""

import pathlib
import re

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
PIECES_DIR = ROOT / "src" / "assets" / "images" / "pieces"

TIERS = {"sm": 64, "md": 176}

NAME_RE = re.compile(r"^(white|black)-(bishop|king|knight|pawn|queen|rook)\.(webp|png)$")


def main():
    written = 0
    skipped = 0
    for theme_dir in sorted(PIECES_DIR.iterdir()):
        if not theme_dir.is_dir():
            continue
        sources = [f for f in theme_dir.iterdir() if NAME_RE.match(f.name)]
        if not sources:
            continue
        for src_path in sorted(sources):
            im = Image.open(src_path).convert("RGBA")
            stem = src_path.stem
            for tier, h in TIERS.items():
                if h >= im.height:
                    skipped += 1
                    continue
                scale = h / im.height
                w = max(1, round(im.width * scale))
                out = im.resize((w, h), Image.LANCZOS)
                dest = theme_dir / f"{stem}-{tier}.webp"
                out.save(dest, lossless=True, method=6)
                written += 1

    kb = sum(f.stat().st_size for f in PIECES_DIR.glob("*/*-sm.webp")) / 1024
    kb += sum(f.stat().st_size for f in PIECES_DIR.glob("*/*-md.webp")) / 1024
    print(f"wrote {written} tier files, skipped {skipped} (native smaller than target), {kb:.1f} KB")


if __name__ == "__main__":
    main()
