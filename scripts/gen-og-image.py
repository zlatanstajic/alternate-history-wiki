#!/usr/bin/env python3
"""Generate the 1200x630 Open Graph image for Alternate History Wiki.

Deterministic given the same installed TrueType fonts: no randomness and no
timestamps, so a fixed input set yields byte-identical output on every run.
Fonts are resolved from fixed candidate lists; if none is found, the script
errors instead of falling back to Pillow's low-resolution default.

Two copies of the same PNG are written, because the card serves two purposes:
`public/og-image.png` is the DEPLOYED social card (Vite copies public/ to the
dist root, and src/lib/seo.ts points og:image at SITE_ORIGIN + 'og-image.png'),
while `assets/img/og-image.png` is the copy README.md embeds. Both are
committed artifacts; this generator is NOT wired into `npm run build` because
Python and Pillow sit outside the Node CI toolchain.

Run from the repository root:
    python3 scripts/gen-og-image.py
Output: public/og-image.png and assets/img/og-image.png
"""

import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont


W, H = 1200, 630
BG = (15, 23, 42)
PANEL = (31, 41, 55)
BORDER = (62, 62, 58)
ACCENT = (139, 92, 246)
ACCENT_LIGHT = (196, 181, 253)
INK = (237, 237, 236)
MUTED = (156, 163, 175)
RED = (255, 95, 86)
YELLOW = (255, 189, 46)
GREEN = (39, 201, 63)

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATHS = (
    os.path.join(PROJECT_ROOT, "public", "og-image.png"),
    os.path.join(PROJECT_ROOT, "assets", "img", "og-image.png"),
)


def load_font(size, monospace=False):
    """Load a bold TrueType font from a fixed candidate list."""
    if monospace:
        candidates = [
            "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
            "/usr/share/fonts/dejavu/DejaVuSansMono-Bold.ttf",
        ]
    else:
        candidates = [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
            "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
        ]

    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)

    kind = "bold monospace" if monospace else "bold sans"
    raise RuntimeError(
        "No " + kind + " TrueType font found; looked in:\n  "
        + "\n  ".join(candidates)
    )


def centered_x(draw, text, font):
    """Return the x coordinate that horizontally centers text."""
    bbox = draw.textbbox((0, 0), text, font=font)

    return (W - (bbox[2] - bbox[0])) // 2 - bbox[0]


def bezier(p0, p1, p2, p3, steps=64):
    """Sample a cubic Bezier into a polyline, mirroring the SVG path curves."""
    points = []
    for step in range(steps + 1):
        t = step / steps
        u = 1 - t
        a, b, c, d = u**3, 3 * u**2 * t, 3 * u * t**2, t**3
        points.append(
            (
                a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
                a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
            )
        )

    return points


def render_logo(size):
    """Render the branching-timeline mark from public/icon.svg as a neon outline.

    Coordinates are the icon's own 512x512 viewBox: a trunk rising from the
    bottom that forks into a left "alternate" branch and a right "recorded"
    branch. Drawn supersampled for smooth curves, then downscaled and glowed.
    """
    src = 512
    scale = 4
    canvas_size = size * scale
    stroke_width = 34 * canvas_size // src

    mark = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    mark_draw = ImageDraw.Draw(mark)

    def s(value):
        return value * canvas_size / src

    def stroke(points):
        # Round-capped polyline: dab a circle at every vertex so consecutive
        # segments blend without visible corners.
        radius = stroke_width / 2
        for x, y in points:
            mark_draw.ellipse(
                [s(x) - radius, s(y) - radius, s(x) + radius, s(y) + radius],
                fill=INK + (255,),
            )
        mark_draw.line(
            [(s(x), s(y)) for x, y in points],
            fill=INK + (255,),
            width=stroke_width,
        )

    def dot(cx, cy, radius, color):
        mark_draw.ellipse(
            [s(cx - radius), s(cy - radius), s(cx + radius), s(cy + radius)],
            fill=color + (255,),
        )

    stroke([(256, 452), (256, 300)])
    stroke(bezier((256, 300), (256, 220), (150, 220), (150, 130)))
    stroke(bezier((256, 300), (256, 220), (362, 220), (362, 130)))
    dot(256, 452, 30, INK)
    dot(150, 110, 30, INK)
    dot(362, 110, 30, ACCENT_LIGHT)

    mark = mark.resize((size, size), Image.Resampling.LANCZOS)
    glow_alpha = mark.getchannel("A").filter(ImageFilter.GaussianBlur(7))
    glow = Image.new("RGBA", (size, size), ACCENT_LIGHT + (0,))
    glow.putalpha(glow_alpha.point(lambda alpha: alpha * 2 // 3))

    return Image.alpha_composite(glow, mark)


def main():
    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)

    # Browser window, kept within the central social-preview safe zone.
    left, top, right, bottom = 180, 62, 1020, 350
    draw.rounded_rectangle(
        [left, top, right, bottom], radius=26, fill=PANEL, outline=BORDER, width=3
    )
    draw.line([left, top + 62, right, top + 62], fill=BORDER, width=3)

    dot_y = top + 31
    for dot_x, color in ((left + 34, RED), (left + 67, YELLOW), (left + 100, GREEN)):
        draw.ellipse([dot_x - 9, dot_y - 9, dot_x + 9, dot_y + 9], fill=color)

    logo = render_logo(158)
    img.paste(logo, (left + 92, top + 91), logo)

    mono = load_font(28, monospace=True)
    draw.text(
        (left + 285, top + 120),
        "alternate-history-wiki",
        font=mono,
        fill=INK,
    )

    small_mono = load_font(24, monospace=True)
    draw.text(
        (left + 285, top + 184),
        "> recorded history, reimagined",
        font=small_mono,
        fill=MUTED,
    )

    # Font sizes are measured to keep both lines inside the 180..1020 safe zone.
    title_font = load_font(66)
    title = "Alternate History Wiki"
    title_bbox = draw.textbbox((0, 0), title, font=title_font)
    title_y = 390 - title_bbox[1]
    draw.text(
        (centered_x(draw, title, title_font), title_y),
        title,
        font=title_font,
        fill=INK,
    )

    tagline_font = load_font(36)
    tagline = "Recorded history, reimagined."
    tagline_bbox = draw.textbbox((0, 0), tagline, font=tagline_font)
    tagline_y = 500 - tagline_bbox[1]
    draw.text(
        (centered_x(draw, tagline, tagline_font), tagline_y),
        tagline,
        font=tagline_font,
        fill=ACCENT_LIGHT,
    )

    # A subtle brand underline anchors the composition.
    underline_width = 310
    underline_left = (W - underline_width) // 2
    draw.rounded_rectangle(
        [underline_left, 570, underline_left + underline_width, 577],
        radius=4,
        fill=ACCENT,
    )

    for out_path in OUT_PATHS:
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        img.save(out_path, "PNG", optimize=True)
        print("wrote", out_path, img.size)


if __name__ == "__main__":
    main()
