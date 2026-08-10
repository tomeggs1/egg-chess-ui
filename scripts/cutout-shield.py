"""Cut the two shield states out of the switch mockup.

    python scripts/cutout-shield.py <switch-button-design.png>

Writes src/assets/images/shield-on.webp and shield-off.webp.

WHY A FLOOD AND NOT A THRESHOLD. Measured on the mockup, the backing sits at
luminance 5-9 and the INACTIVE shield's interior at 17 — ten levels apart, which
no threshold can separate reliably. What saves it is the rim: at 35 it is well
clear of both, so a flood starting from the image edges runs through the backing,
through the dark outline hugging the shield (which reads 0), and then stops dead
at the rim. The interior is never reached, so it survives at full alpha however
dark it is. The same trick cuts the slate buttons in slice-button-sheet.py.

The mockup is 170x173 and each shield is about 47x57, so there is enough for a
26px control at 2x and nothing more. Anything larger wants new art.
"""

import argparse
import pathlib
from collections import deque

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "images"

# Backing -> art ramp. T1 sits below the inactive rim (35) and above the
# backing (9) and the outline (0).
T0, T1 = 10.0, 24.0


def lum(p):
    return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]


def cut(im):
    """Backing to transparent, everything the flood cannot reach kept solid."""
    w, h = im.size
    px = im.load()
    soft = [[min(1.0, max(0.0, (lum(px[x, y]) - T0) / (T1 - T0))) for x in range(w)]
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

    # The two shields stack in the left column; split on the gap between them.
    px = sheet.load()
    w, h = sheet.size
    bg = px[1, 1]
    def occupied(y):
        return any(max(abs(px[x, y][i] - bg[i]) for i in range(3)) > 22 for x in range(0, 70))
    bands, inb = [], False
    for y in range(h):
        if occupied(y) and not inb:
            st, inb = y, True
        elif not occupied(y) and inb:
            bands.append((st, y - 1)); inb = False
    if inb:
        bands.append((st, h - 1))
    if len(bands) != 2:
        raise SystemExit(f"expected 2 shields, found {len(bands)}: {bands}")

    OUT.mkdir(parents=True, exist_ok=True)

    cuts = {}
    for (y0, y1), name in zip(bands, ("on", "off")):
        # Crop generously in x — the label sits well to the right, and the pad
        # gives the flood somewhere to start on every side.
        pad = 6
        crop = sheet.crop((0, max(0, y0 - pad), 70, min(h, y1 + 1 + pad)))
        art = cut(crop)
        art = art.crop(art.getchannel("A").getbbox())
        # The SOLID body, ignoring the halo. The active shield glows and the
        # inactive one does not, so their alpha boxes differ by several pixels
        # while the shields themselves are the same size.
        solid = art.getchannel("A").point(lambda v: 255 if v > 200 else 0).getbbox()
        cuts[name] = (art, solid)
        print(f"  {name:3} cut {art.size}  body {solid[2]-solid[0]}x{solid[3]-solid[1]} at {solid[:2]}")

    # NORMALISE TO ONE CANVAS, ALIGNED ON THE BODY. Saved at their own sizes the
    # two states would sit in different boxes, and the shield would jump a few
    # pixels every time it was toggled. Margins are the widest each side needs,
    # so the glow keeps its room and both bodies land on the same pixel.
    margins = [max(cuts[n][1][0] for n in cuts),
               max(cuts[n][1][1] for n in cuts),
               max(cuts[n][0].width - cuts[n][1][2] for n in cuts),
               max(cuts[n][0].height - cuts[n][1][3] for n in cuts)]
    body_w = max(cuts[n][1][2] - cuts[n][1][0] for n in cuts)
    body_h = max(cuts[n][1][3] - cuts[n][1][1] for n in cuts)
    canvas = (body_w + margins[0] + margins[2], body_h + margins[1] + margins[3])
    print(f"  shared canvas {canvas[0]}x{canvas[1]}, body at ({margins[0]}, {margins[1]})")

    for name, (art, solid) in cuts.items():
        out = Image.new("RGBA", canvas, (0, 0, 0, 0))
        out.alpha_composite(art, (margins[0] - solid[0], margins[1] - solid[1]))
        dest = OUT / f"shield-{name}.webp"
        out.save(dest, lossless=True, method=6)
        print(f"  shield-{name:3} {out.size}  {dest.stat().st_size / 1024:5.1f} KB")


if __name__ == "__main__":
    main()
