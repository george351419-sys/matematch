#!/usr/bin/env python3
"""生成合笺 MateMatch 的 PWA 图标。

图形是一枚“合”字印：深酒红渐变底、细米色印章圈、居中衬线“合”。
与站内 mark.svg 的两枚交叠卵形同源（两个独立的人，合成一份手札），
在 48px 下仍能读出字形，适合做主屏幕图标。

输出：icon-192 / icon-512、maskable 192/512（内容收进安全区）、
apple-touch-icon(180)、favicon-32。

用法：python3 scripts/generate-icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

S = 1024  # 大图绘制后降采样，边缘更干净
WINE_TOP = (126, 75, 85)
WINE_BOTTOM = (86, 43, 50)
CREAM = (248, 245, 239)
FONT = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"
OUT = Path(__file__).resolve().parent.parent / "public" / "icons"


def background():
    img = Image.new("RGB", (S, S), WINE_TOP)
    d = ImageDraw.Draw(img)
    for y in range(S):
        t = (y / (S - 1)) ** 0.8
        d.line(
            [(0, y), (S, y)],
            fill=tuple(round(WINE_TOP[i] + (WINE_BOTTOM[i] - WINE_TOP[i]) * t) for i in range(3)),
        )
    return img.convert("RGBA")


def seal_layer(scale=1.0, glyph=True, ring=True):
    """印圈 + “合”字图层；scale 控制整体在画布中的占比。"""
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx = cy = S / 2
    if ring:
        r = 318 * scale
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=CREAM + (190,), width=max(2, round(12 * scale)))
    if glyph:
        font = ImageFont.truetype(FONT, int(312 * scale))
        box = d.textbbox((0, 0), "合", font=font)
        tw, th = box[2] - box[0], box[3] - box[1]
        d.text((cx - tw / 2 - box[0], cy - th / 2 - box[1] - 6 * scale), "合", font=font, fill=CREAM + (255,))
    return layer


def build(size, *, maskable=False, radius_ratio=0.22, scale=1.0, glyph=True, ring=True):
    canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    if maskable:
        canvas.paste(background(), (0, 0))
    else:
        mask = Image.new("L", (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * radius_ratio), fill=255)
        canvas.paste(background(), (0, 0), mask)
    canvas.alpha_composite(seal_layer(scale=scale, glyph=glyph, ring=ring))
    return canvas.resize((size, size), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = [
        # 常规 any 图标：留圆角，桌面上更好看
        ("icon-192.png", 192, dict()),
        ("icon-512.png", 512, dict()),
        # maskable：满幅底色，内容缩到安全区（内切圆 80%）
        ("icon-maskable-192.png", 192, dict(maskable=True, scale=0.66)),
        ("icon-maskable-512.png", 512, dict(maskable=True, scale=0.66)),
        # iOS 主屏幕图标：正方形满幅，系统自己切圆角
        ("apple-touch-icon.png", 180, dict(maskable=True, scale=0.82)),
        # 标签页小图标：只留字形，32px 下印圈会糊
        ("favicon-32.png", 32, dict(radius_ratio=0.2, scale=1.25, ring=False)),
    ]
    for name, size, kw in jobs:
        img = build(size, **kw)
        img.save(OUT / name, optimize=True)
        print(f"{name}: {img.size[0]}x{img.size[1]}, {len((OUT / name).read_bytes())} bytes")


if __name__ == "__main__":
    main()
