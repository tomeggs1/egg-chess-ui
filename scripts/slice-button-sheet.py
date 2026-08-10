"""Slice the two-variant button asset sheet into four parts per state.

    python scripts/slice-button-sheet.py <sheet.png> [--preview]

Writes src/assets/images/buttons/button-<variant>-<state>-<part>.webp
        24 files: 2 variants x 3 shipped states x 4 parts
        (left, mid-left, mid-right, right).

HOVER IS DETECTED BUT NOT WRITTEN. Its row has to be found for the sheet's eight
bands to line up, and its body height feeds the one scale every slice shares,
but nothing renders it: hover is the default art under a CSS brightness filter,
because the painted hover row reads as a different button rather than this one
lit. Emitting it cost 98 KB of assets that no selector referenced.

The sheet is already laid out as a grid — primary (gold) above, secondary
(slate) below, four states down, three slices across — and carries no text, so
unlike the earlier labelled sheet nothing has to dodge a label.

Three things still need care:

  1. The slate buttons are nearly as dark as the sheet. Measured, the sheet
     background sits at luminance ~7 and the slate PRESSED field at ~22, with
     its darkest pixels at 10.7. A plain threshold in that gap is a coin toss.
     What saves it is that every slate button has a GILT border: the flood from
     the sheet edge hits that and stops, so the dark interior is protected
     regardless of how close its luminance gets to the backing.

  2. Caps are CROPPED, not squashed. Each cap cell on the sheet is a whole
     plaque ~180px wide with a torn inner edge; the ornamental end is only the
     outer ~20 columns (measured: the profile settles into flat field at column
     20 left / 19 right). Squashing 180 into CAP_W would destroy the chamfer, so
     the cell is scaled to height and then cropped to its outer CAP_W.

  3. States are aligned on the BODY, not the alpha bbox. Hover carries a glow
     that makes its bbox larger; aligning on that would put the ornament at a
     different offset in every state and the slices would not interchange.

ONLY THE "STRETCHABLE MIDDLE" TILE IS USED — the cap cells are ignored.

The three cells in a row are separate renderings, so a cap's vertical
cross-section does not necessarily match the middle's and the join showed a
step. The middle tile happens to be a COMPLETE plaque with finished ornamental
ends, so taking all four slices from it makes the cross-section identical by
construction while keeping the field's cracked texture, which a synthesised
gradient centre threw away.

TWO LONG HALVES, NOT ONE STRETCHED CENTRE
-----------------------------------------
A single centre slice has to stretch to fill, and at a typical button that is
about 2.4x. Stretching spreads the grain, so the same source texture renders at
roughly half its per-column variation — and the caps, which never stretch, do
not. A full-texture cap met a smoothed centre and the eye read the point where
the grain stopped as a seam, even though the levels matched to within a level
of 255. Every earlier attempt tuned the wrong quantity, because the levels were
never the problem.

So each cap gets its own long half, cut at natural resolution:

    mid-left    inner[0 : MID_W]                 continues the LEFT cap exactly
    mid-right   inner[-MID_W :]                  continues the RIGHT cap exactly

They are laid down at 1:1 and meet in the middle, where a crossfade hides the
join. Both cap joins then match in value, in slope AND in texture amplitude at
every button width, which is what actually makes a join disappear.

MID_W is bounded by the chevron at the tile's midpoint: both halves have to
clear it, so the most either can take is a little under half of `inner`.
`chevron_span` measures where it is and the build fails if a half would eat it.

Both halves ship fully opaque and the crossfades are CSS masks. Baking a ramp
into mid-left's tail was tried and is wrong: the same file is also laid down
stretched, as the filler that guarantees the span is covered on a button too
wide for two natural halves to reach across, and a filler with a ramp in it is
not opaque — measured, about 6% of the page showed through a band in the middle.
Masks also let each fade track the midpoint instead of sitting at a fixed offset
in the art, which is what a variable-width button needs.
"""

import argparse
import pathlib
from collections import deque

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "images" / "buttons"

VARIANTS = ["primary", "secondary"]
STATES = ["default", "hover", "pressed", "disabled"]
SHIPPED = ["default", "pressed", "disabled"]    # hover is a CSS filter
CELLS = ["left", "centre", "right"]     # the sheet's own three columns
PARTS = ["left", "mid-left", "mid-right", "right"]

OUT_H = 79        # every slice is this tall, and it is ALL button
CAP_W = 31        # left/right slice width
MID_W = 248       # each long half; capped by the chevron, see chevron_span
FADE = 48         # mid-left's alpha tail, and the CSS crossfade width
T0, T1 = 9.0, 16.0    # sheet backing -> art luminance ramp

# No glow padding. An earlier pass built a box of body + 2*pad and scaled THAT
# to OUT_H, which spent ~10 of the 79 rows on transparent margin for hover's
# halo. Hover is a CSS brightness filter over the default art now, so the halo
# is never used and the padding was pure waste — every slice is cropped to the
# body so all 79 rows are button.


def lum(p):
    return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]


def cut(im):
    """Backing to transparent. The flood is what protects dark slate interiors."""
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


def solidify(img):
    """Close holes punched through a slice by the flood.

    Unlike the caps, a middle tile has open left and right edges — they are cut
    edges, not bordered — so the flood can enter from the side and travel along
    a row of very dark slate, leaving a transparent line straight through the
    button. Any column of a button is one contiguous run from its top edge to
    its bottom, so filling between the first and last solid pixel repairs that
    without touching the antialiased outer edges or the corner chamfers.
    """
    w, h = img.size
    px = img.load()
    fixed = 0
    for x in range(w):
        ys = [y for y in range(h) if px[x, y][3] > 128]
        if not ys:
            continue
        for y in range(ys[0], ys[-1] + 1):
            cur = px[x, y]
            if cur[3] >= 128:
                continue
            if cur[3] > 8:
                # The ramp only got the ALPHA wrong — the colour is the source
                # pixel and is correct. Keep it. Overwriting with a neighbour
                # would erase exactly what is being repaired: the button's dark
                # inner border, which is dim enough to be part-cut.
                px[x, y] = (cur[0], cur[1], cur[2], 255)
            else:
                src = next((px[x, yy] for yy in range(y, ys[0] - 1, -1) if px[x, yy][3] > 128),
                           px[x, ys[0]])
                px[x, y] = (src[0], src[1], src[2], 255)
            fixed += 1
    return fixed


def runs_of(flags, gap=2, min_len=1):
    on = [i for i, v in enumerate(flags) if v]
    if not on:
        return []
    out, cur = [], [on[0]]
    for i in on[1:]:
        if i - cur[-1] <= gap:
            cur.append(i)
        else:
            out.append(cur)
            cur = [i]
    out.append(cur)
    return [r for r in out if len(r) >= min_len]


def grid(im):
    """Row bands and the three slice columns.

    Rows are detected down the LEFT-CAP column only. Scanning the full width
    averages the bright gold rows together with the near-black slate ones and
    the slate PRESSED band drops below any usable threshold.
    """
    w, h = im.size
    px = im.load()
    probe = range(215, 385, 3)
    rows = [max(lum(px[x, y]) for x in probe) for y in range(h)]
    bands = runs_of([v > 22 for v in rows], gap=4, min_len=35)
    if len(bands) != len(VARIANTS) * len(STATES):
        raise SystemExit(f"expected 8 row bands, found {len(bands)}: "
                         f"{[(b[0], b[-1]) for b in bands]}")

    y0, y1 = bands[0][0], bands[0][-1]
    cols = [max(lum(px[x, y]) for y in range(y0, y1)) for x in range(w)]
    # min_len 150 drops the row caption ("Default", "Hover", ...) on the left,
    # which is ~86px wide against the slices' 180-731.
    groups = runs_of([v > 30 for v in cols], gap=12, min_len=150)
    if len(groups) != 3:
        raise SystemExit(f"expected 3 slice columns, found {len(groups)}: "
                         f"{[(g[0], g[-1]) for g in groups]}")
    return [(b[0], b[-1]) for b in bands], [(g[0], g[-1]) for g in groups]


def chevron_span(img):
    """Columns occupied by the ornament at the tile's top/bottom centre.

    It only intrudes into the outer thirds of the plaque's height, so profile
    each column over those bands. Then HIGH-PASS: the plaque is bowed, about 8
    levels brighter at the middle than at either end, and that bow dwarfs the
    ornament — scoring the raw profile against its median just flags both ends
    of the tile. Subtracting a wide box blur removes the bow and leaves the
    ornament as the one sharp local feature, measured at -8.5 levels against a
    texture floor of about 2.

    The peak is sought in the middle third only. The field's own cracks reach
    the same amplitude — on secondary/hover one at x=58 outscores the ornament
    — and cutting through a crack is fine; cutting through the ornament is not.
    Restricting the search says exactly that, instead of pretending the ornament
    is always the sheet's strongest local feature.
    """
    px = img.convert("RGB").load()
    w, h = img.size
    bands = list(range(int(h * 0.14), int(h * 0.34))) + \
            list(range(int(h * 0.66), int(h * 0.86)))
    prof = [sum(lum(px[x, y]) for y in bands) / len(bands) for x in range(w)]

    r = 40
    hp = [prof[x] - sum(prof[max(0, x - r):x + r + 1]) / len(prof[max(0, x - r):x + r + 1])
          for x in range(w)]
    mid = range(int(w * 0.40), int(w * 0.60))
    mx = max(mid, key=lambda x: abs(hp[x]))
    peak = abs(hp[mx])
    if peak < 4.0:
        return None
    lo = hi = mx
    while lo > 0 and abs(hp[lo - 1]) > peak * 0.35:
        lo -= 1
    while hi < w - 1 and abs(hp[hi + 1]) > peak * 0.35:
        hi += 1
    return lo, hi


def ramp(img, x0, width, rising):
    """Multiply a smoothstep alpha ramp into `img` over [x0, x0+width).

    Only the proof sheet uses this — in the browser the same two ramps are
    mask-image gradients, because they have to track the button's midpoint.
    Multiplied into the existing alpha rather than assigned, so the plaque's own
    antialiased top and bottom edges survive. Smoothstep rather than linear: two
    linear ramps crossfaded leave a visible kink where the derivatives meet.
    """
    w, h = img.size
    px = img.load()
    for x in range(w):
        t = min(1.0, max(0.0, (x - x0) / width))
        if not rising:
            t = 1.0 - t
        s = t * t * (3 - 2 * t)
        if s >= 1.0:
            continue
        for y in range(h):
            r, g, b, a = px[x, y]
            px[x, y] = (r, g, b, round(a * s))
    return img


def body_box(art):
    """Bbox of the solid plaque, ignoring any glow."""
    w, h = art.size
    px = art.load()
    cs = [x for x in range(w) if sum(1 for y in range(h) if px[x, y][3] > 200) > h * 0.5]
    rs = [y for y in range(h) if sum(1 for x in range(w) if px[x, y][3] > 200) > w * 0.5]
    return cs[0], rs[0], cs[-1] + 1, rs[-1] + 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("sheet")
    ap.add_argument("--preview", action="store_true")
    a = ap.parse_args()

    sheet = Image.open(a.sheet).convert("RGB")
    bands, colgroups = grid(sheet)
    print("row bands: " + ", ".join(f"{b[0]}-{b[1]}" for b in bands))
    print("columns:   " + ", ".join(f"{g[0]}-{g[1]}" for g in colgroups))

    # Cut every cell, remember its body box.
    cells = {}
    for bi, (by0, by1) in enumerate(bands):
        variant = VARIANTS[bi // len(STATES)]
        state = STATES[bi % len(STATES)]
        for part, (cx0, cx1) in zip(CELLS, colgroups):
            pad = 10
            crop = sheet.crop((max(0, cx0 - pad), max(0, by0 - pad),
                               min(sheet.width, cx1 + 1 + pad),
                               min(sheet.height, by1 + 1 + pad)))
            art = cut(crop)
            bb = art.getchannel("A").getbbox()
            art = art.crop(bb)
            cells[(variant, state, part)] = (art, body_box(art))

    # One body height for the whole sheet, so all 24 slices agree.
    body_h = max(b[3] - b[1] for _, b in cells.values())
    scale = OUT_H / body_h
    print(f"\nmax body height {body_h}px  ->  scaled x{scale:.3f} to {OUT_H}px (no padding)")

    OUT.mkdir(parents=True, exist_ok=True)
    written = 0

    def scaled_body(variant, state, part):
        art, (bx, by, bx1, by1) = cells[(variant, state, part)]
        # Crop to the body, so the outer edge of the crop IS the button edge and
        # the cap slices start on the ornament rather than on empty pixels.
        body = art.crop((bx, by, bx1, by1))
        return body.resize((max(1, round(body.width * scale)), OUT_H), Image.LANCZOS)

    for variant in VARIANTS:
        for state in SHIPPED:
            sc = scaled_body(variant, state, "centre")   # the middle tile
            inner = sc.crop((CAP_W, 0, sc.width - CAP_W, OUT_H))
            iw = inner.width

            # Both halves must clear the ornament at the tile's centre.
            ch = chevron_span(inner)
            if ch and (ch[0] < MID_W or ch[1] >= iw - MID_W):
                raise SystemExit(
                    f"MID_W {MID_W} eats the chevron at {ch[0]}-{ch[1]} of {iw} "
                    f"({variant} {state}); the most either half can take is "
                    f"{min(ch[0], iw - 1 - ch[1])}px")

            pieces = {
                "left": sc.crop((0, 0, CAP_W, OUT_H)),
                "right": sc.crop((sc.width - CAP_W, 0, sc.width, OUT_H)),
                # Column 0 of mid-left is the very next column after the left
                # cap's last, and the last column of mid-right is the one right
                # before the right cap's first. Exact continuations, no matching
                # pass needed — that is the whole point of cutting both from the
                # same tile at natural resolution.
                "mid-left": inner.crop((0, 0, MID_W, OUT_H)),
                "mid-right": inner.crop((iw - MID_W, 0, iw, OUT_H)),
            }

            # Same tile, so the bevel rows line up by construction; this catches
            # any horizontal gradient across the plaque that would show as a step.
            def col_mean(img, x):
                q = img.convert("RGB").load()
                return sum(lum(q[x, y]) for y in range(int(OUT_H * .15), int(OUT_H * .85)))
            gap_l = abs(col_mean(sc, CAP_W - 1) - col_mean(pieces["mid-left"], 0)) / (OUT_H * .7)
            gap_r = abs(col_mean(sc, sc.width - CAP_W)
                        - col_mean(pieces["mid-right"], MID_W - 1)) / (OUT_H * .7)

            for part, piece in pieces.items():
                solidify(piece)
                if not a.preview:
                    piece.save(OUT / f"button-{variant}-{state}-{part}.webp",
                               lossless=True, method=6)
                    written += 1
            where = f"chevron {ch[0]}-{ch[1]}" if ch else "no chevron"
            print(f"  {variant:9} {state:9} tile {sc.size} -> caps {CAP_W}x{OUT_H}, "
                  f"halves {MID_W}x{OUT_H} of {iw} ({where})  "
                  f"join mismatch L {gap_l:.1f} R {gap_r:.1f}")

    if written:
        kb = sum(f.stat().st_size for f in OUT.glob("button-*.webp")) / 1024
        print(f"\nwrote {written} slices, {kb:.1f} KB -> {OUT.relative_to(ROOT)}")

    # Proof: rebuild every state at several widths, composited exactly the way
    # the CSS does it, so a layering mistake shows here rather than in a browser.
    if a.preview:
        return
    widths = [140, 230, 340, 520]
    pad = 14
    rowh = OUT_H + pad
    rows = len(VARIANTS) * len(SHIPPED)
    proof = Image.new("RGBA", (sum(widths) + pad * (len(widths) + 1),
                               rowh * rows + pad), (0x0b, 0x12, 0x1c, 255))
    for i, variant in enumerate(VARIANTS):
        for j, state in enumerate(SHIPPED):
            y = pad + (i * len(SHIPPED) + j) * rowh
            # convert("RGBA") is required: a WebP saved without an alpha channel
            # loads as RGB and cannot serve as its own paste mask.
            def load(part):
                return Image.open(OUT / f"button-{variant}-{state}-{part}.webp").convert("RGBA")
            l, ml, mr, r = load("left"), load("mid-left"), load("mid-right"), load("right")
            x = pad
            for wpx in widths:
                proof.alpha_composite(compose(l, ml, mr, r, wpx), (x, y))
                x += wpx + pad
    out = ROOT / "_button_sheet_proof.png"
    proof.convert("RGB").save(out)
    print(f"proof -> {out.name}  widths {widths}")


def blit(dst, src, x):
    """alpha_composite that tolerates a source hanging off the left edge."""
    if x < 0:
        src = src.crop((-x, 0, src.width, src.height))
        x = 0
    if x >= dst.width or src.width <= 0:
        return
    dst.alpha_composite(src, (x, 0))


def compose(left, mid_l, mid_r, right, w):
    """Stack the four slices the way the stylesheet does, for the proof sheet.

    The caps go down first and everything else is CLIPPED to the span between
    them, inset by one pixel at each end so there is no subpixel gap. That clip
    is what lets the mids be laid down at natural size — they overhang, and the
    overhang is thrown away instead of burying a cap's ornament or filling in
    the chamfered corners that have to stay transparent.

    Inside the span, bottom to top: mid-left STRETCHED across the whole span so
    something opaque is always under everything, then the natural mid-left keyed
    to the left cap and fading out, then the natural mid-right keyed to the right
    cap and fading in. Both cap joins therefore see un-stretched art at every
    width; only the middle ever falls back to the stretched copy, and it is
    hidden under a crossfade at each end.
    """
    out = Image.new("RGBA", (w, OUT_H), (0, 0, 0, 0))
    out.alpha_composite(left, (0, 0))
    out.alpha_composite(right, (w - CAP_W, 0))

    sw = w - 2 * (CAP_W - 1)
    if sw <= 0:
        return out
    band = Image.new("RGBA", (sw, OUT_H), (0, 0, 0, 0))
    band.alpha_composite(mid_l.resize((sw, OUT_H), Image.LANCZOS), (0, 0))

    lay = Image.new("RGBA", (sw, OUT_H), (0, 0, 0, 0))
    blit(lay, mid_l, 0)
    y1 = min(sw, MID_W)
    band.alpha_composite(ramp(lay, y1 - FADE, FADE, rising=False))

    # mid-right's crossfade starts at its own left edge, but never left of the
    # midpoint: on a narrow button it would otherwise reach across and take over
    # the LEFT cap's join, which is the one thing this must not do.
    lay = Image.new("RGBA", (sw, OUT_H), (0, 0, 0, 0))
    blit(lay, mid_r, sw - MID_W)
    band.alpha_composite(ramp(lay, max(sw // 2, sw - MID_W), FADE, rising=True))

    out.alpha_composite(band, (CAP_W - 1, 0))
    return out


if __name__ == "__main__":
    main()
