import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VARIANTS = os.path.join(ROOT, "assets", "variants")
OUT = os.path.join(ROOT, "assets", "icons")
ICO_SIZES = [(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]

os.makedirs(OUT, exist_ok=True)


def squircle_mask(size: int, radius: int, inset: int = 0) -> Image.Image:
    ss = 4
    big = size * ss
    r = radius * ss
    i = inset * ss
    mask = Image.new("L", (big, big), 0)
    draw = ImageDraw.Draw(mask)
    # Superellipse approximation gives macOS/Win11-like smooth squircle corners
    draw.rounded_rectangle([i, i, big - 1 - i, big - 1 - i], radius=r, fill=255)
    return mask.resize((size, size), Image.Resampling.LANCZOS)


def square_crop_from_bbox(im: Image.Image, bbox: tuple[int, int, int, int], pad: int = 2) -> Image.Image:
    x0, y0, x1, y1 = bbox
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    side = max(x1 - x0, y1 - y0) + pad * 2
    left = max(0, int(round(cx - side / 2)))
    top = max(0, int(round(cy - side / 2)))
    right = min(im.width, int(round(left + side)))
    bottom = min(im.height, int(round(top + side)))
    return im.crop((left, top, right, bottom))


def save_png_and_ico(im: Image.Image, stem: str) -> None:
    png_path = os.path.join(OUT, f"{stem}.png")
    ico_path = os.path.join(OUT, f"{stem}.ico")
    im.save(png_path, "PNG")
    # Save largest first; Pillow embeds each requested size cleanly inside the .ico container
    im_256 = im.resize((256, 256), Image.Resampling.LANCZOS)
    im_256.save(ico_path, format="ICO", sizes=ICO_SIZES)
    print(f"SAVED: {png_path} ({im.size})")
    print(f"SAVED: {ico_path} ({os.path.getsize(ico_path)} bytes)")


def detect_bbox(im: Image.Image, thresh: int = 24) -> tuple[int, int, int, int]:
    rgb = im.convert("RGB")
    bg = rgb.getpixel((6, 6))
    px = rgb.load()
    xs, ys = [], []
    for y in range(rgb.height):
        for x in range(rgb.width):
            r, g, b = px[x, y]
            if max(abs(r - bg[0]), abs(g - bg[1]), abs(b - bg[2])) > thresh or (b - r > 16 and g > 55):
                xs.append(x)
                ys.append(y)
    if not xs:
        return (0, 0, rgb.width, rgb.height)
    return (min(xs), min(ys), max(xs), max(ys))


def build_cyber_minimal() -> Image.Image:
    raw = Image.open(os.path.join(VARIANTS, "variant-5.jpg")).convert("RGBA")
    bbox = detect_bbox(raw, thresh=26)
    print("variant-5 detected bbox:", bbox)
    cropped = square_crop_from_bbox(raw, bbox, pad=10).resize((1024, 1024), Image.Resampling.LANCZOS)

    overlay = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    bar_w = 536
    bar_h = 26
    bar_x0 = (1024 - bar_w) // 2 - 22  # balanced against bottom-right download arrow
    bar_y0 = 876
    bar_x1 = bar_x0 + bar_w
    bar_y1 = bar_y0 + bar_h
    radius = bar_h // 2

    # Clean flat cyber-minimal progress bar matching Pixel Cyan accent (#38BDF8)
    draw.rounded_rectangle([bar_x0, bar_y0, bar_x1, bar_y1], radius=radius, fill=(24, 34, 48, 255))
    fill_w = int(bar_w * 0.68)
    draw.rounded_rectangle([bar_x0, bar_y0, bar_x0 + fill_w, bar_y1], radius=radius, fill=(56, 189, 248, 255))

    composed = Image.alpha_composite(cropped, overlay)
    mask = squircle_mask(1024, radius=228, inset=6)
    composed.putalpha(mask)
    save_png_and_ico(composed, "cyber-minimal")
    return composed


def build_obsidian_3d() -> Image.Image:
    raw = Image.open(os.path.join(VARIANTS, "variant-4.jpg")).convert("RGBA")
    bbox = detect_bbox(raw, thresh=26)
    print("variant-4 detected bbox:", bbox)
    cropped = square_crop_from_bbox(raw, bbox, pad=10).resize((1024, 1024), Image.Resampling.LANCZOS)
    mask = squircle_mask(1024, radius=232, inset=6)
    cropped.putalpha(mask)
    save_png_and_ico(cropped, "obsidian-3d")
    return cropped


def build_pixel_cyan() -> Image.Image:
    raw = Image.open(os.path.join(VARIANTS, "variant-3.png")).convert("RGBA")
    if raw.size != (1024, 1024):
        raw = raw.resize((1024, 1024), Image.Resampling.LANCZOS)
    # Apply clean squircle mask matching the other two icons so corners are guaranteed transparent
    mask = squircle_mask(1024, radius=224, inset=0)
    out = raw.copy()
    existing_a = out.split()[3]
    combined = Image.eval(existing_a, lambda v: v)
    from PIL import ImageChops
    out.putalpha(ImageChops.multiply(existing_a, mask))
    save_png_and_ico(out, "pixel-cyan")
    return out


def build_preview(cyber: Image.Image, obsidian: Image.Image, pixel: Image.Image) -> None:
    items = [
        ("cyber-minimal (default)", cyber),
        ("obsidian-3d", obsidian),
        ("pixel-cyan", pixel),
    ]
    cell_w, cell_h, pad = 380, 440, 36
    W = len(items) * cell_w + (len(items) + 1) * pad
    H = cell_h + pad * 2 + 64
    canvas = Image.new("RGB", (W, H), (24, 25, 31))
    draw = ImageDraw.Draw(canvas)

    # Subtle checkerboard tile helper inside cells so transparency at corners is clearly visible
    for idx, (label, img) in enumerate(items):
        x = pad + idx * (cell_w + pad)
        y = 64 + pad
        draw.rounded_rectangle([x, y, x + cell_w, y + cell_h], radius=22, fill=(38, 40, 50), outline=(66, 72, 86), width=2)
        # Checkerboard behind icon area
        sq = 320
        ox = x + (cell_w - sq) // 2
        oy = y + 32
        tile = 16
        for ty in range(0, sq, tile):
            for tx in range(0, sq, tile):
                col = (52, 55, 68) if ((tx // tile + ty // tile) % 2 == 0) else (42, 45, 56)
                draw.rectangle([ox + tx, oy + ty, ox + tx + tile - 1, oy + ty + tile - 1], fill=col)
        thumb = img.resize((sq, sq), Image.Resampling.LANCZOS)
        canvas.paste(thumb, (ox, oy), thumb)
        tw = draw.textlength(label)
        try:
            from PIL import ImageFont
            f = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 22)
            tw = draw.textlength(label, font=f)
            draw.text((x + (cell_w - tw) / 2, y + 378), label, fill=(235, 240, 246), font=f)
        except Exception:
            draw.text((x + (cell_w - tw) / 2, y + 378), label, fill=(235, 240, 246))

    try:
        from PIL import ImageFont
        ft = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 30)
        draw.text((pad, 20), "JS DW - Final Transparent Squircle Icons (.ico 16-256px)", fill=(244, 244, 245), font=ft)
    except Exception:
        draw.text((pad, 24), "JS DW - Final Transparent Squircle Icons", fill=(244, 244, 245))

    out_path = os.path.join(ROOT, "docs", "final_icons.png")
    canvas.save(out_path, "PNG")
    print(f"SAVED PREVIEW: {out_path}")


if __name__ == "__main__":
    cyber = build_cyber_minimal()
    obsidian = build_obsidian_3d()
    pixel = build_pixel_cyan()
    build_preview(cyber, obsidian, pixel)
