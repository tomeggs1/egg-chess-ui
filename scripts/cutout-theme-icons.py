"""Cut the screenshot background off the Puzzle Academy mastery-panel icons.

    python scripts/cutout-theme-icons.py             # the mastery-panel set
    python scripts/cutout-theme-icons.py --preview   # proof sheet only
    python scripts/cutout-theme-icons.py gold-star   # any one stem, trim only

Reads  src/assets/images/<stem>.png
Writes src/assets/images/<stem>.webp   (RGBA, trimmed)

Named for the mastery-panel icons it was written for, but it takes any Academy art
sitting on the same dark backing — passing stems skips the shared square canvas
(which only exists so the four stat icons line up) and just trims.

This borrows the method from `cutout-small-icons.py` rather than
`cutout-emblem.py`, and the reason matters. The emblem script separates subject
from backing by LUMINANCE, which cannot work here: these subjects are dark on a
dark backing, so their soft edges overlap the backing's brightness range. Cutting
at any luminance either leaves a partial-alpha ghost (measured: 178+ pixels in
the 21-30 band on the book icon) or shaves the art's own outline. Colour
separates them where brightness cannot — the backing is a cool navy
(~4,16,25) while the outlines are neutral.

So, as in the small-icons script:
  * alpha comes from colour-opponent distance to the MEASURED backing colour,
    with the tolerance derived from how much the backing itself varies;
  * the flood runs from the border, so dark areas ENCLOSED by art (a crown's
    gaps, a book's spine) stay solid;
  * partially transparent pixels are UNMIXED — an edge pixel is a blend of art
    and backing, and leaving it carries a navy cast that reads as a dark halo on
    a light surface. That halo is the defect this exists to fix.

Two output shapes, because the icons have two jobs:
  * the four stat icons are normalised onto a common square, so the panel can
    render them at one size with no per-icon nudging;
  * `overall` is the headline icon and is left at its own (larger) native
    resolution, so it keeps the detail to be rendered bigger.
"""

import pathlib
import sys
from collections import deque

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
IM = ROOT / "src" / "assets" / "images"
PROOF = ROOT / "_theme_icons_proof.png"

PREFIX = "puzzle-theme-"
# The four stat-row icons, in panel order.
TILES = ["total", "not-started", "started", "mastered"]
# The headline icon: left at native size rather than squeezed onto the tile canvas.
HERO = "overall"

TILE_CANVAS = 72     # 2x a ~36px tile; also close to these sources' native size
TILE_CONTENT = 0.94  # how much of the canvas the longest edge fills

# Rows/columns to discard BEFORE cutting, as (left, top, right, bottom).
#
# `overall` is cropped tight enough that its last rows carry a horizontal rule
# from the UI the screenshot was taken from — a full-width band brighter than the
# backing, so it survives the cut as a streak under the shield. It is real content
# in the source, not a keying failure, so no tolerance fixes it. Note this crop
# does NOT recover the shield's bottom tip, which the source itself clips.
PRE_CROP = {"overall": (0, 0, 0, 2)}


def diff(c, bg):
    """Distance from the backing, weighted toward hue rather than brightness.

    Plain RGB distance can't do this job: a neutral dark outline (10,10,10) and
    this cool dark backing (4,16,25) are close enough that the outline is read as
    backing and half erased. In opponent terms they separate cleanly — the
    backing sits well off r-b=0 where the outline sits on it — so compare the
    colour-opponent channels and keep only a small luminance term.
    """
    dr = (c[0] - c[2]) - (bg[0] - bg[2])
    dg = (c[1] - c[2]) - (bg[1] - bg[2])
    dl = (c[0] + c[1] + c[2] - bg[0] - bg[1] - bg[2]) / 3
    return abs(dr) + abs(dg) + 0.25 * abs(dl)


def bg_stats(px, w, h):
    """Median border colour, and a ROBUST estimate of how far the border strays.

    The small-icons script takes the 90th percentile of the border spread, which
    assumes the border is all backing. That fails here: on `overall` the laurels
    run off the edge, so 25% of its ring is art (0% for the other four). The 90th
    percentile then measures laurel, giving a tolerance of 48 against ~6 for the
    clean icons — wide enough to erase the gold frame's shadowed side.

    Median + 3*MAD instead. MAD ignores a contaminated tail by construction, so it
    lands within a point of the percentile on the clean icons (6.8-7.7 vs 5.7-7.1)
    while pulling `overall` back to a sane 17.
    """
    ring = [px[x, y] for x in range(w) for y in (0, h - 1)]
    ring += [px[x, y] for y in range(h) for x in (0, w - 1)]
    bg = tuple(sorted(c[i] for c in ring)[len(ring) // 2] for i in range(3))
    d = sorted(diff(c, bg) for c in ring)
    med = d[len(d) // 2]
    dev = sorted(abs(v - med) for v in d)
    mad = dev[len(dev) // 2]
    return bg, med + 3 * mad


def cut(path, pre_crop=(0, 0, 0, 0)):
    im = Image.open(path).convert("RGB")
    if any(pre_crop):
        l, t, r, b = pre_crop
        im = im.crop((l, t, im.width - r, im.height - b))
    w, h = im.size
    px = im.load()
    bg, spread = bg_stats(px, w, h)

    t0 = max(5.0, spread * 1.4)
    t1 = t0 * 2.4
    soft = [[min(1.0, max(0.0, (diff(px[x, y], bg) - t0) / (t1 - t0)))
             for x in range(w)] for y in range(h)]

    # Flood from the border through anything not yet fully opaque.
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

    def nearest_fg(x, y, radius=3):
        """Colour of the closest fully-opaque pixel, as a foreground estimate."""
        for r_ in range(1, radius + 1):
            best = None
            for dy in range(-r_, r_ + 1):
                for dx in range(-r_, r_ + 1):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and not outside[ny][nx]:
                        d = dx * dx + dy * dy
                        if best is None or d < best[0]:
                            best = (d, px[nx, ny])
            if best:
                return best[1]
        return None

    out = Image.new("RGBA", (w, h))
    op = out.load()
    partials = 0
    for y in range(h):
        for x in range(w):
            a = soft[y][x] if outside[y][x] else 1.0
            if a <= 0:
                continue
            c = px[x, y]
            if a < 1.0:
                # Distance-from-backing is only a proxy for coverage; where it
                # overestimates, the unmix under-corrects and leaves a navy cast.
                # Projecting the pixel onto the bg->foreground line gives the
                # actual blend fraction, using a local opaque pixel as that
                # foreground.
                fg = nearest_fg(x, y)
                if fg is not None:
                    v = [fg[i] - bg[i] for i in range(3)]
                    vv = sum(t * t for t in v)
                    if vv > 400:
                        proj = sum((c[i] - bg[i]) * v[i] for i in range(3)) / vv
                        a = min(1.0, max(0.0, proj))
                if a <= 0:
                    continue
                partials += 1
                c = tuple(min(255, max(0, round((c[i] - (1 - a) * bg[i]) / a)))
                          for i in range(3))
            op[x, y] = (*c, round(a * 255))

    return out, bg, t0, partials


def trimmed(im):
    box = im.getchannel("A").getbbox()
    return im.crop(box)


def on_tile_canvas(im):
    """Trim to content, scale the longest edge to fill, centre on a common square."""
    art = trimmed(im)
    scale = (TILE_CANVAS * TILE_CONTENT) / max(art.size)
    art = art.resize((max(1, round(art.width * scale)), max(1, round(art.height * scale))),
                     Image.LANCZOS)
    canvas = Image.new("RGBA", (TILE_CANVAS, TILE_CANVAS), (0, 0, 0, 0))
    canvas.paste(art, ((TILE_CANVAS - art.width) // 2, (TILE_CANVAS - art.height) // 2))
    return canvas


def main(preview_only=False, stems=(), quality=0, max_width=0):
    """
    With no stems, runs the mastery-panel set: the four stat icons onto a common
    square canvas and `overall` at native size.

    Given stems, treats each as a FULL filename stem and only trims it — no square
    canvas, since a one-off icon has nothing to line up with. Same keying either
    way; this exists so other Academy art on the same dark backing (the mastery
    star, for one) doesn't need a third copy of the cutout code.

    `quality`/`max_width` exist for LARGE art. Icons want the default lossless
    output at native size, but a keyed 1000x1500 banner is ~1 MB lossless — and
    routing it through webp-art.py instead would mean writing an intermediate PNG
    beside the source just to re-read it. One flag is cheaper than that file.
    """
    jobs = ([(s, IM / f"{s}.png", False) for s in stems] if stems
            else [(n, IM / f"{PREFIX}{n}.png", n != HERO) for n in [HERO] + TILES])

    results = []
    for name, src, square in jobs:
        if not src.exists():
            print(f"  !! missing {src.name}")
            continue
        cutout, bg, t0, partials = cut(src, PRE_CROP.get(name, (0, 0, 0, 0)))
        final = on_tile_canvas(cutout) if square else trimmed(cutout)
        if max_width and final.width > max_width:
            final = final.resize((max_width, round(final.height * max_width / final.width)), Image.LANCZOS)
        results.append((name, final))
        print(f"  {name:22} bg {bg}  tol {t0:4.1f}  {Image.open(src).size} -> {final.size}  "
              f"({partials} unmixed edge px)")
        if not preview_only:
            dest = src.with_suffix(".webp")
            if quality:
                final.save(dest, "WEBP", quality=quality, method=6)
            else:
                final.save(dest, lossless=True, method=6)
            print(f"  {'':22} wrote {dest.name}  "
                  f"{src.stat().st_size / 1024:.1f} KB -> {dest.stat().st_size / 1024:.1f} KB")

    # Proof. White and magenta are the point: a residual navy fringe is invisible
    # on the dark panel it will actually sit on, and unmissable on those.
    BANDS = [("panel", (0x24, 0x1f, 0x1a)), ("plaque", (0x12, 0x33, 0x6e)),
             ("white", (0xff, 0xff, 0xff)), ("magenta", (0xff, 0x00, 0xff))]
    pad, small = 10, 32
    cell = max(im.width for _, im in results) + pad
    bh = pad * 2 + max(im.height for _, im in results) + small + 4
    bw = pad + len(results) * cell
    sheet = Image.new("RGB", (bw, bh * len(BANDS)), (0, 0, 0))
    for bi, (_, colour) in enumerate(BANDS):
        band = Image.new("RGB", (bw, bh), colour)
        for i, (_, im) in enumerate(results):
            x = pad + i * cell
            band.paste(im, (x, pad), im)
            s = im.copy()
            s.thumbnail((small, small), Image.LANCZOS)
            band.paste(s, (x + (im.width - s.width) // 2, pad + im.height + 4), s)
        sheet.paste(band, (0, bi * bh))
    sheet.resize((sheet.width * 3, sheet.height * 3), Image.NEAREST).save(PROOF)
    print(f"\n  proof -> {PROOF.name}   (also at {small}px, near the render size)")


def _flag(name, default=0):
    """Minimal --name=V / --name V parsing; this script predates argparse here."""
    for i, a in enumerate(sys.argv):
        if a == f"--{name}" and i + 1 < len(sys.argv):
            return int(sys.argv[i + 1])
        if a.startswith(f"--{name}="):
            return int(a.split("=", 1)[1])
    return default


if __name__ == "__main__":
    _numeric = {str(_flag(n)) for n in ("quality", "max-width") if _flag(n)}
    main("--preview" in sys.argv,
         [a for a in sys.argv[1:] if not a.startswith("-") and a not in _numeric],
         quality=_flag("quality"), max_width=_flag("max-width"))
