"""Slice a hand-authored sprite sheet of elixir item icons into individual,
trimmed, size-capped webp files.

    python scripts/slice-elixir-icons.py <sheet.png> <code1> <code2> ...
    python scripts/slice-elixir-icons.py <sheet.png> --split X <code1> <code2> ...

Reads a single PNG with N icons laid out left-to-right on a transparent
background, separated by gaps in the alpha channel (auto-detected — no fixed
grid assumed, since the source icons aren't equal width). Two icons whose
glow/aura effects overlap enough that the alpha channel never fully drops to
zero between them will be found as one merged segment; pass `--split X`,
where X is the pixel column to cut that merged segment at (find it by eye, or
by scanning the sheet's alpha profile for the local minimum between the two),
to force it into two. Only one `--split` is supported per run — if two
different pairs both need it, do two passes over disjoint code subsets.

Writes src/assets/images/elixir-items/{code}.webp for each icon, in the same
left-to-right order as the codes given on the command line, each:

  - trimmed to its own opaque bounding box (plus a small uniform margin)
  - downscaled (never upscaled) so neither dimension exceeds MAX_PX, aspect
    ratio preserved
  - saved as lossless webp, matching the rest of the app's raster art

Re-run with a new sheet and the same code order to regenerate.
"""

import pathlib
import sys

import numpy as np
from PIL import Image

MAX_PX = 80
MARGIN = 6  # px of transparent padding kept around each icon's trimmed content


def find_segments(alpha: np.ndarray) -> list[tuple[int, int]]:
    colmax = alpha.max(axis=0)
    cols = np.where(colmax > 10)[0]
    if len(cols) == 0:
        raise SystemExit("no opaque content found in sheet")
    segments = []
    start = cols[0]
    prev = cols[0]
    for x in cols[1:]:
        if x - prev > 1:
            segments.append((start, prev))
            start = x
        prev = x
    segments.append((start, prev))
    return segments


def trim(im: Image.Image) -> Image.Image:
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im


def apply_split(segments: list[tuple[int, int]], split_x: int) -> list[tuple[int, int]]:
    for i, (x0, x1) in enumerate(segments):
        if x0 < split_x < x1:
            return segments[:i] + [(x0, split_x - 1), (split_x, x1)] + segments[i + 1 :]
    raise SystemExit(f"--split {split_x} doesn't fall inside any detected segment: {segments}")


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    args = sys.argv[1:]
    split_x = None
    if args[0] == "--split":
        split_x = int(args[1])
        args = args[2:]
    sheet_path = pathlib.Path(args[0]).expanduser()
    codes = args[1:]

    root = pathlib.Path(__file__).resolve().parent.parent
    out_dir = root / "src" / "assets" / "images" / "elixir-items"
    out_dir.mkdir(parents=True, exist_ok=True)

    im = Image.open(sheet_path).convert("RGBA")
    alpha = np.array(im.split()[-1])
    segments = find_segments(alpha)
    if split_x is not None:
        segments = apply_split(segments, split_x)

    if len(segments) != len(codes):
        raise SystemExit(f"found {len(segments)} icon(s) in sheet but {len(codes)} code(s) given: {segments}")

    for (x0, x1), code in zip(segments, codes):
        col_slice = im.crop((x0, 0, x1 + 1, im.height))
        icon = trim(col_slice)
        w, h = icon.size
        padded = Image.new("RGBA", (w + MARGIN * 2, h + MARGIN * 2), (0, 0, 0, 0))
        padded.paste(icon, (MARGIN, MARGIN))

        scale = min(1.0, MAX_PX / max(padded.width, padded.height))
        if scale < 1.0:
            new_size = (round(padded.width * scale), round(padded.height * scale))
            padded = padded.resize(new_size, Image.LANCZOS)

        dest = out_dir / f"{code}.webp"
        padded.save(dest, lossless=True, method=6)
        print(f"{code}: {segments and (x1 - x0 + 1)}px wide source -> {padded.size} -> {dest.relative_to(root)}")


if __name__ == "__main__":
    main()
