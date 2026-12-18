"""
Makes the projects carousel's slide images, once, from the screenshots in public/assets/projects:
each is cropped to 16:10, has any personal or third-party detail blurred, and is saved as AVIF and
WebP at two widths in public/assets/projects/slides/, without metadata.

Usage (Pillow; not a dependency of the site itself):
  python scripts/make-project-shots.py           # the screenshots
  python scripts/make-project-shots.py --code    # only the code panels (below)

The code panels: the WebGL carousel draws every card from an image, so the two projects whose
slide is a code panel get one too. scripts/code-shots/{id}.png are 1440x900 renders of those panels
as the site draws them (made with Playwright from the built page); --code saves them as
{id}-code-800 (AVIF and WebP). The CSS carousel keeps drawing the panels as live text.
"""
import os
import sys

from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE_DIR = os.path.join(ROOT, "public", "assets", "projects")
OUT_DIR = os.path.join(SOURCE_DIR, "slides")
CODE_DIR = os.path.join(ROOT, "scripts", "code-shots")
CODE_SHOTS = ("ai-engineering", "uav-fyp")

ASPECT = 16 / 10
WIDTHS = (800, 1440)  # the small one for phones, the large one for 2x screens on desktop
AVIF_QUALITY = 60
WEBP_QUALITY = 80
BLUR_RADIUS = 9

# name: (source file, 16:10 crop box in source pixels, boxes to blur before cropping)
SHOTS = {
    "u4b": ("u4b-dashboard.png", (0, 0, 1455, 909), []),
    # The app's opening screen, as it really looks (nothing altered).
    "masjid": ("masjid.png", (0, 38, 1264, 828), []),
    "cubex-website": ("cubex-website.png", (150, 0, 1589, 899), []),
    "vms": ("vms-home.png", (0, 0, 1275, 797), []),
    # The signed-in user's phone number in the header is blurred (and the crop leaves it out too).
    "cubexhome": ("cubexhome-security-dashboard.png", (0, 0, 1384, 865), [(1680, 82, 1800, 106)]),
}


def blur_boxes(image: Image.Image, boxes: list[tuple]) -> Image.Image:
    """Returns a copy with each box blurred beyond reading, or, for a box ending in "fill", painted
    over in the colour just outside its top-left corner (for text on a flat background)."""
    result = image.copy()
    for spec in boxes:
        box = tuple(spec[:4])
        if spec[-1] == "fill":
            result.paste(result.getpixel((box[0] - 4, box[1] - 4)), box)
        else:
            result.paste(result.crop(box).filter(ImageFilter.GaussianBlur(BLUR_RADIUS)), box)
    return result


def save(sized: Image.Image, stem: str) -> None:
    for ext, kwargs in (("avif", {"quality": AVIF_QUALITY}), ("webp", {"quality": WEBP_QUALITY, "method": 6})):
        path = os.path.join(OUT_DIR, f"{stem}.{ext}")
        sized.save(path, ext.upper(), **kwargs)
        print(f"{os.path.relpath(path, ROOT)}: {sized.width}x{sized.height}, {os.path.getsize(path) / 1024:.0f} kB")


def code_shots() -> None:
    for name in CODE_SHOTS:
        shot = Image.open(os.path.join(CODE_DIR, f"{name}.png")).convert("RGB")
        if abs(shot.width / shot.height - ASPECT) > 0.01:
            raise SystemExit(f"{name}: render is not 16:10")
        save(shot.resize((WIDTHS[0], round(WIDTHS[0] / ASPECT)), Image.LANCZOS), f"{name}-code-{WIDTHS[0]}")


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    if "--code" in sys.argv:
        code_shots()
        return
    for name, (file, crop, boxes) in SHOTS.items():
        source = Image.open(os.path.join(SOURCE_DIR, file)).convert("RGB")
        shot = blur_boxes(source, boxes).crop(crop)
        ratio = shot.width / shot.height
        if abs(ratio - ASPECT) > 0.01:
            raise SystemExit(f"{name}: crop is {ratio:.3f}, not 16:10")
        for width in WIDTHS:
            w = min(width, shot.width)
            sized = shot.resize((w, round(w / ASPECT)), Image.LANCZOS)
            for ext, kwargs in (("avif", {"quality": AVIF_QUALITY}), ("webp", {"quality": WEBP_QUALITY, "method": 6})):
                path = os.path.join(OUT_DIR, f"{name}-{width}.{ext}")
                sized.save(path, ext.upper(), **kwargs)
                print(f"{os.path.relpath(path, ROOT)}: {sized.width}x{sized.height}, {os.path.getsize(path) / 1024:.0f} kB")


if __name__ == "__main__":
    main()
