#!/usr/bin/env python3
"""
Printed-part photos (v0.32.0, Printed_Part_Photos_Spec.md): raw phone photos in prints/ (private, gitignored) become the
public WebP files in media/photos/, with nothing in them but pixels.

  python tools/photo-clean.py [prints/crops.json] [--only name,name]

For each entry of the crop list: turn the photo upright (its rotation flag), convert its colours to plain sRGB, blur the
listed boxes and whatever is inside the listed outlines ("hide", for lettering beside a part), take dust specks out of the listed background boxes ("dust"), crop, shrink to maxEdge on the long side (an entry can set its own), a
light auto-levels, brighten the shadows if asked ("lift", 1 = as shot), and save as WebP from the pixels alone: no EXIF, GPS, XMP, ICC, maker notes, thumbnails or gain maps. Each file is checked before it is written, and one that
holds any of that is not saved. Needs Python 3 and Pillow (pip install pillow). node build.js never runs this; it only checks the results
(tools/image-meta.js).
"""
import io, json, os, sys
from PIL import Image, ImageCms, ImageDraw, ImageFilter, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "media", "photos")
SRGB = ImageCms.createProfile("sRGB")
ALLOWED_WEBP = {b"VP8 ", b"VP8L", b"VP8X", b"ALPH"}


def webp_chunks(b):
    if b[:4] != b"RIFF" or b[8:12] != b"WEBP":
        raise ValueError("not a WebP file")
    i, out = 12, []
    while i + 8 <= len(b):
        tag, n = b[i:i + 4], int.from_bytes(b[i + 4:i + 8], "little")
        out.append(tag)
        i += 8 + n + (n & 1)
    return out


def blur_radius(w, h, least):
    """Big lettering needs a bigger blur: a quarter of the area's short side, never under `least`."""
    return max(least, min(w, h) / 4)


def clean(entry, max_edge):
    with Image.open(os.path.join(ROOT, entry["src"])) as raw:
        icc = raw.info.get("icc_profile")
        im = ImageOps.exif_transpose(raw).convert("RGB")
    if icc:
        im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), SRGB, outputMode="RGB")
    for box in entry.get("blur", []):
        box = tuple(box)
        im.paste(im.crop(box).filter(ImageFilter.GaussianBlur(blur_radius(box[2] - box[0], box[3] - box[1], 14))), box[:2])
    for outline in entry.get("hide", []):  # lettering that a box can't cover without touching the part
        mask = Image.new("L", im.size, 0)
        ImageDraw.Draw(mask).polygon([tuple(p) for p in outline], fill=255)
        xs, ys = [p[0] for p in outline], [p[1] for p in outline]
        radius = blur_radius(max(xs) - min(xs), max(ys) - min(ys), 22)
        soft = im.filter(ImageFilter.GaussianBlur(radius)).point(lambda v: v * 0.4)  # darker too, so a blurred label doesn't glow
        im.paste(soft, (0, 0), mask.filter(ImageFilter.GaussianBlur(2)))
    for box in entry.get("dust", []):  # background only, never over a part: a wide median drops small bright specks
        box = tuple(box)
        im.paste(im.crop(box).filter(ImageFilter.MedianFilter(25)), box[:2])
    im = im.crop(tuple(entry["crop"]))
    im.thumbnail((max_edge, max_edge), Image.LANCZOS)
    im = ImageOps.autocontrast(im, cutoff=0.3, preserve_tone=True)
    lift = entry.get("lift", 1)
    if lift != 1:
        im = im.point([round(255 * (v / 255) ** (1 / lift)) for v in range(256)] * 3)
    clean_im = Image.frombytes("RGB", im.size, im.tobytes())  # a fresh image: only the pixels come across, never im.info
    path = os.path.join(OUT, entry["out"] + ".webp")
    buf = io.BytesIO()
    clean_im.save(buf, "WEBP", quality=75, method=6, exif=b"", icc_profile=None)
    data = buf.getvalue()
    bad = [c for c in webp_chunks(data) if c not in ALLOWED_WEBP]
    if bad:
        raise SystemExit(f"{path}: not saved, it would still hold {bad}")
    with open(path, "wb") as f:  # only once it has passed: media/photos/ is public
        f.write(data)
    return path, clean_im.size, len(data)


def main():
    args = sys.argv[1:]
    only = None
    if "--only" in args:
        k = args.index("--only"); only = set(args[k + 1].split(",")); del args[k:k + 2]
    with open(args[0] if args else os.path.join(ROOT, "prints", "crops.json"), encoding="utf8") as f:
        cfg = json.load(f)
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for e in cfg["photos"]:
        if only and e["out"] not in only:
            continue
        path, size, n = clean(e, e.get("maxEdge", cfg.get("maxEdge", 640)))
        total += n
        print(f"{os.path.relpath(path, ROOT)}  {size[0]}x{size[1]}  {n // 1024} KB")
    print(f"{total // 1024} KB in all. Add or update each one's line in media/photos/photos.json.")


if __name__ == "__main__":
    main()
