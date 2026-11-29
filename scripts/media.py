#!/usr/bin/env python3
"""Build the web media in public/media/ from the source files in media-src/.

    python3 scripts/media.py            # everything
    python3 scripts/media.py hero-voice # one asset

For each asset the licensed original in media-src/licensed/ wins; until it exists, the iStock comp in
media-src/comps/ (watermarked, for layout only) is used. To swap in a licensed file, save it as
media-src/licensed/<name>.jpg (or .mp4 for the film) and run this script again. Nothing else changes:
the page references the same file names.

The iStock asset behind each name is listed in docs/photos.md.
"""
import os, subprocess, sys
from PIL import Image, ImageChops, ImageEnhance, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "media-src")
OUT = os.path.join(ROOT, "public", "media")

# crop = (left, top, right, bottom) as fractions of the source frame; widths are output widths in px.
# grade = how hard the shared night grade pulls this photo (0 leaves it as shot); the three come from
# different shoots, and one grade is what makes them read as one floor.
PHOTOS = {
    # the night shift (direction: "The floor at 3 a.m.", .impeccable/surfaces/index-html.md)
    "night-portrait": {"crop": (0, 0, 1, 1), "widths": [960, 1600, 2400], "grade": 0.6},       # hero: on a call
    "night-lamp":     {"crop": (0.28, 0, 1, 1), "widths": [800, 1200, 1600], "grade": 0.8},    # the people, beside the points
    "night-smile":    {"crop": (0, 0, 1, 1), "widths": [960, 1600, 2400], "grade": 1.0},       # the close
}

NIGHT = (12, 18, 34)  # the page's night navy, washed into the shadows


def night_grade(im, k):
    """One grade for every photo: a little less exposure and saturation, warm highlights pulled
    toward neutral, and the page's navy washed into the shadows."""
    if k <= 0:
        return im
    im = ImageEnhance.Color(im).enhance(1 - 0.14 * k)
    im = ImageEnhance.Brightness(im).enhance(1 - 0.07 * k)
    r, g, b = im.split()
    r = r.point(lambda v: v * (1 - 0.07 * k))
    b = b.point(lambda v: min(255, v * (1 + 0.04 * k)))
    im = Image.merge("RGB", (r, g, b))
    shadows = im.convert("L").point(lambda v: int(255 * (1 - v / 255) ** 2 * 0.55 * k))
    return Image.composite(Image.new("RGB", im.size, NIGHT), im, shadows)

FILMS = {}


def source(name, exts):
    for folder in ("licensed", "comps"):
        for ext in exts:
            p = os.path.join(SRC, folder, name + ext)
            if os.path.exists(p):
                return p, folder
    raise SystemExit(f"missing source for {name}: put it in media-src/licensed/{name}{exts[0]}")


def build_photo(name, spec):
    path, folder = source(spec.get("src", name), (".jpg", ".jpeg", ".png", ".webp"))
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    l, t, r, b = spec["crop"]
    W, H = im.size
    im = im.crop((round(l * W), round(t * H), round(r * W), round(b * H)))
    im = night_grade(im, spec.get("grade", 0))
    for w in spec["widths"]:
        ow = min(w, im.width)
        oh = round(im.height * ow / im.width)
        out = im.resize((ow, oh), Image.LANCZOS)
        dest = os.path.join(OUT, f"{name}-{w}.webp")
        out.save(dest, "WEBP", quality=80, method=6)
    print(f"{name:14} {folder:8} {im.width}x{im.height} -> {', '.join(str(w) for w in spec['widths'])}")


def build_film(name, spec):
    path, folder = source(name, (".mp4", ".mov"))
    l, t, r, b = spec["crop"]
    w = spec["width"]
    vf = f"crop=iw*{r - l}:ih*{b - t}:iw*{l}:ih*{t},scale={w}:-2:flags=lanczos,fps=25"
    mp4 = os.path.join(OUT, f"{name}.mp4")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(spec.get("start", 0)), "-t", str(spec.get("length", 30)), "-i", path, "-vf", vf, "-an", "-c:v", "libx264",
                    "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4], check=True)
    poster = os.path.join(OUT, f"{name}-poster.jpg")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "1.2", "-i", mp4, "-frames:v", "1", "-q:v", "3", poster], check=True)
    Image.open(poster).save(poster.replace(".jpg", ".webp"), "WEBP", quality=78, method=6)
    os.remove(poster)
    print(f"{name:14} {folder:8} film -> {os.path.getsize(mp4) // 1024} KB")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = set(sys.argv[1:])
    for n, s in PHOTOS.items():
        if not only or n in only:
            build_photo(n, s)
    for n, s in FILMS.items():
        if not only or n in only:
            build_film(n, s)
