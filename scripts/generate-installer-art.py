from __future__ import annotations

import argparse
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont


S = 4


def sc(value: float) -> int:
    return round(value * S)


def box(values: tuple[float, float, float, float]) -> tuple[int, int, int, int]:
    return tuple(sc(v) for v in values)


def rgba(color: tuple[int, int, int], alpha: int = 255) -> tuple[int, int, int, int]:
    return color[0], color[1], color[2], alpha


BLUE = (31, 111, 221)
DEEP = (21, 42, 85)
SKY = (151, 207, 255)
AMBER = (255, 192, 83)
INK = (20, 31, 54)


def vertical_gradient(size: tuple[int, int], top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    w, h = size
    img = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    for y in range(h * S):
        t = y / max(1, h * S - 1)
        c = tuple(round(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
        draw.line((0, y, w * S, y), fill=rgba(c))
    return img


def downsample(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    return img.resize(size, Image.Resampling.LANCZOS).convert("RGB")


def soft_shadow(layer: Image.Image, mask_box: tuple[float, float, float, float], radius: float, alpha: int) -> None:
    shadow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(shadow)
    draw.rounded_rectangle(box(mask_box), radius=sc(radius), fill=(17, 34, 72, alpha))
    shadow = shadow.filter(ImageFilter.GaussianBlur(sc(8)))
    layer.alpha_composite(shadow)


def draw_glass_card(layer: Image.Image, xy: tuple[float, float, float, float], radius: float) -> None:
    draw = ImageDraw.Draw(layer)
    soft_shadow(layer, xy, radius, 34)
    draw.rounded_rectangle(box(xy), radius=sc(radius), fill=(255, 255, 255, 190), outline=(255, 255, 255, 238), width=sc(1))
    inner = (xy[0] + 4, xy[1] + 4, xy[2] - 4, xy[3] - 4)
    draw.rounded_rectangle(box(inner), radius=sc(radius - 4), outline=(123, 180, 255, 75), width=sc(1))


def draw_projector(layer: Image.Image, x: float, y: float, scale: float = 1.0, muted: bool = False) -> None:
    draw = ImageDraw.Draw(layer)
    blue = (92, 113, 143) if muted else BLUE
    dark = (79, 93, 121) if muted else DEEP

    bx, by = x, y
    bw, bh = 58 * scale, 34 * scale
    soft_shadow(layer, (bx + 3 * scale, by + 8 * scale, bx + bw + 4 * scale, by + bh + 7 * scale), 10 * scale, 42)

    body = box((bx, by, bx + bw, by + bh))
    for i in range(sc(bh)):
        t = i / max(1, sc(bh) - 1)
        c = tuple(round(SKY[j] * (1 - t) + dark[j] * t) for j in range(3))
        ImageDraw.Draw(layer).line((body[0], body[1] + i, body[2], body[1] + i), fill=rgba(c, 246))
    mask = Image.new("L", layer.size, 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle(body, radius=sc(11 * scale), fill=255)
    clipped = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    clipped.alpha_composite(layer)
    layer.paste(clipped, (0, 0), mask)

    draw.rounded_rectangle(body, radius=sc(11 * scale), outline=rgba((210, 235, 255), 210), width=sc(1.4))
    draw.rounded_rectangle(box((bx + 6 * scale, by + 5 * scale, bx + 33 * scale, by + 25 * scale)), radius=sc(5 * scale), outline=rgba((232, 246, 255), 72), width=sc(1))
    for i in range(4):
        yy = by + (9 + i * 5.5) * scale
        draw.rounded_rectangle(box((bx + 8 * scale, yy, bx + 29 * scale, yy + 2 * scale)), radius=sc(1.2 * scale), fill=rgba((7, 43, 105), 124))

    lx, ly = bx + 59 * scale, by + 17 * scale
    draw.ellipse(box((lx - 17 * scale, ly - 17 * scale, lx + 17 * scale, ly + 17 * scale)), fill=rgba((33, 56, 95), 245), outline=rgba((230, 244, 255), 218), width=sc(1.4))
    draw.ellipse(box((lx - 12 * scale, ly - 12 * scale, lx + 12 * scale, ly + 12 * scale)), outline=rgba(SKY, 180), width=sc(2))
    draw.ellipse(box((lx - 7 * scale, ly - 7 * scale, lx + 7 * scale, ly + 7 * scale)), fill=rgba(AMBER, 218), outline=rgba((255, 240, 180), 235), width=sc(1))
    draw.ellipse(box((lx - 4 * scale, ly - 4 * scale, lx + 3 * scale, ly + 3 * scale)), fill=rgba((255, 232, 159), 180))


def draw_screen(layer: Image.Image, x: float, y: float, scale: float = 1.0, muted: bool = False) -> None:
    draw = ImageDraw.Draw(layer)
    blue = (107, 123, 151) if muted else BLUE
    soft_shadow(layer, (x + 1 * scale, y + 4 * scale, x + 48 * scale, y + 37 * scale), 9 * scale, 28)
    draw.rounded_rectangle(box((x, y, x + 48 * scale, y + 35 * scale)), radius=sc(10 * scale), fill=(255, 255, 255, 218), outline=rgba(blue, 190), width=sc(1.4))
    draw.polygon(
        [
            (sc(x + 19 * scale), sc(y + 11 * scale)),
            (sc(x + 19 * scale), sc(y + 25 * scale)),
            (sc(x + 32 * scale), sc(y + 18 * scale)),
        ],
        fill=rgba(AMBER, 168),
        outline=rgba(blue, 210),
    )


def draw_shadow_puppet(layer: Image.Image, x: float, y: float, scale: float = 1.0, alpha: int = 178) -> None:
    draw = ImageDraw.Draw(layer)
    ink = rgba((67, 48, 27), alpha)
    soft = rgba((67, 48, 27), max(34, alpha - 72))
    line_w = sc(1.7 * scale)
    rod_w = sc(1.05 * scale)

    def p(dx: float, dy: float) -> tuple[int, int]:
        return sc(x + dx * scale), sc(y + dy * scale)

    # Control rods, kept fine so the puppet still feels like a projected shadow.
    draw.line([p(7, 42), p(-7, 86)], fill=soft, width=rod_w)
    draw.line([p(32, 42), p(47, 86)], fill=soft, width=rod_w)
    draw.line([p(19, 20), p(19, 91)], fill=soft, width=rod_w)

    draw.ellipse(box((x + 12 * scale, y + 2 * scale, x + 27 * scale, y + 18 * scale)), fill=ink)
    draw.polygon([p(20, 2), p(31, -4), p(28, 8)], fill=ink)
    draw.line([p(19, 18), p(19, 35)], fill=ink, width=line_w)
    draw.polygon([p(9, 34), p(29, 34), p(36, 69), p(2, 69)], fill=ink)
    draw.line([p(10, 40), p(0, 52), p(-6, 43)], fill=ink, width=line_w)
    draw.line([p(29, 40), p(42, 52), p(47, 43)], fill=ink, width=line_w)
    draw.line([p(12, 69), p(10, 88)], fill=ink, width=line_w)
    draw.line([p(27, 69), p(32, 88)], fill=ink, width=line_w)

    # Tiny cutouts suggest paper carving without becoming visually noisy.
    for dx, dy in [(12, 43), (21, 45), (29, 55), (12, 59), (22, 63)]:
        draw.ellipse(box((x + dx * scale, y + dy * scale, x + (dx + 3) * scale, y + (dy + 3) * scale)), fill=rgba((255, 224, 151), 72))


def draw_beam(layer: Image.Image, points: list[tuple[float, float]], alpha: int = 92) -> None:
    beam = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(beam)
    draw.polygon([(sc(x), sc(y)) for x, y in points], fill=rgba(AMBER, alpha))
    draw.line([(sc(x), sc(y)) for x, y in (points[0], points[1])], fill=rgba((255, 231, 168), alpha + 28), width=sc(1))
    draw.line([(sc(x), sc(y)) for x, y in (points[0], points[2])], fill=rgba((255, 170, 47), alpha), width=sc(1))
    beam = beam.filter(ImageFilter.GaussianBlur(sc(0.8)))
    layer.alpha_composite(beam)


def draw_setup_icons(layer: Image.Image) -> None:
    draw = ImageDraw.Draw(layer)
    c = rgba(BLUE, 155)
    draw.rounded_rectangle(box((22, 48, 43, 65)), radius=sc(4), outline=c, width=sc(1.5))
    draw.line((sc(26), sc(56), sc(39), sc(56)), fill=c, width=sc(1.2))
    draw.arc(box((61, 35, 84, 58)), 205, 505, fill=c, width=sc(1.4))
    draw.line((sc(80), sc(38), sc(85), sc(37)), fill=c, width=sc(1.4))
    draw.rounded_rectangle(box((96, 33, 118, 54)), radius=sc(6), outline=c, width=sc(1.5))
    draw.line((sc(101), sc(43), sc(106), sc(48)), fill=c, width=sc(1.4))
    draw.line((sc(106), sc(48), sc(114), sc(36)), fill=c, width=sc(1.4))
    draw.rounded_rectangle(box((108, 67, 139, 87)), radius=sc(6), outline=rgba(BLUE, 125), width=sc(1.4))
    draw.line((sc(114), sc(77), sc(130), sc(77)), fill=rgba(BLUE, 120), width=sc(1.2))


def make_sidebar(out_path: Path) -> None:
    size = (164, 314)
    layer = vertical_gradient(size, (250, 253, 255), (234, 242, 255))
    glow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse(box((-52, -28, 210, 176)), fill=rgba((106, 177, 255), 32))
    gd.ellipse(box((38, 134, 228, 324)), fill=rgba(AMBER, 36))
    layer.alpha_composite(glow.filter(ImageFilter.GaussianBlur(sc(16))))

    draw_glass_card(layer, (13, 17, 151, 180), 30)
    draw_setup_icons(layer)
    draw_beam(layer, [(84, 119), (144, 84), (144, 153)], 80)
    draw_projector(layer, 36, 107, 0.76)
    draw_screen(layer, 107, 96, 0.78)

    draw = ImageDraw.Draw(layer)
    draw.arc(box((31, 203, 133, 252)), 200, 340, fill=rgba(BLUE, 125), width=sc(1.1))
    draw.rounded_rectangle(box((30, 214, 134, 218)), radius=sc(2), fill=rgba(BLUE, 198))
    draw.rounded_rectangle(box((46, 235, 118, 237)), radius=sc(1), fill=rgba(AMBER, 180))
    draw.rounded_rectangle(box((61, 254, 103, 255)), radius=sc(1), fill=rgba((87, 103, 130), 98))
    draw.rectangle((0, 0, sc(1), sc(size[1])), fill=rgba((200, 225, 255), 180))
    draw.rectangle((sc(size[0] - 1), 0, sc(size[0]), sc(size[1])), fill=rgba((255, 255, 255), 220))
    downsample(layer, size).save(out_path)


def make_header(out_path: Path, uninstall: bool = False) -> None:
    size = (150, 57)
    layer = vertical_gradient(size, (255, 255, 255), (243, 248, 255))
    draw_glass_card(layer, (6, 9, 50, 49), 13)
    draw_beam(layer, [(48, 31), (145, 13), (145, 48)], 56 if not uninstall else 32)
    draw_projector(layer, 14, 25, 0.43, muted=uninstall)
    if uninstall:
        draw = ImageDraw.Draw(layer)
        draw.line((sc(112), sc(17), sc(134), sc(39)), fill=rgba((107, 122, 148), 180), width=sc(2.5))
        draw.line((sc(112), sc(39), sc(134), sc(17)), fill=rgba((107, 122, 148), 70), width=sc(1))
    downsample(layer, size).save(out_path)


def make_icon(out_path: Path, uninstall: bool = False) -> None:
    size = (256, 256)
    layer = vertical_gradient(size, (238, 250, 255), (192, 224, 255))
    glow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse(box((-56, -38, 294, 224)), fill=rgba((71, 153, 255), 36))
    gd.ellipse(box((78, 80, 310, 310)), fill=rgba(AMBER, 54))
    layer.alpha_composite(glow.filter(ImageFilter.GaussianBlur(sc(16))))
    draw = ImageDraw.Draw(layer)
    draw.rounded_rectangle(box((24, 24, 232, 232)), radius=sc(56), fill=(255, 255, 255, 80), outline=rgba((255, 255, 255), 240), width=sc(4))
    draw.rounded_rectangle(box((33, 33, 223, 223)), radius=sc(47), outline=rgba((79, 154, 247), 95), width=sc(2))
    draw_beam(layer, [(132, 129), (219, 79), (219, 178)], 78 if not uninstall else 38)
    draw_projector(layer, 51, 113, 1.16, muted=uninstall)
    draw_screen(layer, 170, 102, 1.02, muted=uninstall)
    if uninstall:
        draw.line((sc(78), sc(78), sc(178), sc(178)), fill=rgba((255, 255, 255), 220), width=sc(14))
        draw.line((sc(78), sc(78), sc(178), sc(178)), fill=rgba((93, 108, 132), 150), width=sc(6))
    mask = Image.new("L", layer.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(box((0, 0, 256, 256)), radius=sc(56), fill=255)
    layer.putalpha(mask)
    icon = layer.resize(size, Image.Resampling.LANCZOS)
    icon.save(out_path, sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])


def make_preview(out_dir: Path) -> None:
    preview = Image.new("RGBA", (520, 314), (236, 240, 246, 255))
    preview.alpha_composite(Image.open(out_dir / "lumi-installer-sidebar.bmp").convert("RGBA"), (0, 0))
    preview.alpha_composite(Image.open(out_dir / "lumi-installer-header.bmp").convert("RGBA"), (190, 30))
    preview.alpha_composite(Image.open(out_dir / "lumi-uninstaller-header.bmp").convert("RGBA"), (190, 112))
    preview.alpha_composite(Image.open(out_dir / "lumi-installer.ico").resize((66, 66), Image.Resampling.LANCZOS).convert("RGBA"), (376, 23))
    preview.alpha_composite(Image.open(out_dir / "lumi-uninstaller.ico").resize((66, 66), Image.Resampling.LANCZOS).convert("RGBA"), (376, 105))
    preview.convert("RGB").save(out_dir / "lumi-installer-art-preview.png")

    page = Image.new("RGBA", (560, 690), (234, 239, 247, 255))
    pd = ImageDraw.Draw(page)
    font_path = Path("C:/Windows/Fonts/msyh.ttc")
    title_font = ImageFont.truetype(str(font_path), 14) if font_path.exists() else ImageFont.load_default()
    button_font = ImageFont.truetype(str(font_path), 20) if font_path.exists() else ImageFont.load_default()
    link_font = ImageFont.truetype(str(font_path), 16) if font_path.exists() else ImageFont.load_default()
    shell = Image.new("RGBA", page.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shell)
    sd.rounded_rectangle((24, 18, 536, 650), radius=34, fill=(12, 24, 52, 42))
    shell = shell.filter(ImageFilter.GaussianBlur(18))
    page.alpha_composite(shell)
    pd.rounded_rectangle((24, 14, 536, 646), radius=32, fill=(255, 255, 255, 255), outline=(255, 255, 255, 255), width=1)
    pd.rounded_rectangle((25, 15, 535, 645), radius=31, outline=(219, 228, 246, 210), width=1)
    pd.text((44, 42), "幕微", fill=(18, 28, 48, 255), font=title_font)
    pd.text((444, 42), "-", fill=(112, 119, 135, 255), font=title_font)
    pd.text((496, 42), "×", fill=(112, 119, 135, 255), font=title_font)
    hero = Image.open(out_dir / "lumi-oneclick-hero.bmp").resize((360, 250), Image.Resampling.LANCZOS).convert("RGBA")
    page.alpha_composite(hero, (100, 102))

    button_shadow = Image.new("RGBA", page.size, (0, 0, 0, 0))
    bd = ImageDraw.Draw(button_shadow)
    bd.rounded_rectangle((99, 456, 461, 526), radius=18, fill=(54, 70, 255, 54))
    page.alpha_composite(button_shadow.filter(ImageFilter.GaussianBlur(10)))
    pd.rounded_rectangle((99, 452, 461, 522), radius=18, fill=(68, 84, 255, 255))
    pd.rounded_rectangle((100, 453, 460, 521), radius=17, outline=(131, 154, 255, 130), width=1)
    install_text = "立即安装"
    custom_text = "自定义安装"
    ib = pd.textbbox((0, 0), install_text, font=button_font)
    cb = pd.textbbox((0, 0), custom_text, font=link_font)
    pd.text((280 - (ib[2] - ib[0]) / 2, 477), install_text, fill=(255, 255, 255, 255), font=button_font)
    pd.text((280 - (cb[2] - cb[0]) / 2, 568), custom_text, fill=(18, 28, 48, 255), font=link_font)
    page.convert("RGB").save(out_dir / "lumi-oneclick-installer-preview.png")


def make_oneclick_hero(out_path: Path) -> None:
    size = (360, 250)
    layer = vertical_gradient(size, (255, 255, 255), (249, 251, 255))
    draw = ImageDraw.Draw(layer)

    glow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse(box((38, 80, 208, 214)), fill=rgba((82, 158, 255), 34))
    gd.ellipse(box((130, 44, 346, 224)), fill=rgba(AMBER, 44))
    layer.alpha_composite(glow.filter(ImageFilter.GaussianBlur(sc(18))))

    draw.rounded_rectangle(box((226, 48, 318, 204)), radius=sc(34), fill=rgba((255, 236, 185), 42), outline=rgba((255, 219, 135), 96), width=sc(1.1))
    draw_beam(layer, [(141, 138), (302, 55), (304, 199)], 70)
    draw_projector(layer, 57, 124, 1.02)
    draw_shadow_puppet(layer, 258, 84, 0.9, 172)
    draw.arc(box((56, 116, 171, 195)), 198, 348, fill=rgba((36, 110, 221), 82), width=sc(1.2))
    draw.rounded_rectangle(box((72, 182, 156, 185)), radius=sc(1.5), fill=rgba((29, 84, 175), 106))

    downsample(layer, size).save(out_path)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", required=False)
    parser.add_argument("--out-dir", required=True)
    args = parser.parse_args()
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    make_sidebar(out_dir / "lumi-installer-sidebar.bmp")
    make_header(out_dir / "lumi-installer-header.bmp", uninstall=False)
    make_header(out_dir / "lumi-uninstaller-header.bmp", uninstall=True)
    make_icon(out_dir / "lumi-installer.ico", uninstall=False)
    make_icon(out_dir / "lumi-uninstaller.ico", uninstall=True)
    make_oneclick_hero(out_dir / "lumi-oneclick-hero.bmp")
    make_preview(out_dir)


if __name__ == "__main__":
    main()
