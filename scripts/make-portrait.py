"""
Makes the About section's two portrait layers from one photo, once:
  public/assets/about/portrait.webp          the real photo (the layer seen through the lens)
  public/assets/about/portrait-tritone.webp  the same crop as a vivid tritone in the site palette
  and an .avif of each (smaller; the page offers it first and falls back to the WebP)

Usage (Pillow and NumPy; neither is a dependency of the site itself):
  python scripts/make-portrait.py                      # the photo chosen in SHIPPED below
  python scripts/make-portrait.py evening --out DIR    # a preview of another photo, written to DIR

The crop, the face point and the source photo live in PORTRAITS. After changing which photo is
shipped, copy the printed face point into src/app/components/about/portrait.ts.
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PORTRAITS = {
    # The owner's graduation photo (public/assets/profile/azwad-profile.jpeg), shipped again from
    # 18 December 2026 by the owner's choice. The crop leaves out the people on the left of the
    # frame; the five groups of tiny distant figures at head height, which no crop can exclude,
    # are retouched out by RETOUCH (the background beside each, copied over it). The patches were
    # placed for this exact file (same pixels as the earlier copy in _reference/photos).
    "graduation": {
        "source": "public/assets/profile/azwad-profile.jpeg",
        "crop": (280, 620, 920, 1420),  # left, top, right, bottom in source pixels (4:5)
        "size": (640, 800),             # the crop's own resolution: never upscaled
        "face": (0.435, 0.255),         # the lens settles on the centre of the face (the nose)
        # (box to cover, in crop pixels; dx, dy to the background copied over it)
        "retouch": [
            ((166, 158, 226, 196), -56, 0),   # by the railing, left of the head: foliage to the left
            ((342, 146, 382, 192), 46, 0),    # on the steps, right of the head: foliage to the right
            ((536, 126, 580, 188), -46, 0),   # at the top of the steps: foliage to the left
            ((616, 150, 640, 186), -28, 0),   # at the right edge: the tree trunk to the left
            ((372, 210, 394, 246), -24, 0),   # seated on the lower steps: the plain steps to the left
        ],
        "sharpen": True,
    },
    # The evening portrait (public/assets/profile/azwad-profile.jpg), shipped until 18 December
    # 2026: higher resolution, eyes visible, no bystanders, so no retouching. The
    # crop gives the head a little room above it and keeps the lamp post on the right out of frame.
    "evening": {
        "source": "public/assets/profile/azwad-profile.jpg",
        "crop": (1469, 2480, 3101, 4520),
        "size": (800, 1000),
        "face": (0.48, 0.29),
    },
}
SHIPPED = "graduation"

# The tritone: indigo shadows, violet into orchid mids, champagne highlights (palette v2 tints).
RAMP = [
    (0.00, "#0d0c20"),
    (0.24, "#2d2b55"),
    (0.50, "#6a5acd"),
    (0.70, "#a678b9"),
    (0.90, "#f0d9b5"),
    (1.00, "#fff3dc"),
]
# Lifts the tone curve's midpoint down, so most of the picture sits in indigo, violet and
# orchid and only true highlights reach champagne (a bright overcast photo otherwise washes out).
GAMMA = 1.45
# Amber accents: strongly saturated warm areas (a red hood, a lamp) become amber light.
AMBER = "#f4a62a"
AMBER_HOT = "#ffc35d"
WEBP_QUALITY = 82
# AVIF beside each WebP (the page offers AVIF first): about half the bytes at the same look.
AVIF_QUALITY = 55
# The retouch's feathered edge, and the gentle sharpening of a phone photo that is shown a
# little larger than its own pixels on 2x screens.
RETOUCH_FEATHER = 2.5
UNSHARP = ImageFilter.UnsharpMask(radius=1.4, percent=70, threshold=2)


def retouch(photo: Image.Image, patches: list) -> Image.Image:
    """Covers each box with the background beside it (shifted by dx, dy), feathered at its edges
    so no seam shows. Returns a new image."""
    result = photo.copy()
    for (left, top, right, bottom), dx, dy in patches:
        pad = 4  # the feather needs a little room around the box
        box = (left - pad, top - pad, min(right + pad, photo.width), bottom + pad)
        source = photo.crop((box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy))
        mask = Image.new("L", source.size, 0)
        mask.paste(255, (pad, pad, right - left + pad, bottom - top + pad))
        mask = mask.filter(ImageFilter.GaussianBlur(RETOUCH_FEATHER))
        result.paste(source, box[:2], mask)
    return result


def hex_rgb(value: str) -> np.ndarray:
    value = value.lstrip("#")
    return np.array([int(value[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def gradient_map(lum: np.ndarray) -> np.ndarray:
    stops = np.array([s for s, _ in RAMP], dtype=np.float32)
    colours = np.stack([hex_rgb(c) for _, c in RAMP])
    out = np.empty(lum.shape + (3,), dtype=np.float32)
    for channel in range(3):
        out[..., channel] = np.interp(lum, stops, colours[:, channel])
    return out


def warm_accent_mask(rgb: np.ndarray) -> np.ndarray:
    """1 where a pixel is a saturated red to orange (not skin), 0 elsewhere, softened."""
    hsv = np.asarray(Image.fromarray(rgb.astype(np.uint8)).convert("HSV"), dtype=np.float32) / 255
    hue, sat, val = hsv[..., 0] * 360, hsv[..., 1], hsv[..., 2]
    warm = ((hue < 50) | (hue > 330)).astype(np.float32)  # reds, oranges, warm lamp light
    strength = np.clip((sat - 0.5) / 0.25, 0, 1) * np.clip((val - 0.25) / 0.2, 0, 1) * warm
    mask = Image.fromarray((strength * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))
    return np.asarray(mask, dtype=np.float32) / 255


def tritone(photo: Image.Image) -> Image.Image:
    rgb = np.asarray(photo, dtype=np.float32)
    grey = ImageOps.autocontrast(photo.convert("L"), cutoff=1)
    grey = grey.filter(ImageFilter.UnsharpMask(radius=3, percent=60, threshold=2))
    lum = np.asarray(grey, dtype=np.float32) / 255
    lum = lum ** GAMMA
    lum = lum * lum * (3 - 2 * lum) * 0.6 + lum * 0.4  # a gentle S-curve: vivid, not crushed
    mapped = gradient_map(lum)
    mask = warm_accent_mask(rgb)[..., None]
    accent = hex_rgb(AMBER) + (hex_rgb(AMBER_HOT) - hex_rgb(AMBER)) * lum[..., None]
    out = mapped * (1 - mask) + accent * mask
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("portrait", nargs="?", default=SHIPPED, choices=sorted(PORTRAITS))
    parser.add_argument("--out", default=os.path.join(ROOT, "public", "assets", "about"))
    args = parser.parse_args()

    spec = PORTRAITS[args.portrait]
    source = Image.open(os.path.join(ROOT, spec["source"]))
    source = ImageOps.exif_transpose(source).convert("RGB")
    photo = source.crop(spec["crop"]).resize(spec["size"], Image.LANCZOS)
    photo = retouch(photo, spec.get("retouch", []))
    if spec.get("sharpen"):
        photo = photo.filter(UNSHARP)

    os.makedirs(args.out, exist_ok=True)
    real_path = os.path.join(args.out, "portrait.webp")
    tone_path = os.path.join(args.out, "portrait-tritone.webp")
    # Saved without metadata: no EXIF, no location, nothing but pixels.
    tone = tritone(photo)
    photo.save(real_path, "WEBP", quality=WEBP_QUALITY, method=6)
    tone.save(tone_path, "WEBP", quality=WEBP_QUALITY, method=6)
    avif_paths = [path[: -len(".webp")] + ".avif" for path in (real_path, tone_path)]
    photo.save(avif_paths[0], "AVIF", quality=AVIF_QUALITY, speed=4)
    tone.save(avif_paths[1], "AVIF", quality=AVIF_QUALITY, speed=4)

    for path in (real_path, tone_path, *avif_paths):
        print(f"{path}: {spec['size'][0]}x{spec['size'][1]}, {os.path.getsize(path) / 1024:.0f} kB")
    print(f"face point: x {spec['face'][0]}, y {spec['face'][1]}")


if __name__ == "__main__":
    main()
