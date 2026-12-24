# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Makes the font files in theme/assets/fonts from the official google/fonts repository.

    uv run scripts/fonts.py                      makes the files and prints their sizes
    uv run scripts/fonts.py --fallback <a.ttf>…  prints how to scale system fonts to match ours

uv installs the two packages in an environment of its own, outside this repository.
The first prints which characters each file covers; keep the unicode-range values in
theme/partials/fonts.hbs the same. The second prints the @font-face values used in base.css.
"""
import io
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

COMMIT = "ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9"
OUT = Path(__file__).resolve().parent.parent / "theme/assets/fonts"

# Literata keeps its whole optical-size range, 7 to 72.
FONTS = {
    "literata": ("literata/Literata[opsz,wght].ttf", (400, 700)),
    "literata-italic": ("literata/Literata-Italic[opsz,wght].ttf", (400, 700)),
    "schibsted-grotesk": ("schibstedgrotesk/SchibstedGrotesk[wght].ttf", (400, 800)),
}
LICENSES = {"literata": "literata/OFL.txt", "schibsted-grotesk": "schibstedgrotesk/OFL.txt"}

# Google's own split, with all of Latin Extended Additional, which Vietnamese needs.
RANGES = {
    "latin": "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, "
             "U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    "latin-ext": "U+0100-0130, U+0132-0151, U+0154-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-0303, "
                 "U+0305-0307, U+0309-0328, U+032A-036F, U+1D00-1DBF, U+1E00-1EFF, U+20A0-20AB, U+20AD-20C0, "
                 "U+2113, U+2C60-2C7F, U+A720-A7FF",
}

# Ordinary English, for the average width of a letter as it is actually read.
SAMPLE = """The expensive ones stay empty. For years I bought good notebooks and then wrote nothing in them,
because nothing I had to say seemed worth the paper. Then I bought the cheapest one in the shop, and by the
end of that week it was half full of lists, wrong turns, and one or two sentences that I still think about."""


def download(path):
    url = f"https://api.github.com/repos/google/fonts/contents/ofl/{urllib.parse.quote(path)}?ref={COMMIT}"
    request = urllib.request.Request(url, headers={"Accept": "application/vnd.github.raw"})
    for wait in (2, 5, 15, 30, None):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            # GitHub answers 503 when it is busy.
            if error.code < 500 or wait is None:
                raise
        time.sleep(wait)


def opened(data):
    # Without this every run would make different files, because they contain the time.
    return TTFont(io.BytesIO(data), recalcTimestamp=False)


def limited(font, axes):
    """Only the given part of a variable font's axes, saved once because fontTools can't subset it otherwise."""
    data = io.BytesIO()
    instancer.instantiateVariableFont(font, axes).save(data)
    return opened(data.getvalue())


def make():
    OUT.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for name, (path, weights) in FONTS.items():
        source = download(path)
        for part, ranges in RANGES.items():
            font = limited(opened(source), {"wght": weights})
            # The fonts carry no hints for single letters, only a note that they look best smooth. It has to
            # stay: without it Windows and Linux adjust the letters themselves and space them unevenly.
            options = subset.Options(flavor="woff2")
            subsetter = subset.Subsetter(options)
            subsetter.populate(unicodes=subset.parse_unicodes(ranges.replace("U+", "")))
            subsetter.subset(font)
            file = OUT / f"{name}-{part}.woff2"
            subset.save_font(font, file, options)
            sizes[file.name] = file.stat().st_size
    for name, path in LICENSES.items():
        (OUT / f"{name}-OFL.txt").write_bytes(download(path))

    for part, ranges in RANGES.items():
        print(f"{part}: {ranges}")
    for name, size in sizes.items():
        print(f"{size:>8,} {name}")
    english = sum(size for name, size in sizes.items() if name.endswith("-latin.woff2"))
    print(f"{english:>8,} for an English article with italics")


def measure(font, axes):
    """Average letter width, ascent and descent, as parts of the font size."""
    if "fvar" in font:
        font = limited(font, {axis.axisTag: axes.get(axis.axisTag, axis.defaultValue) for axis in font["fvar"].axes})
    em, names, widths = font["head"].unitsPerEm, font.getBestCmap(), font["hmtx"]
    letters = " ".join(SAMPLE.split())
    average = sum(widths[names[ord(letter)]][0] for letter in letters) / len(letters)
    return average / em, font["hhea"].ascent / em, -font["hhea"].descent / em


def fallbacks(files):
    for name, axes in [("literata", {"wght": 400, "opsz": 18}), ("schibsted-grotesk", {"wght": 400}), ("schibsted-grotesk", {"wght": 600})]:
        width, ascent, descent = measure(opened(download(FONTS[name][0])), axes)
        for file in files:
            scale = width / measure(opened(Path(file).read_bytes()), axes)[0]
            print(f"{name} {axes['wght']} from {Path(file).name}: size-adjust: {scale:.1%}; "
                  f"ascent-override: {ascent / scale:.1%}; descent-override: {descent / scale:.1%}; line-gap-override: 0%")


if sys.argv[1:2] == ["--fallback"]:
    fallbacks(sys.argv[2:])
else:
    make()
