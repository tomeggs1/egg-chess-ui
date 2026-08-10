"""Re-encode large opaque artwork as WebP, keeping full resolution.

    python scripts/webp-art.py opening-hall-background
    python scripts/webp-art.py opening-hall-background --quality 90
    python scripts/webp-art.py "*-background" --dry-run

Reads  src/assets/images/<name>.png
Writes src/assets/images/<name>.webp

For big painted scenes — card and page backgrounds — as opposed to the cutout-*
scripts, which exist to CREATE transparency on screenshot crops. This one changes
neither the alpha nor the pixel dimensions; it only re-encodes. Keep the .png as
the source of truth (it is the only lossless copy once this has run).

Why lossy and not lossless: measured on the first of these, a 1058x1487 scene,
lossless WebP was 1.6 MB against the PNG's 2.1 MB — a 22% saving, still far too
heavy for a card. At q=85 it is 204 KB (10x smaller) with an RMSE of 3.0 on a
0-255 scale, which on painted art is invisible. That also puts it in the same band
as the existing large art in this folder (100-240 KB).

Resolution is deliberately NOT reduced. These want to stay sharp if a card grows,
on a 3x display, or if the art is later reused at hero size — and the lossy
re-encode already does the heavy lifting on file size.
"""

import argparse
import math
import pathlib

from PIL import Image, ImageChops

ROOT = pathlib.Path(__file__).resolve().parent.parent
IM = ROOT / "src" / "assets" / "images"


def flatten(im):
    """Composite over mid-grey so the error metric sees BOTH colour and alpha.

    Comparing RGBA directly would miss alpha error entirely, and comparing the raw
    RGB would count changes hidden under transparent pixels (which the encoder is
    free to discard). Mid-grey rather than black or white so neither a lightening
    nor a darkening shift is flattered.
    """
    if "A" not in im.getbands():
        return im.convert("RGB")
    base = Image.new("RGB", im.size, (128, 128, 128))
    base.paste(im, (0, 0), im)
    return base


def error_vs(original, encoded):
    """Mean / max / RMS per-pixel error, as a sanity check on the quality choice."""
    diff = ImageChops.difference(flatten(original), flatten(encoded)).convert("L")
    data = list(diff.get_flattened_data() if hasattr(diff, "get_flattened_data") else diff.getdata())
    n = len(data)
    return sum(data) / n, max(data), math.sqrt(sum(v * v for v in data) / n)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="+", help="file stems under src/assets/images (globs allowed)")
    ap.add_argument("--quality", type=int, default=85,
                    help="WebP quality; 85 is the measured sweet spot for painted art")
    ap.add_argument("--max-width", type=int, default=0,
                    help="downscale to at most this width (0 = keep native). Use for art "
                         "rendered small, where native resolution is paid for and never seen")
    ap.add_argument("--trim-alpha", type=int, default=8,
                    help="alpha at or below which a pixel counts as empty for --trim (default 8)")
    ap.add_argument("--trim", action="store_true",
                    help="crop away fully transparent margin first. Use when the art is laid out "
                         "and centred by CSS: dead canvas makes a box larger than what it shows, so "
                         "centring the box does not centre the art, and two assets with different "
                         "margins line up differently")
    ap.add_argument("--dry-run", action="store_true", help="report sizes without writing")
    a = ap.parse_args()

    paths = []
    for name in a.names:
        matches = sorted(IM.glob(f"{name}.png"))
        if not matches:
            print(f"  !! no match for {name}.png")
        paths += matches

    for src in paths:
        im = Image.open(src)
        # Alpha is PRESERVED, not flattened. WebP does lossy RGB alongside an alpha
        # channel, so a cut-out overlay (the hall banners) re-encodes here just like
        # an opaque background does.
        #
        # The earlier guard here tested `im.info["transparency"]`, which only PNG
        # palette/tRNS images set — a straight RGBA PNG slipped past it and got
        # convert("RGB")'d, silently compositing the art onto black. Test the bands.
        im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        if a.trim and "A" in im.getbands():
            # Threshold the alpha before measuring. Image.getbbox() treats ANY
            # non-zero alpha as content, and these banners carry a film of alpha==1
            # across the entire canvas — invisible, but enough to make getbbox()
            # return the whole image and the trim a no-op. That left one banner with
            # 174px of dead margin below its art (18% of its height), so centring the
            # element sat the art visibly high.
            mask = im.getchannel("A").point(lambda v: 255 if v > a.trim_alpha else 0)
            box = mask.getbbox()
            if box:
                im = im.crop(box)
        native = im.size
        if a.max_width and im.width > a.max_width:
            im = im.resize((a.max_width, round(im.height * a.max_width / im.width)), Image.LANCZOS)
        dest = src.with_suffix(".webp")
        before = src.stat().st_size / 1024

        if a.dry_run:
            import io
            buf = io.BytesIO()
            im.save(buf, "WEBP", quality=a.quality, method=6)
            after = len(buf.getvalue()) / 1024
            encoded = Image.open(io.BytesIO(buf.getvalue()))
        else:
            im.save(dest, "WEBP", quality=a.quality, method=6)
            after = dest.stat().st_size / 1024
            encoded = Image.open(dest)

        mean, mx, rmse = error_vs(im, encoded)
        shape = (f"{im.width}x{im.height} kept" if im.size == native
                 else f"{native[0]}x{native[1]} -> {im.width}x{im.height}")
        print(f"  {src.stem}: {shape}  q={a.quality}  "
              f"{before:.1f} KB -> {after:.1f} KB ({before / after:.1f}x)  "
              f"error mean {mean:.2f} max {mx} rmse {rmse:.2f}"
              + ("   [dry run]" if a.dry_run else ""))


if __name__ == "__main__":
    main()
