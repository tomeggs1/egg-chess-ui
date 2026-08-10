"""Cut the flat background off an Academy position diagram.

    python scripts/cutout-position.py rook-endgame
    python scripts/cutout-position.py "*"              # every diagram in the folder
    python scripts/cutout-position.py rook-endgame --preview

Reads  src/assets/images/academy-positions/<stem>.png
Writes src/assets/images/academy-positions/<stem>.webp   (RGBA, trimmed)

These are generated board diagrams, shown inside a tooltip whose paper is SURFACE_BLACK.

The field is keyed by DISTANCE FROM THE MEASURED FIELD COLOUR, not by absolute
luminance. The first batch all sat on near-white (254) so a luminance ramp worked, and
the script was written that way — then a batch arrived on near-BLACK (5,5,4) and the
ramp treated the entire image as art: nine files, zero pixels keyed, a silent no-op
that "succeeded". Distance from the measured field handles both polarities with one
rule, and needs no guess about which way round a source is.

DARK-FIELD SOURCES ARE NOT KEYED AT ALL — they are CROPPED TO THEIR BOARD.

Two separate reasons, and both are about the same batch of art. Those sources are not
bare diagrams: they are finished cards, with a gilt outer frame, their own title
("FORK") and their own caption below the board.

  * Keying them is impossible, not merely awkward. The card's interior panel is
    (14,14,10) against a (4,4,3) field — the same colour — so the border flood tunnels
    through the frame's dark grooves into the card and turns the title and caption panel
    semi-transparent (measured: 58,415 partial pixels on `fork`, with the page showing
    through). No tolerance fixes that; there is no colour difference to key on, only
    geometry. It also tripled the file size, all of it alpha noise.

  * The title and caption must GO. The tooltip already draws the theme's name in gilt
    and its own blurb underneath, so the card's versions are a duplicate title plus a
    second sentence saying the same thing — and at the 200px render width the caption is
    ~8px tall, so it is unreadable noise rather than legible duplication.

So the board is located by its own parchment (see crop_board) and everything else is
discarded, leaving the annotated board — the arrows and highlights, which are the part
that says something the sentence cannot. The result is opaque, which is correct: the
board's surround is already the tooltip's own paper.

Two things it does beyond keying, on light-field sources:

  * The edge is UNMIXED. An edge pixel is a blend of art and field; left at partial
    alpha it carries the field's colour, which on a white-field source paints a bright
    rim around the frame on the tooltip's near-black paper. That defect is invisible
    while authoring (the source sits on white) and glaring in the app — hence
    --preview, which composites over dark.

  * The faint cast shadow around a white-field frame (measured at 246-250 against 254)
    is keyed OUT rather than preserved. It is a shadow drawn for a white page; on a
    dark surface it is a grey halo.

Diagrams are NOT normalised to a common size or aspect. The tooltip sizes them by
width and lets the height follow, so a diagram that is not square is fine — see
AcademyThemeTooltip.
"""

import argparse
import pathlib
from collections import deque

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
IM = ROOT / "src" / "assets" / "images" / "academy-positions"
PROOF = ROOT / "_position_proof.png"

# Where the ramp starts, as a channel-sum distance from the field colour (0-765).
#
# FLOOR is the minimum, so a perfectly flat field still gets a usable tolerance; above
# that the ramp scales with how much the field itself varies. 24 clears the faint cast
# shadow on a white-field source (which sits ~18 away) without touching a real edge.
#
# SPAN multiplies the start to get the end of the ramp. Wide enough that a 1px
# antialias band lands inside it, narrow enough that the frame's own shaded side does
# not: on these sources the frame is 400-600 away from the field.
FLOOR = 24.0
SPAN = 3.0


def dist(c, bg):
    """Channel-sum distance from the field. Polarity-free, unlike a luminance ramp."""
    return abs(c[0] - bg[0]) + abs(c[1] - bg[1]) + abs(c[2] - bg[2])


def field_stats(px, w, h):
    """The field colour, and a robust estimate of how far the border strays from it.

    Measured, not assumed: a generated image is not exactly #ffffff (these are 253-254)
    or exactly black (5,5,4), and unmixing against the wrong field leaves a tint.

    Median + 3*MAD for the spread rather than a percentile, matching
    cutout-theme-icons.py: MAD ignores a contaminated tail, so art running off the
    edge of the canvas cannot inflate the tolerance and eat the frame.
    """
    ring = [px[x, y] for x in range(w) for y in (0, h - 1)]
    ring += [px[x, y] for y in range(h) for x in (0, w - 1)]
    bg = tuple(sorted(c[i] for c in ring)[len(ring) // 2] for i in range(3))
    d = sorted(dist(c, bg) for c in ring)
    med = d[len(d) // 2]
    dev = sorted(abs(v - med) for v in d)
    return bg, med + 3 * dev[len(dev) // 2]


def lum(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


# --- Board detection, for the card-style sources ------------------------------------
#
# The board is found from its own surface, by profiling how much of each row and column
# is board-coloured and taking the largest contiguous band.
#
# BOARD: a pixel is board if its DARKEST channel clears this. 45 admits BOTH square
#        colours — measured: light squares min=106, dark squares min=59 — and rejects
#        the card panel (10) and the board's own edge (12). Counting only the light
#        squares was tried first and failed: a row crosses four of each, so the profile
#        dipped wherever an arrow covered one, and the band fragmented.
#
# FILL_ROW / FILL_COL: the fraction of a row (column) that must be board. They differ
#        because the board is not centred in a square canvas — it spans ~80% of the
#        width but only ~56% of the height, so one threshold cannot serve both axes.
#
# CLOSE: gaps this small are filled before the band is measured. Arrows, glows and rank
#        boundaries interrupt a profile for a few pixels; without closing, four of the
#        eighteen sources fragmented (one to 104x142). Must stay well under the ~27px
#        gap between the card's gilt frame and the board — at 20 it bridges that gap and
#        six sources swallow the frame.
#
# PAD:   grown back afterwards, to keep the board's own dark edge and the glow that
#        highlighted squares throw just outside it.
BOARD = 45
FILL_ROW = 0.5
FILL_COL = 0.35
CLOSE = 12
PAD = 8

# A detected board is rejected if it falls outside these. Cropping to a sliver is worse
# than not cropping, because a sliver still looks like a deliberate image — so a failure
# has to be loud. Measured across the 18 sources: 1.28-1.43 aspect, width 0.79-0.84 of
# the canvas.
MIN_ASPECT, MAX_ASPECT = 1.15, 1.6
MIN_WIDTH_FRACTION = 0.7


def close_gaps(flags, k):
    """Fill False runs shorter than k that have True on both sides. See CLOSE."""
    f = list(flags)
    n = len(f)
    i = 0
    while i < n:
        if f[i]:
            i += 1
            continue
        j = i
        while j < n and not f[j]:
            j += 1
        if i > 0 and j < n and j - i < k:
            for t in range(i, j):
                f[t] = True
        i = j
    return f


def longest_run(flags):
    """Start and end of the longest contiguous True run."""
    best = cur = None
    for i, on in enumerate([*flags, False]):
        if on and cur is None:
            cur = i
        elif not on and cur is not None:
            if best is None or i - cur > best[1] - best[0]:
                best = (cur, i)
            cur = None
    return best


def crop_board(im, px, w, h, stem):
    """Reduce a card to just its annotated board. See the dark-field note above."""
    board = [[min(px[x, y]) > BOARD for x in range(w)] for y in range(h)]
    rows = longest_run(close_gaps([sum(r) > FILL_ROW * w for r in board], CLOSE))
    cols = longest_run(close_gaps([sum(board[y][x] for y in range(h)) > FILL_COL * h for x in range(w)], CLOSE))
    if not rows or not cols:
        print(f"  !! {stem}: no board found, leaving the card whole")
        return im
    bw, bh = cols[1] - cols[0], rows[1] - rows[0]
    aspect = bw / bh if bh else 0
    if not (MIN_ASPECT < aspect < MAX_ASPECT) or bw < MIN_WIDTH_FRACTION * w:
        print(f"  !! {stem}: board looks wrong ({bw}x{bh}, aspect {aspect:.2f}) — "
              f"leaving the card whole. Check the source, or the constants above.")
        return im
    return im.crop((max(0, cols[0] - PAD), max(0, rows[0] - PAD),
                    min(w, cols[1] + PAD), min(h, rows[1] + PAD)))


def cut(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    bg, spread = field_stats(px, w, h)

    # Coverage 0..1. 1 = fully art.
    d0 = max(FLOOR, spread * 1.5)
    d1 = d0 * SPAN

    # A dark field means a card-style source: crop to its board and leave it opaque
    # rather than keying it. See the module docstring.
    if lum(bg) < 40:
        return crop_board(im, px, w, h, path.stem), bg, spread, 0
    soft = [[min(1.0, max(0.0, (dist(px[x, y], bg) - d0) / (d1 - d0))) for x in range(w)] for y in range(h)]

    # Flood from the border through anything not fully opaque, so the board's pale
    # cream squares — enclosed by the opaque frame — are never treated as field even
    # though they are light. Without this the key would eat half the board.
    outside = [[False] * w for _ in range(h)]
    q = deque()

    def seed(x, y):
        if soft[y][x] < 0.98 and not outside[y][x]:
            outside[y][x] = True
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not outside[ny][nx] and soft[ny][nx] < 0.98:
                outside[ny][nx] = True
                q.append((nx, ny))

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
                partials += 1
                # Unmix: the pixel is a*art + (1-a)*field, so recover the art.
                # Straight-alpha output, which is what WebP and the browser expect.
                c = tuple(min(255, max(0, round((c[i] - (1 - a) * bg[i]) / a))) for i in range(3))
            op[x, y] = (*c, round(a * 255))

    # Trim on a THRESHOLD, not getbbox(): getbbox counts any alpha above zero, and a
    # film of alpha-1 across the canvas (which these generators do produce) makes it a
    # no-op. That bit the hall banners; do not repeat it.
    mask = out.getchannel("A").point(lambda v: 255 if v > 8 else 0)
    box = mask.getbbox()
    if box:
        out = out.crop(box)
    return out, bg, spread, partials


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="+", help="file stems in academy-positions (globs allowed)")
    ap.add_argument("--max-width", type=int, default=400,
                    help="downscale to at most this width. The tooltip renders these at "
                         "200px, so 400 covers a 2x display exactly")
    ap.add_argument("--quality", type=int, default=88,
                    help="WebP quality. Higher than the 85 used for painted scenes: these "
                         "carry hard edges (piece outlines, square boundaries) where lossy "
                         "ringing is visible")
    ap.add_argument("--preview", action="store_true",
                    help="also write a proof sheet over DARK and over a checkerboard. The "
                         "white-fringe defect this script exists to prevent is invisible "
                         "against white, which is what the source sits on")
    a = ap.parse_args()

    paths = []
    for name in a.names:
        matches = sorted(IM.glob(f"{name}.png"))
        if not matches:
            print(f"  !! no match for {name}.png")
        paths += matches

    cuts = []
    for src in paths:
        out, bg, spread, partials = cut(src)
        native = out.size
        if a.max_width and out.width > a.max_width:
            out = out.resize((a.max_width, round(out.height * a.max_width / out.width)), Image.LANCZOS)
        dest = src.with_suffix(".webp")
        out.save(dest, "WEBP", quality=a.quality, method=6)
        before = src.stat().st_size / 1024
        after = dest.stat().st_size / 1024
        shape = f"{native[0]}x{native[1]}" + ("" if out.size == native else f" -> {out.width}x{out.height}")
        print(f"  {src.stem}: field {bg} +/-{spread:.0f}  {shape}  {partials} edge px  "
              f"{before:.0f} KB -> {after:.1f} KB ({before / after:.0f}x)")
        cuts.append(out)

    if a.preview and cuts:
        pad, cols = 12, min(3, len(cuts))
        cw = max(c.width for c in cuts) + pad
        ch = max(c.height for c in cuts) + pad
        rows = (len(cuts) + cols - 1) // cols
        # Top half over the tooltip's own near-black; bottom half over a checkerboard,
        # which shows any residual partial alpha as a visible pattern through the art.
        sheet = Image.new("RGB", (cw * cols + pad, (ch * rows + pad) * 2), (14, 12, 10))
        check = Image.new("RGB", (sheet.width, sheet.height // 2), (60, 60, 60))
        cp = check.load()
        for y in range(check.height):
            for x in range(check.width):
                if ((x // 16) + (y // 16)) % 2:
                    cp[x, y] = (130, 130, 130)
        sheet.paste(check, (0, sheet.height // 2))
        for i, c in enumerate(cuts):
            x = pad + (i % cols) * cw
            y = pad + (i // cols) * ch
            # A dark-field cut is opaque RGB, so it has no mask to paste through.
            mask = c if "A" in c.getbands() else None
            sheet.paste(c, (x, y), mask)
            sheet.paste(c, (x, y + sheet.height // 2), mask)
        sheet.save(PROOF)
        print(f"  proof -> {PROOF.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
