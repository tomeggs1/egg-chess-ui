"""Cut a puzzle-status badge out of its flat backing.

    python scripts/cutout-status-icon.py puzzle-status-complete
    python scripts/cutout-status-icon.py "puzzle-status-*" --preview

Reads  src/assets/images/<stem>.png
Writes src/assets/images/<stem>.webp   (RGBA, cropped to the badge)

TWO METHODS, CHOSEN FROM THE ART'S OWN SHAPE

A circle can be cut EXACTLY: alpha from the distance to a fitted centre gives a clean
antialiased edge, discards the drop shadow by construction, and leaves no fringe to unmix.
That beats keying, and most of these badges are circles.

Not all of them. `current` is a shield, and a circular fit takes its widest point and clips
the tips flat. So the shape is measured and a non-circular badge falls back to keying the
backing — a coverage ramp on distance-from-backing, a flood from the border so enclosed
detail survives, and an unmix of the partial pixels. Which path ran is printed per file,
because the wrong one produces a plausible-looking badge with its edges shaved off.

EVERYTHING HERE IS MEASURED, AND EACH OF THESE WAS A BUG FIRST

  * The BACKING may be dark or light. The first batch sat on near-black; a redraw arrived on
    near-white (247). An earlier version found the badge as "the brightest pixels", on the
    theory that a metallic rim is the brightest thing — on the white version that found the
    background and fitted a circle to the whole canvas. Distance from the MEASURED backing
    is polarity-free, and needs no rim at all (the redraw has none).
  * The CENTRE is the midpoint of the subject's bounding box, not the centroid of its
    pixels. These badges are lit from above, so a centroid is dragged upward — measured
    4.5px on a 65px badge, enough that the fitted circle ran off the top and the disc came
    out clipped flat.
  * The RADIUS is the MEDIAN radius per angle, not the maximum. A drop shadow is far from a
    light backing, so it joins the subject and inflates the maximum (measured 68.5 against a
    true 64), pulling the shadow back into the supposedly shadow-free cut.
"""

import argparse
import math
import pathlib
import statistics
from collections import deque

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
IM = ROOT / "src" / "assets" / "images"
PROOF = ROOT / "_status_icon_proof.png"

# Minimum channel-sum distance (0-765) from the backing for a pixel to count as subject.
# The floor matters: these are drawn with a soft shadow AND some vignetting in the backing
# itself (measured: a border alone varies by up to 45), so a lower threshold keeps the
# shadow as a grey ghost.
FLOOR = 45.0

# How much the subject's boundary radius may vary with angle and still be treated as a
# circle. Measured: circles 0.09-0.12, the shield 0.27.
ROUNDNESS_LIMIT = 0.18

# Angular bins for the radius profile. 48 is ~7.5 degrees — fine enough to see a shield's
# notches, coarse enough that every bin has pixels on a 60px badge.
BINS = 48

# Width of the antialiased band at a fitted circle's edge, in px. A hair over one pixel:
# enough to avoid a stair-stepped edge, tight enough not to soften the rim.
FEATHER = 1.2

# Grown onto the fitted radius, so a rim's outermost dark outline is not shaved off. The
# shrink loop below takes it back off again if it lets backing in.
RADIUS_PAD = 1.5

# Multiplier on the subject threshold for the mask the CIRCLE IS FITTED TO — see the note at
# the fit. 3x is enough to drop a drop shadow while keeping every pixel of the badge.
FIT_STRICTNESS = 3

# Backing pixels allowed inside the fitted disc, as a fraction of its area. Not zero: a
# handful of pixels at the antialiased boundary are unavoidable, and demanding zero shrinks
# the badge for no visible gain.
LEAK_TOLERANCE = 0.002

# How far the keying ramp runs past FLOOR, for the silhouette path.
SPAN = 2.2

# Most alpha a pixel OUTSIDE the mask may keep, and only if it borders the mask. The ramp on
# its own would repaint a trimmed artifact at partial alpha; this confines the ramp's job to
# the one pixel of antialiasing at a real edge.
EDGE_ALPHA_CAP = 0.85

# Lines adjacent to an edge-touching line that are trimmed along with it.
#
# The artifact's SOLID rows reach the canvas edge exactly and are easy to spot; its antialiased
# top and bottom rows stop 4-7px short and are not. Widening the "touching" test to a margin
# instead was tried and is worse than useless: at 6px it started clipping the legitimate outer
# rows of the badges with only ~2px of clear space, shrinking one from r=27.5 to r=24.0 and
# pushing its measured roundness to the edge of being mistaken for a non-circle. Growing from
# exact contact only affects art that actually has an artifact.
TRIM_GROW = 3

# Outline points further than this fraction of the radius from the fitted circle are dropped
# and the circle refitted. 0.06 is wide enough to keep a normal antialiased outline, tight
# enough to reject a protruding artifact.
TRIM_FRACTION = 0.06
TRIM_PASSES = 3

# --- rim repair ---------------------------------------------------------------------
# The annulus treated as "the rim", as a fraction of the radius.
RIM_INNER = 0.82
# An angular sector this much darker than the ring's median is taken to be damage.
RIM_DARK_RATIO = 0.55
# Having found damage, it is grown into adjacent sectors down to this looser ratio — see the
# hysteresis note in repair_rim.
RIM_GROW_RATIO = 0.88
# ...but only if the damage is at most this fraction of the ring. More than that and the rim
# is simply dark, not damaged, and mirroring would be vandalism.
RIM_MAX_DAMAGE = 0.25


def backing_of(px, w, h):
    """Median border colour, and a robust estimate of how far the border strays from it.

    Median + 3*MAD rather than a percentile, matching cutout-theme-icons: MAD ignores a
    contaminated tail, so art running off the edge of the canvas cannot inflate the
    tolerance and eat the badge.
    """
    ring = [px[x, y] for x in range(w) for y in (0, h - 1)]
    ring += [px[x, y] for y in range(h) for x in (0, w - 1)]
    bg = tuple(sorted(c[i] for c in ring)[len(ring) // 2] for i in range(3))
    d = sorted(dist(c, bg) for c in ring)
    med = d[len(d) // 2]
    dev = sorted(abs(v - med) for v in d)
    return bg, med + 3 * dev[len(dev) // 2]


def dist(c, bg):
    return abs(c[0] - bg[0]) + abs(c[1] - bg[1]) + abs(c[2] - bg[2])


def lum(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def subject_mask(px, w, h, bg, d0):
    """Every pixel belonging to the badge, as a grid of booleans.

    Found by flooding the BACKING from the border and taking the complement, not by
    thresholding directly. The difference matters for a dark badge on a dark backing: its
    interior is within the threshold of the backing, so a direct threshold returns a hollow
    ring and any shape measured from it is wrong. The flood cannot reach an interior
    enclosed by the badge's own rim.
    """
    near = [[dist(px[x, y], bg) <= d0 for x in range(w)] for y in range(h)]
    outside = [[False] * w for _ in range(h)]
    q = deque()

    def seed(x, y):
        if near[y][x] and not outside[y][x]:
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
            if 0 <= nx < w and 0 <= ny < h and not outside[ny][nx] and near[ny][nx]:
                outside[ny][nx] = True
                q.append((nx, ny))
    return [[not outside[y][x] for x in range(w)] for y in range(h)]


def trim_edge_touch(mask, w, h):
    """Cut away subject that reaches the canvas edge, and report how much was removed.

    The badges are exported with clear space around them, so anything touching the edge is not
    part of the badge. One shield arrived with a horizontal rod behind it, visible only as two
    stubs at the far left and right at mid-height — attached to the shield, so no connectivity
    test separates them, and only ~20px tall, so no erosion removes them without rounding the
    shield's point.

    Rows (and columns) that reach an edge are clipped to a span INTERPOLATED from their nearest
    clean neighbours. Clipping to the badge's global bounds was tried first and left a 6px nub:
    the shield is widest at its shoulders (x=9) but has tapered to x=12 by the rod's rows, so
    the global minimum is too generous exactly where the artifact is. Interpolating between the
    clean rows above and below tracks the taper.

    Width-based outlier detection was tried first and rejected: a shield legitimately doubles
    in width across its shoulders (72px to 140px in four rows), so any "this row is much wider
    than its neighbours" rule flags the shoulders too.
    """
    def spans(get, n, m):
        out = {}
        for i in range(n):
            js = [j for j in range(m) if get(i, j)]
            if js:
                out[i] = (js[0], js[-1])
        return out

    def clip(spans_by_line, size, touching, write):
        """Clip each touching line to the span INTERPOLATED from its nearest clean neighbours."""
        clean = sorted(i for i in spans_by_line if i not in touching)
        if not clean:
            return 0
        removed = 0
        for i in sorted(touching):
            if i not in spans_by_line:
                continue
            before = [c for c in clean if c < i]
            after = [c for c in clean if c > i]
            a = before[-1] if before else after[0]
            b = after[0] if after else before[-1]
            if a == b:
                lo, hi = spans_by_line[a]
            else:
                t = (i - a) / (b - a)
                lo = spans_by_line[a][0] + t * (spans_by_line[b][0] - spans_by_line[a][0])
                hi = spans_by_line[a][1] + t * (spans_by_line[b][1] - spans_by_line[a][1])
            removed += write(i, math.floor(lo), math.ceil(hi))
        return removed

    rows = spans(lambda y, x: mask[y][x], h, w)
    cols = spans(lambda x, y: mask[y][x], w, h)
    # Exact contact, then grown — see TRIM_GROW.
    touching_rows = {y for y, (lo, hi) in rows.items() if lo == 0 or hi == w - 1}
    touching_cols = {x for x, (lo, hi) in cols.items() if lo == 0 or hi == h - 1}
    touching_rows |= {y + d for y in set(touching_rows) for d in range(-TRIM_GROW, TRIM_GROW + 1)}
    touching_cols |= {x + d for x in set(touching_cols) for d in range(-TRIM_GROW, TRIM_GROW + 1)}

    def clear_row(y, lo, hi):
        n = 0
        for x in range(w):
            if mask[y][x] and not (lo <= x <= hi):
                mask[y][x] = False
                n += 1
        return n

    def clear_col(x, lo, hi):
        n = 0
        for y in range(h):
            if mask[y][x] and not (lo <= y <= hi):
                mask[y][x] = False
                n += 1
        return n

    removed = clip(rows, h, touching_rows, clear_row)
    removed += clip(cols, w, touching_cols, clear_col)
    return mask, removed


def fit(mask, w, h):
    """Centre, radius and roundness of the badge. See the module docstring for each choice."""
    pixels = [(x, y) for y in range(h) for x in range(w) if mask[y][x]]
    if not pixels:
        return None
    xs = [x for x, _ in pixels]
    ys = [y for _, y in pixels]
    cx = (min(xs) + max(xs)) / 2
    cy = (min(ys) + max(ys)) / 2

    # Outermost subject pixel per angular bin — the boundary, sampled around the badge.
    far = [0.0] * BINS
    for x, y in pixels:
        angle = math.atan2(y + 0.5 - cy, x + 0.5 - cx)
        far[int((angle + math.pi) / (2 * math.pi) * BINS) % BINS] = max(
            far[int((angle + math.pi) / (2 * math.pi) * BINS) % BINS],
            math.hypot(x + 0.5 - cx, y + 0.5 - cy),
        )
    reached = [d for d in far if d > 0]
    if not reached:
        return None
    roundness = (max(reached) - min(reached)) / max(reached)
    return cx, cy, statistics.median(reached), roundness


def boundary(mask, w, h):
    """First and last subject pixel of every row and column — the badge's outline."""
    pts = []
    for y in range(h):
        xs = [x for x in range(w) if mask[y][x]]
        if xs:
            pts += [(xs[0], y), (xs[-1], y)]
    for x in range(w):
        ys = [y for y in range(h) if mask[y][x]]
        if ys:
            pts += [(x, ys[0]), (x, ys[-1])]
    return pts


def kasa(pts):
    """Kasa algebraic circle fit: the circle minimising squared residuals.

    Shared idea with cutout-title-badge, which fits the same way. Alone it is NOT robust —
    every point pulls it — which is what `fit_circle` wraps it in trimming for.
    """
    n = len(pts)
    sx = sy = sxx = syy = sxy = sxz = syz = sz = 0.0
    for x, y in pts:
        z = x * x + y * y
        sx += x
        sy += y
        sz += z
        sxx += x * x
        syy += y * y
        sxy += x * y
        sxz += x * z
        syz += y * z
    a = [[sxx, sxy, sx, -sxz], [sxy, syy, sy, -syz], [sx, sy, n, -sz]]
    for i in range(3):  # Gaussian elimination with partial pivoting
        pivot = max(range(i, 3), key=lambda r: abs(a[r][i]))
        a[i], a[pivot] = a[pivot], a[i]
        for r in range(3):
            if r != i and a[i][i]:
                f = a[r][i] / a[i][i]
                for c in range(i, 4):
                    a[r][c] -= f * a[i][c]
    d, e, f = (a[i][3] / a[i][i] for i in range(3))
    cx, cy = -d / 2, -e / 2
    return cx, cy, math.sqrt(max(0.0, cx * cx + cy * cy - f))


def fit_circle(pts):
    """Kasa fit, then refit without the points that disagree with it. Returns the fit and
    how many points were rejected.

    THE TRIMMING IS THE POINT. One source arrived with a dark stub protruding from the right
    side of the disc — a rendering artifact, but subject as far as any key is concerned. It
    dragged a plain fit's centre 1.7px off, which is enough to clip the opposite edge of the
    disc while leaving background inside the circle on the stub's side.

    A protrusion is a small minority of an outline, so residual-based trimming removes it and
    the refit lands on the true circle. The reject count is reported: a handful is an artifact
    being dropped, a large fraction means the shape is not really a circle.
    """
    kept = pts
    cx, cy, r = kasa(kept)
    for _ in range(TRIM_PASSES):
        trimmed = [(x, y) for x, y in kept if abs(math.hypot(x - cx, y - cy) - r) <= TRIM_FRACTION * r]
        if len(trimmed) < len(pts) * 0.5 or len(trimmed) == len(kept):
            break
        kept = trimmed
        cx, cy, r = kasa(kept)
    return cx, cy, r, len(pts) - len(kept)


def repair_rim(im, px, w, h, cx, cy, r):
    """Replace a damaged arc of the rim with its MIRROR IMAGE across the badge's vertical axis.

    One source arrived with a dark stub protruding from the right of the disc. Cutting the
    circle removes the part outside the radius, but the part overlapping the rim is inside it
    and survives as a dark notch — no cut can help, because those are the badge's own pixels.

    The mirror is the right repair for these badges specifically: they are lit from above, so
    the rim's appearance varies with HEIGHT, not with side. Reflecting x about the centre lands
    on a pixel at the same height with the same lighting, where rotating would not. It is only
    applied to angular sectors measurably darker than the rest of the ring, and only if the
    damage is a small minority of it — a legitimately shadowed rim is uniform enough to pass
    both tests.

    OPT-IN, and a last resort. Getting the RADIUS right removed the artifact this was written
    for — the stub lay outside the badge's true edge all along, and the reason it survived was a
    fitted radius that was a few pixels too generous. With that fixed, this fired on two badges
    that did not need it, mirroring 80-90 degree arcs of legitimately dark lower rim and leaving
    them visibly lopsided. Prefer fixing the fit; reach for this only when a badge really does
    carry damage inside its own edge.

    Returns the repaired pixel accessor and a description, or (px, None) if nothing was wrong.
    """
    # Mean luminance of the outer annulus, per angular bin.
    total = [0.0] * BINS
    count = [0] * BINS
    for y in range(h):
        for x in range(w):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if RIM_INNER * r <= d <= r:
                i = int((math.atan2(y + 0.5 - cy, x + 0.5 - cx) + math.pi) / (2 * math.pi) * BINS) % BINS
                total[i] += lum(px[x, y])
                count[i] += 1
    means = [total[i] / count[i] if count[i] else 0.0 for i in range(BINS)]
    typical = statistics.median([m for m in means if m > 0])

    # HYSTERESIS, not a single threshold. Damage does not have a hard edge: the stub's core
    # measured 0.21 of the ring's median while the bins either side of it measured 0.61-0.85,
    # so one cut at 0.55 flagged the core alone and left a visible half-repaired notch beside
    # the repair. A strict threshold DETECTS, then a loose one GROWS outward from what was
    # detected — so an adjacent dip is only treated as damage if it is next to real damage.
    damaged = {i for i, m in enumerate(means) if count[i] and m < typical * RIM_DARK_RATIO}
    if not damaged or len(damaged) > BINS * RIM_MAX_DAMAGE:
        return px, None
    grew = True
    while grew:
        grew = False
        for i in list(damaged):
            for j in ((i - 1) % BINS, (i + 1) % BINS):
                if j not in damaged and count[j] and means[j] < typical * RIM_GROW_RATIO:
                    damaged.add(j)
                    grew = True
    if len(damaged) > BINS * RIM_MAX_DAMAGE:
        return px, None

    # One more bin either side, so the seam into the repaired arc is not visible.
    damaged |= {(i - 1) % BINS for i in damaged} | {(i + 1) % BINS for i in damaged}

    out = im.copy()
    op = out.load()
    fixed = 0
    for y in range(h):
        for x in range(w):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if d > r:
                continue
            i = int((math.atan2(y + 0.5 - cy, x + 0.5 - cx) + math.pi) / (2 * math.pi) * BINS) % BINS
            if i not in damaged:
                continue
            mx = round(2 * cx - x - 1)  # reflect about the vertical axis through the centre
            if 0 <= mx < w:
                op[x, y] = px[mx, y]
                fixed += 1
    degrees = round(len(damaged) * 360 / BINS)
    return out.load(), f"repaired a {degrees} degree arc ({fixed}px) by mirroring"


def cut_circle(px, w, h, cx, cy, r):
    """Alpha from the distance to the centre. Exact, and no fringe to unmix."""
    out = Image.new("RGBA", (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            # Pixel CENTRES, hence the +0.5: sampling at the corner shifts the whole disc up
            # and left by half a pixel, which is visible at this size.
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            alpha = max(0.0, min(1.0, (r - d) / FEATHER + 0.5))
            if alpha > 0:
                op[x, y] = (*px[x, y], round(alpha * 255))
    # Square crop centred on the circle, so the badge is exactly centred in its box and CSS
    # can size it with one number.
    half = math.ceil(r)
    return out.crop((round(cx - half), round(cy - half), round(cx + half), round(cy + half)))


def near_subject(mask, x, y, w, h):
    """True if any 8-neighbour is subject — the band where an antialiased edge may live."""
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and mask[ny][nx]:
                return True
    return False


def cut_silhouette(px, w, h, bg, d0, inside):
    """Key the backing, for a badge that is not a circle. Cropped to the alpha bounds.

    `inside` is passed in rather than recomputed, so the cut uses the SAME mask the shape was
    measured from — including any edge-touching artifact already trimmed off it.
    """
    d1 = d0 * SPAN
    soft = [[min(1.0, max(0.0, (dist(px[x, y], bg) - d0) / (d1 - d0))) for x in range(w)] for y in range(h)]

    out = Image.new("RGBA", (w, h))
    op = out.load()
    partials = 0
    for y in range(h):
        for x in range(w):
            # The trimmed mask is authoritative: a pixel it excludes gets nothing, or the
            # coverage ramp would paint the artifact straight back in.
            a = 1.0 if inside[y][x] else min(soft[y][x], EDGE_ALPHA_CAP if near_subject(inside, x, y, w, h) else 0.0)
            if a <= 0:
                continue
            c = px[x, y]
            if a < 1.0:
                partials += 1
                # Unmix, or the edge carries the backing's colour — which on a dark-backed
                # source paints a dark rim over whatever the badge is placed on.
                c = tuple(min(255, max(0, round((c[i] - (1 - a) * bg[i]) / a))) for i in range(3))
            op[x, y] = (*c, round(a * 255))

    # Threshold, not getbbox(): getbbox counts any alpha above zero, so a film of alpha-1
    # would make the crop a no-op.
    box = out.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    return (out.crop(box) if box else out), partials


def cut(path, repair_rim_damage=False):
    """Cut a badge, choosing the method from its own shape."""
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    bg, spread = backing_of(px, w, h)
    d0 = max(FLOOR, spread * 1.6)

    mask, trimmed = trim_edge_touch(subject_mask(px, w, h, bg, d0), w, h)
    fitted = fit(mask, w, h)
    if not fitted:
        print(f"  !! {path.stem}: no badge found against backing {bg} — skipped")
        return None, None
    _, _, _, roundness = fitted

    if roundness > ROUNDNESS_LIMIT:
        # The cut uses a STRICT mask, whatever the backing. Two jobs, two thresholds:
        #
        #   * the loose mask (above) decides the SHAPE, and has to be generous or a dark badge on
        #     a dark backing is not detected at all;
        #   * the cut needs the badge's antialiased edge pixels to come out PARTIALLY transparent,
        #     because that is what lets them be unmixed — an edge pixel is a blend of badge and
        #     backing, and shipping it fully opaque means shipping the backing's colour in it.
        #
        # Making this conditional on a light backing was tried, on the theory that a shadow is
        # the only thing worth excluding and a shadow against black is black. It was worse: the
        # loose mask swallowed the whole edge as opaque and the gold rim came out with a dark
        # speckled fringe on any surface lighter than the source's own backing. That fringe is
        # precisely the defect cutout-theme-icons documents.
        #
        # 3x is NOT right for every subject, and this script is the wrong tool when it is not.
        # Delicate art whose dark detail is enclosed by lighter detail comes out hollow: the flood
        # leaks through the enclosing strokes' own antialiasing and empties the interior it should
        # have protected. A filigree divider did exactly that, and lowering the multiplier only
        # traded the hollow for hard edges, because the coverage ramp is anchored at the same
        # threshold as the mask and nothing then lands in the partial band. Use
        # cutout-theme-icons for that kind of art.
        strict, _ = trim_edge_touch(subject_mask(px, w, h, bg, d0 * FIT_STRICTNESS), w, h)
        out, partials = cut_silhouette(px, w, h, bg, d0, strict)
        how = f"silhouette  roundness {roundness:.2f}  backing {bg}  {partials} edge px"
        return out, how + (f"  trimmed {trimmed}px reaching the canvas edge" if trimmed else "")

    # Fitted on a STRICT mask, then shrunk against the loose one. Two different jobs need two
    # different thresholds, and using one for both is what produced a white ring:
    #
    #   * the loose mask (above) decides the SHAPE. It has to be generous or a dark badge on a
    #     dark backing goes undetected.
    #   * the fit needs the badge ALONE. On a light backing the drop shadow is far from the
    #     backing too, so the loose mask includes it — which pulled the centre 3px down (76.4
    #     against a true 73.1) and inflated the radius, so the cut clipped the top of the badge
    #     and admitted a crescent of shadow and white backing at the bottom. A shadow is much
    #     closer to the backing than the badge is, so tripling the threshold excludes it.
    cx, cy, r, rejected = fit_circle(boundary(subject_mask(px, w, h, bg, d0 * FIT_STRICTNESS), w, h))
    r += RADIUS_PAD

    # Then shrink until the disc contains no pixel the FLOOD proved to be outside the badge.
    #
    # Solving for the actual requirement, rather than trusting the fitted radius: a radius even
    # a pixel too large shows as a bright ring on a light backing, and no threshold predicts
    # the right value reliably across art with soft glows. "Outside" comes from the flood, not
    # from a colour test, which is what lets this work on the near-black badge whose interior
    # matches its own backing.
    while r > 2:
        leaked = total = 0
        for y in range(h):
            for x in range(w):
                if math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r:
                    total += 1
                    if not mask[y][x]:
                        leaked += 1
        if leaked <= total * LEAK_TOLERANCE:
            break
        r -= 0.5

    repair = None
    if repair_rim_damage:
        px, repair = repair_rim(im, px, w, h, cx, cy, r)


    # CLAMPED to the canvas, rather than left to run off it.
    #
    # Art drawn edge-to-edge (one source has a 125x128 badge in a 127x130 canvas) leaves no
    # room for the pad, and an unclamped circle gets shaved into flat left and right sides —
    # a disc with two straight edges, which looks broken. Clamping costs a pixel or two of
    # the outer rim and keeps it ROUND, which is much the lesser loss. Still warned about,
    # because re-exporting with clear space is the actual fix.
    room = min(cx, cy, w - cx, h - cy)
    if r > room:
        print(f"  !! {path.stem}: badge fills its {w}x{h} canvas — radius clamped {r:.1f} -> "
              f"{room:.1f}, losing {r - room:.1f}px of rim. Re-export with ~6px clear space.")
        r = room
    how = f"circle  r {r:.1f}  roundness {roundness:.2f}  {rejected} outline px rejected"
    if repair:
        how += "  " + repair
    return cut_circle(px, w, h, cx, cy, r), how


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="+", help="file stems under src/assets/images (globs allowed)")
    ap.add_argument("--quality", type=int, default=90,
                    help="WebP quality. Higher than painted art: a metallic rim at 36px shows "
                         "lossy ringing readily")
    ap.add_argument("--max-width", type=int, default=0,
                    help="downscale to at most this width (0 = keep native). These render at "
                         "36px, so 96-144 is ample and anything larger is paid for unseen")
    ap.add_argument("--repair", action="store_true",
                    help="mirror-repair a damaged arc of the rim. OFF by default — see repair_rim "
                         "for why it is a last resort rather than routine")
    ap.add_argument("--preview", action="store_true",
                    help="write a proof sheet over dark, white and magenta, at full size and at "
                         "the 36px these render at. Magenta is what exposes a fringe")
    a = ap.parse_args()

    paths = []
    for name in a.names:
        matches = sorted(IM.glob(f"{name}.png"))
        if not matches:
            print(f"  !! no match for {name}.png")
        paths += matches

    cuts = []
    for src in paths:
        out, how = cut(src, a.repair)
        if out is None:
            continue
        native = out.size
        if a.max_width and out.width > a.max_width:
            out = out.resize((a.max_width, round(out.height * a.max_width / out.width)), Image.LANCZOS)
        dest = src.with_suffix(".webp")
        out.save(dest, "WEBP", quality=a.quality, method=6)
        shape = f"{native[0]}x{native[1]}" + ("" if out.size == native else f" -> {out.width}x{out.height}")
        before = src.stat().st_size / 1024
        after = dest.stat().st_size / 1024
        print(f"  {src.stem}: {how}  -> {shape}  {before:.1f} KB -> {after:.1f} KB")
        cuts.append(out)

    if a.preview and cuts:
        pad, small = 14, 36
        cell = max(c.width for c in cuts) + small + pad * 3
        row = pad + max(c.height for c in cuts) + pad
        backings = [(26, 22, 18), (255, 255, 255), (255, 0, 255)]
        sheet = Image.new("RGB", (cell * len(cuts) + pad, row * len(backings)))
        for bi, colour in enumerate(backings):
            sheet.paste(Image.new("RGB", (sheet.width, row), colour), (0, bi * row))
            for i, c in enumerate(cuts):
                x = pad + i * cell
                y = bi * row + pad
                sheet.paste(c, (x, y), c)
                # Also at the size it actually renders, where a defect either shows or does
                # not matter.
                thumb = c.resize((small, round(small * c.height / c.width)), Image.LANCZOS)
                sheet.paste(thumb, (x + c.width + pad, y), thumb)
        sheet.save(PROOF)
        print(f"  proof -> {PROOF.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
