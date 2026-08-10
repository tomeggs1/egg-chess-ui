"""Cut the circular title badge off its backing and emit it at render scale.

    python scripts/cutout-title-badge.py title-badge-small
    python scripts/cutout-title-badge.py title-badge-small --preview
    python scripts/cutout-title-badge.py title-badge-small --size 60 --grow 1.0

Reads  src/assets/images/<name>.png
Writes src/assets/images/<name>.webp   (RGBA, square, disk fills the canvas)

Why this can't use cutout-emblem.py: that one separates subject from backing by
luminance, flooding in from the border. This badge's interior is dark navy at
luminance ~26 against a ~18 backing — an eight-point gap. Any ramp wide enough
to erase the backing also chews through the interior, and the enclosed-region
flood doesn't save it because the ramp is applied to the *inside* too where the
ring's shadow gaps let the flood leak through.

So the shape is taken geometrically instead. The gold rim is a complete annulus,
which makes it a reliable thing to fit: take the silhouette's extreme points per
row and column, least-squares fit a circle, then set alpha from that circle.
Everything inside is forced fully opaque, which is what the badge wants anyway —
it is a solid medallion, not a cutout with holes.

Fitting matters more than it sounds. The rim is NOT centered in the source
canvas: measured from the gold centroid the radius runs 54px at the top and 62px
at the bottom. Cutting on the centroid clips the bottom of the rim and leaves a
crescent of backing at the top. The fit recovers a center ~4px lower and a
radius consistent to well under a pixel all the way round.
"""

import argparse
import math
import pathlib

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
IM = ROOT / "src" / "assets" / "images"
BANDS = [("plaque", (0x12, 0x33, 0x6E)), ("paper", (0x21, 0x1C, 0x17)),
         ("white", (0xFF, 0xFF, 0xFF)), ("magenta", (0xFF, 0x00, 0xFF))]
# Supersampling for the alpha edge. The disk is generated straight at output
# size, so the rim's smoothness is entirely down to this.
SS = 8


def lum(p):
    return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]


def silhouette(im, thresh):
    """Extreme gold pixels per row and per column — the rim's outer boundary."""
    w, h = im.size
    px = im.load()
    gold = [[lum(px[x, y]) > thresh for x in range(w)] for y in range(h)]
    pts = []
    for y in range(h):
        xs = [x for x in range(w) if gold[y][x]]
        if xs:
            pts += [(xs[0], y), (xs[-1], y)]
    for x in range(w):
        ys = [y for y in range(h) if gold[y][x]]
        if ys:
            pts += [(x, ys[0]), (x, ys[-1])]
    return pts


def fit_circle(pts):
    """Kasa algebraic fit: solves for the circle minimising squared residuals."""
    n = len(pts)
    sx = sy = sxx = syy = sxy = sxz = syz = sz = 0.0
    for x, y in pts:
        z = x * x + y * y
        sx += x; sy += y; sz += z
        sxx += x * x; syy += y * y; sxy += x * y
        sxz += x * z; syz += y * z
    # Normal equations for  x^2+y^2 + D x + E y + F = 0.
    a = [[sxx, sxy, sx, -sxz], [sxy, syy, sy, -syz], [sx, sy, n, -sz]]
    for i in range(3):  # Gaussian elimination with partial pivoting
        p = max(range(i, 3), key=lambda r: abs(a[r][i]))
        a[i], a[p] = a[p], a[i]
        for r in range(3):
            if r != i:
                f = a[r][i] / a[i][i]
                for c in range(i, 4):
                    a[r][c] -= f * a[i][c]
    d, e, f = (a[i][3] / a[i][i] for i in range(3))
    cx, cy = -d / 2, -e / 2
    return cx, cy, math.sqrt(cx * cx + cy * cy - f)


def disk_alpha(size, radius):
    """Antialiased disk coverage, supersampled, centred on the canvas."""
    c = size / 2
    alpha = Image.new("L", (size, size))
    ap = alpha.load()
    for j in range(size):
        for i in range(size):
            # Whole-pixel shortcut: skip supersampling unless the pixel straddles
            # the rim (its corners disagree about being inside).
            near = [math.hypot(i + dx - c, j + dy - c) for dx in (0, 1) for dy in (0, 1)]
            if max(near) <= radius:
                ap[i, j] = 255
                continue
            if min(near) >= radius + 1.5:
                continue
            hits = sum(
                1
                for sy in range(SS)
                for sx in range(SS)
                if math.hypot(i + (sx + 0.5) / SS - c, j + (sy + 0.5) / SS - c) <= radius
            )
            ap[i, j] = round(255 * hits / (SS * SS))
    return alpha


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("name")
    ap.add_argument("--size", type=int, default=60,
                    help="output px; 2x the 25-30px render size (default 60)")
    ap.add_argument("--thresh", type=float, default=55.0, help="gold luminance cut for the fit")
    ap.add_argument("--grow", type=float, default=1.0,
                    help="source px added to the fitted radius, so the rim's own "
                         "antialiased edge isn't shaved off")
    ap.add_argument("--preview", action="store_true")
    a = ap.parse_args()

    src = IM / f"{a.name}.png"
    im = Image.open(src).convert("RGB")
    pts = silhouette(im, a.thresh)
    cx, cy, r = fit_circle(pts)
    resid = [math.hypot(x - cx, y - cy) - r for x, y in pts]
    rms = math.sqrt(sum(d * d for d in resid) / len(resid))
    print(f"  {a.name}: {im.size}  fit centre ({cx:.2f}, {cy:.2f})  r={r:.2f}  "
          f"rms residual {rms:.2f}px over {len(pts)} pts")

    r += a.grow
    n = a.size
    # One resample for the colour: crop to the disk's bounding square and scale
    # to output size in a single Lanczos pass (PIL's `box` takes float coords).
    rgb = im.resize((n, n), Image.LANCZOS, box=(cx - r, cy - r, cx + r, cy + r))
    art = rgb.convert("RGBA")
    art.putalpha(disk_alpha(n, n / 2))

    if not a.preview:
        dest = IM / f"{a.name}.webp"
        art.save(dest, lossless=True, method=6)
        print(f"  wrote {dest.name}  {n}x{n}  "
              f"{src.stat().st_size / 1024:.1f} KB -> {dest.stat().st_size / 1024:.1f} KB")

    # Proof. White and magenta are the point: a leftover crescent of dark backing
    # is invisible on a dark surface and unmissable on those. Each band also shows
    # the badge at its real render size.
    pad, small_px = 10, 30
    bw = pad * 3 + art.width + small_px
    bh = art.height + pad * 2
    sheet = Image.new("RGB", (bw, bh * len(BANDS)), (0, 0, 0))
    for i, (_, colour) in enumerate(BANDS):
        band = Image.new("RGB", (bw, bh), colour)
        band.paste(art, (pad, pad), art)
        small = art.resize((small_px, small_px), Image.LANCZOS)
        band.paste(small, (pad * 2 + art.width, pad + (art.height - small_px) // 2), small)
        sheet.paste(band, (0, i * bh))
    proof = ROOT / f"_{a.name}_proof.png"
    sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save(proof)
    print(f"  proof -> {proof.name}   (also shown at {small_px}px, the render size)")


if __name__ == "__main__":
    main()
