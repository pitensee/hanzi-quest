"""Иконки HANZI QUEST: печать «学» на акцентном фоне.

Запуск: python tools/make-icons.py
Пишет icons/icon-192.png, icon-512.png, icon-maskable-512.png,
apple-touch-icon-180.png и favicon-32.png.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
ACCENT = (181, 50, 43, 255)      # #B5322B, как --accent
PAPER = (241, 243, 242, 255)     # #F1F3F2, как --bg
GLYPH = "学"
FONT_CANDIDATES = [
    ("C:/Windows/Fonts/msyhbd.ttc", 0),
    ("C:/Windows/Fonts/msyh.ttc", 0),
    ("C:/Windows/Fonts/simsun.ttc", 0),
]


def load_font(size: int) -> ImageFont.FreeTypeFont:
    for path, index in FONT_CANDIDATES:
        if Path(path).exists():
            return ImageFont.truetype(path, size, index=index)
    raise SystemExit("не найден китайский шрифт (msyh.ttc)")


def render(size: int, rounded: bool, glyph_ratio: float) -> Image.Image:
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    if rounded:
        radius = int(s * 0.22)
        draw.rounded_rectangle((0, 0, s - 1, s - 1), radius=radius, fill=ACCENT)
        inset = int(s * 0.055)
        draw.rounded_rectangle(
            (inset, inset, s - 1 - inset, s - 1 - inset),
            radius=max(4, radius - inset), outline=PAPER, width=max(2, int(s * 0.008)),
        )
    else:
        draw.rectangle((0, 0, s - 1, s - 1), fill=ACCENT)

    font = load_font(int(s * glyph_ratio))
    draw.text((s / 2, s / 2 + s * 0.01), GLYPH, font=font, fill=PAPER, anchor="mm")
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    targets = [
        ("icon-192.png", 192, True, 0.55),
        ("icon-512.png", 512, True, 0.55),
        ("icon-maskable-512.png", 512, False, 0.46),
        ("apple-touch-icon-180.png", 180, False, 0.55),
        ("favicon-32.png", 32, True, 0.60),
    ]
    for name, size, rounded, ratio in targets:
        render(size, rounded, ratio).save(OUT / name)
        print("icons/" + name)


if __name__ == "__main__":
    main()
