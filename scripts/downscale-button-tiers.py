"""Pre-scale the button slices to each size tier, instead of shipping one
79px-tall source and asking the browser to scale it down at render time.

    python scripts/downscale-button-tiers.py

Reads  src/assets/images/buttons/button-<variant>-<state>-<part>.webp
       (the 79px-tall "natural resolution" slices slice-button-sheet.py cuts
       from the source sheet — that sheet itself isn't in the repo, so this
       derives from the already-cut slices rather than re-cutting from
       scratch)
Writes src/assets/images/buttons/button-<variant>-<state>-<part>-<tier>.webp
       for tier in small (34px) / medium (42px) / large (52px) — 72 files.

WHY. Every GameButton size tier requests these slices via a CSS
`background-size` computed as `height / 79` of the source (see
BUTTON_FRAME/plaqueMetrics) — small buttons ask for roughly 0.43x. Safari's
default downscaling quality for CSS-scaled background images is noticeably
worse than Chrome's at that kind of ratio, showing as visible grain that
Chrome's resampling hides. The fix isn't a CSS property (image-rendering
hints are for the opposite problem — sharpening upscaled pixel art — and
would make this worse) — it's shipping art that's already close to its
rendered size, so there's ~nothing left for either engine's scaler to get
wrong.

Resized to the EXACT tier height from BUTTON_FRAME.height (34/42/52), width
scaled by the same ratio and rounded the same way plaqueMetrics() rounds it
(`round(n * height/79)`) — matching precisely is what makes the browser's
remaining `background-size` request resolve to ~1:1 against the shipped
image's own natural pixel dimensions.

Regenerate with this whenever slice-button-sheet.py's 79px output changes;
never hand-edit the tier files.
"""

import pathlib

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIR = ROOT / "src" / "assets" / "images" / "buttons"

VARIANTS = ["primary", "secondary"]
STATES = ["default", "pressed", "disabled"]
PARTS = ["left", "mid-left", "mid-right", "right"]

SOURCE_H = 79
TIERS = {"small": 34, "medium": 42, "large": 52}


def main():
    written = 0
    for variant in VARIANTS:
        for state in STATES:
            for part in PARTS:
                src_path = DIR / f"button-{variant}-{state}-{part}.webp"
                im = Image.open(src_path).convert("RGBA")
                assert im.height == SOURCE_H, f"{src_path.name} is {im.height}px tall, expected {SOURCE_H}"
                for tier, h in TIERS.items():
                    scale = h / SOURCE_H
                    w = max(1, round(im.width * scale))
                    out = im.resize((w, h), Image.LANCZOS)
                    dest = DIR / f"button-{variant}-{state}-{part}-{tier}.webp"
                    out.save(dest, lossless=True, method=6)
                    written += 1

    total_kb = sum(f.stat().st_size for t in TIERS for f in DIR.glob(f"button-*-{t}.webp")) / 1024
    print(f"wrote {written} tier slices, {total_kb:.1f} KB -> {DIR.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
