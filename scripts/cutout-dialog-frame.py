"""Cut the eight dialog border slices out of their dark backing and trim them.

    python scripts/cutout-dialog-frame.py            # write the .webp files
    python scripts/cutout-dialog-frame.py --preview  # proof sheet only

Reads  src/assets/images/dialog-{top-left,top,top-right,left,right,
                                 bottom-left,bottom,bottom-right}.png
Writes the same names as .webp, RGBA and trimmed.

These are hand-cropped, so nothing about them is uniform: the corners are four
different sizes (53x63, 49x68, 52x56, 50x53), none of them starts its stone at
pixel 0, and every piece carries dark backing both outside the band and inside
the corner elbows. That rules out CSS `border-image`, which needs one image with
consistent insets — the frame has to be composed from eight positioned pieces
instead, and for that each piece must be trimmed to its own art.

Cutting is by luminance, not hue: here the art is bright stone (mean 50-176) on
near-black backing (mean 7-23), which is the opposite of the small-icons case
and a much easier separation. The flood-from-border step still matters though —
it protects the dark mortar lines *inside* the stone, which a plain threshold
would punch out.
"""

import pathlib
import sys
from collections import deque

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
IM = ROOT / "src" / "assets" / "images"
PROOF = ROOT / "_frame_proof.png"

# Only the CORNERS have backing to remove — their elbows enclose dark fill.
# The four edges are solid stone bars: measured fully opaque, bbox = whole
# frame, nothing to cut. Running them through the cutter was a mistake that
# showed up as transparency in their darker pixels, and the trim then shaved
# real art off the right and bottom edges (29->28 and 29->27).
CORNERS = ["dialog-top-left", "dialog-top-right",
           "dialog-bottom-left", "dialog-bottom-right"]
EDGES = ["dialog-top", "dialog-bottom", "dialog-left", "dialog-right"]
PARTS = CORNERS + EDGES

# Deliberately low and narrow. The backing sits at luminance 7-23 and the stone
# at 50-176, so there is no reason to reach up into the 60s — doing so is what
# made shadowed stone semi-transparent.
T0, T1 = 16.0, 32.0
SURFACE = (0x21, 0x1c, 0x17)   # SURFACE_800, for the proof sheet

# Each corner is ONE contiguous piece of carved stone, so anything not joined to
# the main body is a crumb: a scratch or a speck of grain in the source scan that
# happened to clear the luminance threshold. Invisible on the dialog's dark
# surface, but grit floating in the transparency once the frame sits over a light
# board.
#
# Measured across the four corners, the split is unambiguous — the bodies run
# 1771-2289 px and every other island is 83 px or smaller — so "keep the largest
# island" needs no tuning to be safe. Logged per removal rather than done
# silently, so a future slice that genuinely carries a detached element shows up
# in the output instead of being quietly eaten.
MIN_ISLAND = 400

# Crumbs that survive the island prune because they touch the body, as
# (x0, y0, x1, y1) in the TRIMMED slice's own coordinates.
#
# Applied AFTER the trim, deliberately: erasing first could shrink the alpha bbox
# and change the slice's size, and the corner dimensions are load-bearing
# (DIALOG_FRAME.corner in theme/tokens.ts positions every edge off them).
ERASE = {
    # Crumb in the inner elbow, below-left of the scroll.
    "dialog-top-right": [(0, 58, 10, 68)],
}


def lum(p):
    return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]


def cut(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()

    soft = [[min(1.0, max(0.0, (lum(px[x, y]) - T0) / (T1 - T0))) for x in range(w)]
            for y in range(h)]

    # Flood the border through anything not fully opaque. What the flood cannot
    # reach is stone, or a mortar line enclosed by stone.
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
    return defringe(out)


def prune_islands(im, name):
    """Erase every group of visible pixels not joined to the largest one.

    Eight-connected, so a diagonal thread still counts as joined — the carving's
    fine detail meets the body at a corner in several places, and four-connected
    would cut those loose and then delete them.
    """
    w, h = im.size
    px = im.load()

    seen = [[False] * w for _ in range(h)]
    islands = []
    for sy in range(h):
        for sx in range(w):
            if px[sx, sy][3] == 0 or seen[sy][sx]:
                continue
            q = deque([(sx, sy)])
            seen[sy][sx] = True
            group = []
            while q:
                cx, cy = q.popleft()
                group.append((cx, cy))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and px[nx, ny][3] > 0:
                            seen[ny][nx] = True
                            q.append((nx, ny))
            islands.append(group)

    if not islands:
        return im
    body = max(islands, key=len)
    for group in islands:
        if group is body:
            continue
        if len(group) >= MIN_ISLAND:
            print(f"  {'':22} KEPT detached island of {len(group)} px — check this")
            continue
        xs = [p[0] for p in group]
        ys = [p[1] for p in group]
        print(f"  {'':22} pruned {len(group):3} px crumb at ({min(xs)},{min(ys)})")
        for x, y in group:
            px[x, y] = (0, 0, 0, 0)
    return im


def defringe(im):
    """Repaint partially-transparent pixels with the nearest opaque colour.

    The cut above lowers alpha on the backing but leaves its RGB alone, so every
    soft edge pixel stays near-black (luminance 16-32) at partial alpha. Over the
    dialog's own dark surface that is invisible, which is why it went unnoticed —
    but composited over anything light it shows as a grey halo tracing the
    carving. A semi-transparent edge pixel should carry the OBJECT's colour and
    let alpha do the blending; carrying the matte's colour double-counts the
    background and only looks right over the background it was cut from.

    Nearest opaque colour by multi-source BFS out from the solid stone. Alpha is
    untouched — this changes what the pixel is made of, never its coverage, so
    the silhouette and anti-aliasing are bit-for-bit identical.
    """
    w, h = im.size
    px = im.load()
    OPAQUE = 250

    src = [[None] * w for _ in range(h)]
    q = deque()
    for y in range(h):
        for x in range(w):
            if px[x, y][3] >= OPAQUE:
                src[y][x] = px[x, y][:3]
                q.append((x, y))
    if not q:
        return im

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and src[ny][nx] is None:
                src[ny][nx] = src[cy][cx]
                q.append((nx, ny))

    for y in range(h):
        for x in range(w):
            a = px[x, y][3]
            if 0 < a < OPAQUE:
                px[x, y] = (*src[y][x], a)
    return im


def main(preview_only=False):
    cuts = {}
    for name in PARTS:
        src = IM / f"{name}.png"
        if name in EDGES:
            # Straight conversion: fully opaque, nothing to cut or trim. The
            # band thickness is load-bearing for aligning edges to corners, so
            # trimming across it is what created the 1px seating gaps.
            art = Image.open(src).convert("RGBA")
            print(f"  {name:22} {art.size} -> {art.size}   edge, kept whole")
        else:
            raw = cut(src)
            box = raw.getchannel("A").getbbox()
            art = raw.crop(box)
            print(f"  {name:22} {Image.open(src).size} -> {art.size}   "
                  f"trimmed L{box[0]} T{box[1]} R{Image.open(src).width - box[2]} "
                  f"B{Image.open(src).height - box[3]}")
            prune_islands(art, name)
        for x0, y0, x1, y1 in ERASE.get(name, ()):
            art.paste((0, 0, 0, 0), (x0, y0, x1, y1))
            print(f"  {'':22} erased {x1 - x0}x{y1 - y0} at ({x0},{y0})")
        cuts[name] = art
        if not preview_only:
            dest = IM / f"{name}.webp"
            art.save(dest, lossless=True, method=6)

    if not preview_only:
        total = sum((IM / f"{n}.webp").stat().st_size for n in PARTS) / 1024
        before = sum((IM / f"{n}.png").stat().st_size for n in PARTS) / 1024
        print(f"\n  {before:.0f} KB -> {total:.0f} KB")

    # Proof: every piece on the dialog surface, plus the band thickness of each.
    pad = 12
    W = sum(a.width for a in cuts.values()) + pad * (len(cuts) + 1)
    H = max(a.height for a in cuts.values()) + pad * 2
    sheet = Image.new("RGB", (W, H), SURFACE)
    x = pad
    for a in cuts.values():
        sheet.paste(a, (x, pad), a)
        x += a.width + pad
    sheet.resize((W * 2, H * 2), Image.LANCZOS).save(PROOF)
    print(f"  proof -> {PROOF.name}")
    return cuts


if __name__ == "__main__":
    main("--preview" in sys.argv)
