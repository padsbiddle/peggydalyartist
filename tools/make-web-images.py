#!/usr/bin/env python3
"""
Make web copies of Peggy's scans and photos.

Put full-size scans and photos in the `originals/` folder (it is never published),
then run from the site folder:

    python3 tools/make-web-images.py

Each image is saved to `images/` as a JPEG:
  - resized so its longest side is 2000 px (sharp on screens, poor for large prints)
  - converted to sRGB so colours look right in browsers
  - stamped with Peggy Daly as artist and copyright holder
  - stripped of everything else, including phone GPS location
  - plus two smaller copies (800 and 1200 px) in images/sizes/, so phones load fast

Existing web copies are skipped unless the original is newer.
Options: --size 1600 for a smaller long edge, --quality 85 (default 86), --force to redo all.

Needs Python 3 and Pillow:  python3 -m pip install Pillow
"""
import argparse
import io
import sys
from pathlib import Path

try:
    from PIL import Image, ImageCms, ImageOps
except ImportError:
    sys.exit("Pillow is not installed. Run:  python3 -m pip install Pillow")

ARTIST = "Peggy Daly"
COPYRIGHT = "Copyright (c) Peggy Daly. All rights reserved."  # EXIF only allows plain ASCII
SMALL_SIZES = (800, 1200)  # also saved to images/sizes/ as <name>-800.jpg, <name>-1200.jpg
EXTENSIONS = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"}

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "originals"
DST = ROOT / "images"
THUMBS = DST / "thumbs"   # small copies (400 px) used by the paintings spreadsheet
THUMB_SIZE = 400


def to_srgb(img):
    icc = img.info.get("icc_profile")
    if img.mode not in ("RGB", "CMYK", "L"):
        img = img.convert("RGB")
    if icc:
        try:
            src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            dst = ImageCms.createProfile("sRGB")
            return ImageCms.profileToProfile(img, src, dst, outputMode="RGB")
        except Exception as e:
            print(f"    (colour profile ignored: {e})")
    return img.convert("RGB")


def process(path, size, quality):
    out = DST / (path.stem.lower().replace(" ", "-") + ".jpg")
    with Image.open(path) as img:
        img = ImageOps.exif_transpose(img)          # respect phone rotation
        img = to_srgb(img)
        img.thumbnail((size, size), Image.LANCZOS)  # only ever shrinks

        exif = Image.Exif()                         # fresh EXIF: nothing else carried over
        exif[0x013B] = ARTIST                       # Artist
        exif[0x8298] = COPYRIGHT                    # Copyright
        srgb = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
        img.save(out, "JPEG", quality=quality, optimize=True, progressive=True,
                 subsampling="4:4:4", exif=exif.tobytes(), icc_profile=srgb)
        # Smaller copies for phones, tablets and the gallery grid.
        (DST / "sizes").mkdir(exist_ok=True)
        for w in SMALL_SIZES:
            small = img.copy()
            small.thumbnail((w, w), Image.LANCZOS)
            small.save(DST / "sizes" / f"{out.stem}-{w}.jpg", "JPEG", quality=82, optimize=True,
                       progressive=True, exif=exif.tobytes(), icc_profile=srgb)
    kb = out.stat().st_size // 1024
    print(f"  {path.name} -> images/{out.name}  ({img.width}x{img.height}, {kb} KB)")
    make_thumb(out)


def make_thumb(web_copy):
    THUMBS.mkdir(exist_ok=True)
    with Image.open(web_copy) as img:
        img.thumbnail((THUMB_SIZE, THUMB_SIZE), Image.LANCZOS)
        img.save(THUMBS / web_copy.name, "JPEG", quality=80, optimize=True, progressive=True)


def main():
    ap = argparse.ArgumentParser(description="Make web copies of scans and photos.")
    ap.add_argument("--size", type=int, default=2000, help="longest side in pixels (default 2000)")
    ap.add_argument("--quality", type=int, default=86, help="JPEG quality 1-95 (default 86)")
    ap.add_argument("--force", action="store_true", help="remake every web copy")
    args = ap.parse_args()

    if not SRC.is_dir():
        SRC.mkdir()
        sys.exit(f"Created {SRC}. Put the full-size scans and photos there and run this again.")
    DST.mkdir(exist_ok=True)

    files = sorted(p for p in SRC.iterdir() if p.suffix.lower() in EXTENSIONS)
    if not files:
        sys.exit(f"No images found in {SRC}.")
    print(f"Making web copies (longest side {args.size} px):")
    for p in files:
        out = DST / (p.stem.lower().replace(" ", "-") + ".jpg")
        if out.exists() and not args.force and out.stat().st_mtime >= p.stat().st_mtime:
            if not (THUMBS / out.name).exists():
                make_thumb(out)
                print(f"  {p.name}: up to date, thumbnail added")
            else:
                print(f"  {p.name}: up to date, skipped")
            continue
        try:
            process(p, args.size, args.quality)
        except Exception as e:
            print(f"  {p.name}: could not process ({e})")
    print("Done. Use the images/... names in content.json.")


if __name__ == "__main__":
    main()
