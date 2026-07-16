#!/usr/bin/env python3
"""Generate public/og-image.png — the 1200x630 social-share card.

The PNG is a COMMITTED artifact. This generator is NOT wired into
`npm run build` (Python/Pillow is outside the Node CI toolchain); run it
manually to regenerate.

Dependencies:  pip install pillow
Usage:         python scripts/gen-og-image.py

Output is deterministic (no timestamps/randomness), so re-running on an
unchanged script yields a byte-stable image.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

WIDTH, HEIGHT = 1200, 630
BG = (15, 23, 42)          # #0f172a — site theme-color / dark navy
ACCENT = (56, 189, 248)    # cyan-ish accent
FG = (226, 232, 240)       # near-white
MUTED = (148, 163, 184)    # slate

TITLE = "Alternate History Wiki"
TITLE_LINES = ("Alternate", "History Wiki")   # wrapped for the two-line layout
assert " ".join(TITLE_LINES) == TITLE, "TITLE_LINES must join back to TITLE"
TAGLINE = "Recorded history, reimagined."

OUT = Path(__file__).resolve().parent.parent / "public" / "og-image.png"

# Project icon — mirrors public/icon.svg: a branching timeline (a trunk
# rising from the bottom that forks into two branches, "recorded" and
# "alternate"), drawn in a rounded-rect tile. Coordinates below are in the
# icon's own 512x512 space and get scaled/offset onto the card.
ICON_SRC = 512               # icon.svg viewBox is 512x512
ICON_SIZE = 300              # rendered size on the card (px)
ICON_X, ICON_Y = 90, 165     # top-left placement on the card


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    """Best-effort system font; falls back to Pillow's default bitmap font."""
    candidates = (
        [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        ]
        if bold
        else [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        ]
    )
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def _bezier(p0, p1, p2, p3, steps=64):
    """Sample a cubic Bézier into a polyline (list of (x, y) points)."""
    pts = []
    for i in range(steps + 1):
        t = i / steps
        u = 1 - t
        a, b, c, e = u**3, 3 * u**2 * t, 3 * u * t**2, t**3
        x = a * p0[0] + b * p1[0] + c * p2[0] + e * p3[0]
        y = a * p0[1] + b * p1[1] + c * p2[1] + e * p3[1]
        pts.append((x, y))
    return pts


def render_icon() -> Image.Image:
    """Render public/icon.svg's branching-timeline mark as an RGBA tile.

    Drawn at 8x on a transparent canvas (for smooth curves/round caps),
    then downscaled to ICON_SIZE with LANCZOS.
    """
    ss = 8                       # supersampling factor; higher = smoother
    n = ICON_SRC * ss            # working canvas size
    tile = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(tile)

    def s(v: float) -> float:    # scale icon-space coord to working canvas
        return v * ss

    stroke_w = int(round(s(34)))

    def stroke(points, color):
        # Round-capped polyline: draw each segment thick, then dab a circle at
        # every vertex so consecutive segments blend without visible corners.
        r = stroke_w / 2
        for (x, y) in points:
            d.ellipse([s(x) - r, s(y) - r, s(x) + r, s(y) + r], fill=color)
        pts = [(s(x), s(y)) for x, y in points]
        d.line(pts, fill=color, width=stroke_w)

    # trunk timeline rising from bottom: M256 452 V300
    stroke([(256, 452), (256, 300)], FG)
    # branch left (alternate): M256 300 C256 220 150 220 150 130
    stroke(_bezier((256, 300), (256, 220), (150, 220), (150, 130)), FG)
    # branch right (recorded): M256 300 C256 220 362 220 362 130
    stroke(_bezier((256, 300), (256, 220), (362, 220), (362, 130)), FG)

    def dot(cx, cy, r, color):
        d.ellipse([s(cx - r), s(cy - r), s(cx + r), s(cy + r)], fill=color)

    dot(256, 452, 30, FG)        # trunk base
    dot(150, 110, 30, FG)        # left endpoint
    dot(362, 110, 30, ACCENT)    # right endpoint (cyan accent)

    return tile.resize((ICON_SIZE, ICON_SIZE), Image.LANCZOS)


def main() -> None:
    img = Image.new("RGB", (WIDTH, HEIGHT), BG)
    draw = ImageDraw.Draw(img)

    # Accent frame.
    draw.rectangle([40, 40, WIDTH - 40, HEIGHT - 40], outline=ACCENT, width=3)

    # Project icon on the left.
    icon = render_icon()
    img.paste(icon, (ICON_X, ICON_Y), icon)

    # Text block to the right of the icon.
    text_x = ICON_X + ICON_SIZE + 70

    title_font = load_font(84, bold=True)
    tag_font = load_font(40)

    # Title wraps to two lines so it clears the icon and the accent frame.
    draw.text((text_x, 215), TITLE_LINES[0], font=title_font, fill=FG)
    draw.text((text_x, 305), TITLE_LINES[1], font=title_font, fill=FG)
    draw.text((text_x, 420), TAGLINE, font=tag_font, fill=MUTED)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG")
    print(f"wrote {OUT} ({WIDTH}x{HEIGHT})")


if __name__ == "__main__":
    main()
