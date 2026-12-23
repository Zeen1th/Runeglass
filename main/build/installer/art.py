"""Draws the installer's side picture and page header, one of each per screen scale.

Run from this folder after changing the logo: python art.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).parent
LOGO = Image.open(HERE.parent / "icons/1024x1024.png").convert("RGBA")
FONTS = HERE.parents[2] / "renderer/src/assets/font"
GOLD, CREAM, MUTED = "#e6bd5c", "#f8efdc", "#b3a58a"
SS = 4  # drawn larger, then reduced


def ground(w, h, top, bottom):
    image = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / max(h - 1, 1)
        image.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    return image.resize((w, h))


def side(scale):
    w, h = round(174.4 * scale), round(386.4 * scale)
    W, H, u = w * SS, h * SS, scale * SS
    image = ground(W, H, (46, 36, 23), (16, 12, 8)).convert("RGBA")

    # The lens of the logo, far larger than the panel, with the rune inside it.
    lens = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(lens)
    cx, cy, r = 87 * u, 152 * u, 116 * u
    d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(230, 189, 92, 38), width=round(15 * u))
    image.alpha_composite(lens)

    glow = Image.new("RGBA", (W, H))
    ImageDraw.Draw(glow).ellipse((cx - 62 * u, cy - 62 * u, cx + 62 * u, cy + 62 * u), fill=(230, 189, 92, 70))
    image.alpha_composite(glow.filter(ImageFilter.GaussianBlur(26 * u)))

    size = round(92 * u)
    image.alpha_composite(LOGO.resize((size, size), Image.LANCZOS), (round(cx - size / 2), round(cy - size / 2)))

    d = ImageDraw.Draw(image)
    d.text((W / 2, 296 * u), "Runeglass", CREAM, ImageFont.truetype(str(FONTS / "Fontin-Bold-Hinted.ttf"), round(26 * u)), anchor="mm")
    d.text((W / 2, 321 * u), "for Path of Exile 2", MUTED, ImageFont.truetype(str(FONTS / "Fontin-Regular-Hinted.ttf"), round(13 * u)), anchor="mm")
    d.rectangle((W - round(u), 0, W, H), fill="#4c4231")
    return image.convert("RGB").resize((w, h), Image.LANCZOS)


def header(scale):
    w, h = round(160 * scale), round(70.4 * scale)
    u = scale * SS
    image = Image.new("RGBA", (w * SS, h * SS), "#1f1912")
    size = round(44 * u)
    image.alpha_composite(LOGO.resize((size, size), Image.LANCZOS), (w * SS - size - round(12 * u), (h * SS - size) // 2))
    return image.convert("RGB").resize((w, h), Image.LANCZOS)


for percent in (100, 125, 150, 200):
    side(percent / 100).save(HERE / f"side-{percent}.bmp")
    header(percent / 100).save(HERE / f"header-{percent}.bmp")
