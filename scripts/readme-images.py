# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow==12.0.0"]
# ///
"""Makes the README's screenshots in docs/images: each shows one page on a phone and on a desktop.

    uv run scripts/readme-images.py

It takes them with `npm run shots`, so it needs Docker, as the tests do.
"""
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "shots/readme"
OUT = ROOT / "docs/images"

# The name of the image, the page's path, and light or dark.
IMAGES = [("article", "/images/", "light"), ("contents", "/keep-a-notebook/", "dark"), ("homepage", "/", "light")]
PHONE, DESKTOP = 390, 1200
HEIGHT, MARGIN, GAP = 1000, 56, 44
CANVAS = "#dcdcd8"


def rounded(path, radius):
    """The screenshot at the common height, and a mask that rounds its corners."""
    shot = Image.open(path).convert("RGB")
    shot = shot.resize((round(shot.width * HEIGHT / shot.height), HEIGHT), Image.Resampling.LANCZOS)
    mask = Image.new("L", (shot.width * 4, shot.height * 4))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, mask.width - 1, mask.height - 1), radius * 4, fill=255)
    return shot, mask.resize(shot.size, Image.Resampling.LANCZOS)


paths = [argument for _, path, _ in IMAGES for argument in ("--path", path)]
shots = ["node", "tests/site/shots.mjs", "--out", str(SHOTS), *paths, "--width", f"{PHONE},{DESKTOP}", "--scheme", "light,dark"]
if subprocess.run(shots, cwd=ROOT).returncode:
    sys.exit("The screenshots failed.")

OUT.mkdir(parents=True, exist_ok=True)
for name, path, scheme in IMAGES:
    page = path.strip("/") or "home"
    phone, desktop = (rounded(SHOTS / f"{page}_{width}_{scheme}_visitor_loaded.png", radius) for width, radius in ((PHONE, 36), (DESKTOP, 14)))
    image = Image.new("RGB", (2 * MARGIN + phone[0].width + GAP + desktop[0].width, 2 * MARGIN + HEIGHT), CANVAS)
    image.paste(phone[0], (MARGIN, MARGIN), phone[1])
    image.paste(desktop[0], (MARGIN + phone[0].width + GAP, MARGIN), desktop[1])
    image.save(OUT / f"{name}.png", optimize=True)
    print(f"docs/images/{name}.png  {image.width} x {image.height}, {(OUT / f'{name}.png').stat().st_size // 1024} KB")
