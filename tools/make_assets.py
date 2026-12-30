"""Rebuilds public/img from the product mockup and the site's own photos.
Usage: python tools/make_assets.py <sunkool-stats-main/public>"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "img"
SITE = Path(sys.argv[1])
mock = Image.open(ROOT / "tools" / "mockup.webp").convert("RGB")


def unwrap(img, cx, r, top, bottom, curve, name, w=640, h=2048):
    """Flattens the visible half of a photographed cylinder into a label texture."""
    a = np.asarray(img, dtype=np.float32)
    theta = np.radians(np.linspace(-86, 86, w))
    v = np.linspace(0, 1, h)[:, None]
    x = np.broadcast_to(cx + r * np.sin(theta), (h, w))
    y = top + (bottom - top) * v + curve * (1 - np.cos(theta)) * (1 - 2 * v)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    out = (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (
        a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy
    im = Image.fromarray(out.clip(0, 255).astype("uint8"))
    im.filter(ImageFilter.UnsharpMask(2, 70, 2)).save(OUT / name, quality=88, method=6)


unwrap(mock, 330.5, 78.5, 259.5, 1470, 9, "tube-a.webp")
straight = mock.rotate(-22.4, resample=Image.BICUBIC, center=(707, 897))
unwrap(straight, 709.5, 68, 303.5, 1482, 5, "tube-b.webp")
mock.save(OUT / "mockup.webp", quality=84, method=6)


def photo(src, name, width, q=80):
    im = Image.open(SITE / src).convert("RGB")
    im.thumbnail((width, width * 2), Image.LANCZOS)
    im.save(OUT / name, quality=q, method=6)


photo("images/ultra-edge/gallery-before.jpg", "cabin-before.webp", 1920, 78)
photo("images/ultra-edge/gallery-after.jpg", "cabin-after.webp", 1920, 78)
photo("images/ultra-edge/gallery-01.jpg", "install.webp", 1400, 76)
photo("ultra-edge/qr/preview-windshield.jpg", "windshield.webp", 1200)
photo("ultra-edge/qr/preview-roof.jpg", "roof.webp", 1200)
photo("ultra-edge/qr/poster.jpg", "poster.webp", 540)
for src, name, width in [("ultra-edge/qr/ultra-edge-logo-white.png", "ultra-edge-logo.webp", 1000),
                         ("sunkool-wordmark.png", "sunkool.webp", 480)]:
    im = Image.open(SITE / src).convert("RGBA")
    im.thumbnail((width, width), Image.LANCZOS)
    im.save(OUT / name, quality=92, method=6)
