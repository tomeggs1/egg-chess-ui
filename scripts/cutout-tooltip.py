"""Cut the tooltip frame and its tail out of the mockup.

    python scripts/cutout-tooltip.py <tooltip-design.png>

Writes src/assets/images/tooltip-frame.webp and tooltip-tail.webp.

TWO PIECES, NOT NINE. The four corners are the same size and the rails between
them are uniform, so the box is a `border-image` — one asset, sliced by CSS,
scaling to any content. What breaks that is the TAIL: it is a V notched into the
bottom rail, so the bottom edge is not uniform and border-image cannot express
it. The tail is therefore its own piece, overlaid at bottom centre, and it
carries a strip of body colour above the V so it masks the straight rail running
behind it.

SEPARATION IS BY CHROMA, NOT LIGHTNESS. The mockup's "transparency" is a painted
light-grey checkerboard, and a lightness threshold cannot tell it from the
frame's brightest gold highlights — measured, both land around 227. But the
checker is neutral (R=G=B to within 2) while every part of the art is either
warm gold or cold navy, so colour distance separates them cleanly. A flood from
the image edges then protects the pale flag inside the crest, which is low-chroma
but enclosed.
"""

import argparse
import pathlib
from collections import deque

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "images"

# Measured on the mockup.
BOX = (163, 149, 1373, 747)      # the rectangle, tail excluded
TAIL = (654, 600, 887, 859)      # the V, plus body colour above it to mask the rail

# Corner slice, in source px — the chamfered gem block. CSS scales it down.
SLICE = 105

# Chroma ramp. The checker sits at 0-2; navy is ~40 apart and gold ~140.
C0, C1 = 3.0, 12.0


def chroma(p):
    return max(p) - min(p)


def cut(im):
    """Checkerboard to transparent; anything the flood cannot reach stays solid."""
    w, h = im.size
    px = im.load()
    soft = [[min(1.0, max(0.0, (chroma(px[x, y]) - C0) / (C1 - C0))) for x in range(w)]
            for y in range(h)]
    outside = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if soft[y][x] < 0.98 and not outside[y][x]:
                outside[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if soft[y][x] < 0.98 and not outside[y][x]:
                outside[y][x] = True
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not outside[ny][nx] and soft[ny][nx] < 0.98:
                outside[ny][nx] = True
                q.append((nx, ny))

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    op = out.load()
    for y in range(h):
        for x in range(w):
            a = soft[y][x] if outside[y][x] else 1.0
            if a > 0:
                op[x, y] = (*px[x, y], round(a * 255))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("sheet")
    a = ap.parse_args()

    sheet = Image.open(a.sheet).convert("RGB")
    print(f"source {sheet.size}")

    OUT.mkdir(parents=True, exist_ok=True)
    for name, box in (("frame", BOX), ("tail", TAIL)):
        art = cut(sheet.crop(box))

        if name == "frame":
            # HOLLOW THE MIDDLE. border-image only ever draws the nine slices'
            # edges and corners — without the `fill` keyword the centre is
            # discarded, so a 1210x598 field of navy was 846 KB of bytes that
            # never reach a screen. The body colour comes from CSS instead,
            # which also means it can follow a token rather than being baked in.
            keep = SLICE + 20
            px = art.load()
            for y in range(keep, art.height - keep):
                for x in range(keep, art.width - keep):
                    px[x, y] = (0, 0, 0, 0)

        dest = OUT / f"tooltip-{name}.webp"
        # Lossy: these are smooth gradients and flat fields, where lossless
        # spends its bytes on noise nobody sees. Alpha survives either way.
        art.save(dest, quality=90, method=6)
        print(f"  tooltip-{name:5} {art.size}  {dest.stat().st_size / 1024:6.1f} KB")


if __name__ == "__main__":
    main()
