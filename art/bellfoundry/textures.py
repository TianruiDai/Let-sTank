"""Procedural hand-painted PBR texture sets for Bellfoundry Street (M1).

Run directly:  python art/bellfoundry/textures.py [output_dir]
Every set writes <name>_albedo.png, <name>_normal.png and <name>_mask.png.
The mask map follows the URP convention: R metallic, G occlusion, A smoothness.
Generation is deterministic and depends only on numpy + Pillow.
"""
import sys
import zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import specs  # noqa: E402

DEFAULT_OUT = HERE.parents[1] / "Unity/Assets/LetsTank/Art/Bellfoundry/Textures"


def _rgb(value):
    if isinstance(value, str):
        value = specs.PALETTE[value] if value in specs.PALETTE else value
        value = value.lstrip("#")
        return np.array([int(value[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)
    return np.asarray(value, dtype=np.float32)


def _seed(name):
    return zlib.crc32(name.encode("utf-8")) & 0xFFFFFFFF


def _rng(name):
    return np.random.default_rng(_seed(name))


def _smoothstep(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _value_noise(rng, size, cells):
    """Tileable bilinear value noise in [0, 1]."""
    cells = max(1, min(int(cells), size))
    grid = rng.random((cells, cells), dtype=np.float32)
    coord = np.arange(size, dtype=np.float32) * (cells / size)
    index = np.floor(coord).astype(np.int64)
    frac = coord - index
    frac = frac * frac * (3.0 - 2.0 * frac)
    i0 = index % cells
    i1 = (index + 1) % cells
    fx = frac[None, :]
    fy = frac[:, None]
    g00 = grid[np.ix_(i0, i0)]
    g01 = grid[np.ix_(i0, i1)]
    g10 = grid[np.ix_(i1, i0)]
    g11 = grid[np.ix_(i1, i1)]
    top = g00 * (1.0 - fx) + g01 * fx
    bottom = g10 * (1.0 - fx) + g11 * fx
    return (top * (1.0 - fy) + bottom * fy).astype(np.float32)


def _fbm(rng, size, cells, octaves=4, gain=0.5):
    total = np.zeros((size, size), dtype=np.float32)
    amplitude = 1.0
    norm = 0.0
    for octave in range(octaves):
        current = min(cells * (1 << octave), size // 2)
        total += _value_noise(rng, size, current) * amplitude
        norm += amplitude
        amplitude *= gain
    return total / norm


def _mix(base, color, mask):
    mask = np.asarray(mask, dtype=np.float32)
    if mask.ndim == 0:
        return base + (color - base) * mask
    return base + (color - base) * mask[..., None]


def _shade(color, factor):
    return np.clip(color * factor, 0.0, 1.0)


def _normal_from_height(height, strength):
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    nx = -dx * strength
    ny = dy * strength
    nz = np.ones_like(height)
    normal = np.stack([nx, ny, nz], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    return normal * 0.5 + 0.5


def _mask(metallic, occlusion, smoothness):
    size = metallic.shape
    out = np.zeros((size[0], size[1], 4), dtype=np.float32)
    out[..., 0] = np.clip(metallic, 0.0, 1.0)
    out[..., 1] = np.clip(occlusion, 0.0, 1.0)
    out[..., 3] = np.clip(smoothness, 0.0, 1.0)
    return out


def _save(path, pixels, mode="RGB"):
    data = np.clip(pixels * 255.0 + 0.5, 0.0, 255.0).astype(np.uint8)
    Image.fromarray(data, mode).save(path)


def _grid(size):
    yy, xx = np.mgrid[0:size, 0:size]
    return yy.astype(np.float32), xx.astype(np.float32)


def _brick(size=512):
    rng = _rng("brick")
    yy, xx = _grid(size)
    row_h, brick_w = size // 8, size // 4
    row = (yy // row_h).astype(np.int64)
    offset = (row % 2) * (brick_w // 2)
    local_x = (xx.astype(np.int64) + offset) % size
    lx = (local_x % brick_w).astype(np.float32)
    ly = (yy % row_h).astype(np.float32)
    col = (local_x // brick_w).astype(np.int64)
    wall, light, smoke = _rgb("brick_wall"), _rgb("brick_light"), _rgb("brick_smoke")
    tones = np.zeros((8, 4, 3), dtype=np.float32)
    for r in range(8):
        for c in range(4):
            pick = rng.random()
            base = wall if pick < 0.45 else (light if pick < 0.70 else smoke)
            tones[r, c] = np.clip(base * (1.0 + (rng.random() - 0.5) * 0.10), 0.0, 1.0)
    pixels = tones[row, col].copy()
    brush = _fbm(rng, size, 8, 4) - 0.5
    pixels = np.clip(pixels + brush[..., None] * 0.09, 0.0, 1.0)
    mortar = (lx < 7) | (ly < 7)
    pixels[mortar] = _rgb("limestone") * 0.92
    soot = _smoothstep(0.52, 0.80, _fbm(rng, size, 3, 3)) * 0.45
    pixels = _mix(pixels, smoke, soot * (~mortar))
    streak = _smoothstep(0.58, 0.82, _value_noise(rng, size, 36)) * 0.16
    pixels = _mix(pixels, smoke, streak * (~mortar))
    height = np.where(mortar, 0.22, 0.68 + brush * 0.22 + tones[row, col, 0] * 0.08)
    height = height + (_fbm(rng, size, 64, 2) - 0.5) * 0.08
    normal = _normal_from_height(height.astype(np.float32), 3.4)
    wet = _smoothstep(0.55, 0.8, _fbm(rng, size, 4, 3))
    metallic = np.zeros_like(height)
    ao = np.where(mortar, 0.60, np.clip(0.80 + 0.20 * height, 0.0, 1.0))
    smooth = np.where(mortar, 0.18, 0.24 + wet * 0.16 - brush * 0.04)
    return {"albedo": pixels, "normal": normal, "mask": _mask(metallic, ao, smooth)}


def _stone(size=512):
    rng = _rng("stone")
    yy, xx = _grid(size)
    row_h, block_w = size // 4, size // 2
    row = (yy // row_h).astype(np.int64)
    offset = (row % 2) * (block_w // 2)
    local_x = (xx.astype(np.int64) + offset) % size
    lx = (local_x % block_w).astype(np.float32)
    ly = (yy % row_h).astype(np.float32)
    col = (local_x // block_w).astype(np.int64)
    limestone, shadow = _rgb("limestone"), _rgb("shadow")
    tones = np.zeros((4, 2, 3), dtype=np.float32)
    for r in range(4):
        for c in range(2):
            base = limestone * (0.90 + rng.random() * 0.16)
            if rng.random() < 0.22:
                base = _mix(base, shadow, 0.25)
            tones[r, c] = np.clip(base, 0.0, 1.0)
    pixels = tones[row, col].copy()
    brush = _fbm(rng, size, 5, 4) - 0.5
    pixels = np.clip(pixels + brush[..., None] * 0.11, 0.0, 1.0)
    highlight = _smoothstep(0.55, 0.78, _fbm(rng, size, 3, 3))
    pixels = _mix(pixels, _rgb("limestone") * 1.08, highlight * 0.35)
    joint = (lx < 7) | (ly < 7)
    pixels[joint] = _rgb("shadow") * 1.18
    edge = (~joint) & ((lx < 16) | (ly < 16))
    pixels = _mix(pixels, shadow, edge * 0.18)
    height = np.where(joint, 0.12, 0.62 + brush * 0.20 + highlight * 0.08)
    height = height + (_fbm(rng, size, 48, 2) - 0.5) * 0.06
    normal = _normal_from_height(height.astype(np.float32), 4.0)
    wet = _smoothstep(0.55, 0.8, _fbm(rng, size, 4, 2))
    metallic = np.zeros_like(height)
    ao = np.where(joint, 0.55, np.clip(0.82 + 0.18 * height, 0.0, 1.0))
    smooth = np.where(joint, 0.20, 0.28 + wet * 0.14 - brush * 0.05)
    return {"albedo": pixels, "normal": normal, "mask": _mask(metallic, ao, smooth)}


def _wood_roof(size=512):
    rng = _rng("wood_roof")
    yy, xx = _grid(size)
    row_h, tile_w = size // 8, size // 8
    row = (yy // row_h).astype(np.int64)
    offset = (row % 2) * (tile_w // 2)
    local_x = (xx.astype(np.int64) + offset) % size
    lx = (local_x % tile_w).astype(np.float32)
    ly = (yy % row_h).astype(np.float32)
    col = (local_x // tile_w).astype(np.int64)
    wood_dark, wood_tile, smoke = _rgb("wood_dark"), _rgb("wood_tile"), _rgb("brick_smoke")
    tones = np.zeros((8, 8, 3), dtype=np.float32)
    for r in range(8):
        for c in range(8):
            pick = rng.random()
            base = wood_dark if pick < 0.50 else (wood_tile if pick < 0.82 else smoke)
            tones[r, c] = np.clip(base * (1.0 + (rng.random() - 0.5) * 0.10), 0.0, 1.0)
    pixels = tones[row, col].copy()
    gap = lx < 3
    bottom_edge = _smoothstep(50, 63, ly)
    pixels = np.clip(pixels * (1.0 - bottom_edge * 0.28)[..., None], 0.0, 1.0)
    pixels[gap] = _rgb("wood_dark") * 0.55
    grain = _fbm(rng, size, 8, 3) - 0.5
    pixels = np.clip(pixels + grain[..., None] * 0.09, 0.0, 1.0)
    weather = _smoothstep(0.55, 0.8, _fbm(rng, size, 3, 3))
    pixels = _mix(pixels, _rgb("wood_tile") * 0.92, weather * 0.22 * (~gap))
    height = 0.72 - bottom_edge * 0.22 + grain * 0.14 - tones[row, col, 0] * 0.05
    height = np.where(gap, 0.15, height) + (_fbm(rng, size, 64, 2) - 0.5) * 0.05
    normal = _normal_from_height(height.astype(np.float32), 3.8)
    metallic = np.zeros_like(height)
    ao = np.where(gap, 0.50, np.clip(0.85 - bottom_edge * 0.25, 0.0, 1.0))
    smooth = np.where(gap, 0.18, 0.25 + weather * 0.10 + grain * 0.05)
    return {"albedo": pixels, "normal": normal, "mask": _mask(metallic, ao, smooth)}


def _metal(size=512):
    rng = _rng("metal")
    yy, xx = _grid(size)
    panel = size // 2
    lx = (xx.astype(np.int64) % panel).astype(np.float32)
    ly = (yy.astype(np.int64) % panel).astype(np.float32)
    px = (xx // panel).astype(np.int64)
    py = (yy // panel).astype(np.int64)
    iron, steel, patina = _rgb("iron"), _rgb("industrial_metal"), _rgb("patina")
    tones = np.zeros((2, 2, 3), dtype=np.float32)
    for r in range(2):
        for c in range(2):
            base = iron if (r + c) % 2 == 0 else steel
            if rng.random() < 0.25:
                base = _mix(iron, steel, 0.5)
            tones[r, c] = base
    pixels = tones[py, px].copy()
    seam = (lx < 6) | (ly < 6)
    brush = (_fbm(rng, size, 24, 2) - 0.5) * 0.10
    pixels = np.clip(pixels + brush[..., None], 0.0, 1.0)
    inset, spacing = 22.0, 42.0
    rivet = np.zeros((size, size), dtype=np.float32)
    for edge_x in (inset, panel - inset):
        for k in range(6):
            cy = inset + k * spacing
            rivet = np.maximum(rivet, np.exp(-((lx - edge_x) ** 2 + (ly - cy) ** 2) / (2 * 6.0 ** 2)))
    for edge_y in (inset, panel - inset):
        for k in range(6):
            cx = inset + k * spacing
            rivet = np.maximum(rivet, np.exp(-((lx - cx) ** 2 + (ly - edge_y) ** 2) / (2 * 6.0 ** 2)))
    rivet = rivet * (~seam)
    pixels = np.clip(pixels * (1.0 + rivet * 0.55)[..., None] + rivet[..., None] * 0.06, 0.0, 1.0)
    rust = _smoothstep(0.54, 0.68, _fbm(rng, size, 4, 4)) * (1.0 - rivet * 0.4) * (~seam)
    patina_tint = np.clip(patina * (0.85 + 0.25 * _fbm(rng, size, 8, 2))[..., None], 0.0, 1.0)
    pixels = _mix(pixels, patina_tint, rust * 0.78)
    pixels[seam] = _rgb("iron") * 0.5
    height = 0.62 + brush * 0.35 + rivet * 0.30 - rust * 0.05
    height = np.where(seam, 0.12, height) + (_fbm(rng, size, 64, 2) - 0.5) * 0.04
    normal = _normal_from_height(height.astype(np.float32), 4.2)
    metallic = np.where(seam, 0.5, 0.88 - rust * 0.62)
    ao = np.where(seam, 0.58, np.clip(0.90 - rust * 0.12 + rivet * 0.05, 0.0, 1.0))
    smooth = np.where(seam, 0.25, 0.52 + brush * 0.4 - rust * 0.32 + rivet * 0.08)
    return {"albedo": pixels, "normal": normal, "mask": _mask(metallic, ao, smooth)}


def _glass_emission(size=512):
    rng = _rng("glass_emission")
    yy, xx = _grid(size)
    frame = np.zeros((size, size), dtype=bool)
    frame |= (xx < 20) | (xx > size - 20) | (yy < 20) | (yy > size - 20)
    frame |= np.abs(xx - size / 2) < 8
    frame |= np.abs(yy - size * 0.44) < 6
    cell_x = ((xx % (size / 2)) - size / 4) / (size / 4)
    cell_y = ((yy % (size / 2)) - size / 4) / (size / 4)
    glow = np.exp(-(cell_x ** 2 + cell_y ** 2) * 0.9)
    pixels = _rgb("indoor_light") * (0.86 + 0.22 * glow[..., None])
    band = ((xx * 0.55 - yy * 0.85) % 150.0) / 150.0
    streak = _smoothstep(0.44, 0.48, band) * (1.0 - _smoothstep(0.50, 0.54, band))
    pixels = _mix(np.clip(pixels, 0.0, 1.0), _rgb("gas_lamp"), streak * 0.9)
    brush = _fbm(rng, size, 6, 3) - 0.5
    pixels = np.clip(pixels + brush[..., None] * 0.05, 0.0, 1.0)
    bar = _rgb("iron")
    pixels[frame] = np.clip(bar + brush[frame][..., None] * 0.14 + 0.015, 0.0, 1.0)
    height = np.where(frame, 1.0, 0.35 + brush * 0.08 + streak * 0.03)
    height = height + (_fbm(rng, size, 64, 2) - 0.5) * 0.02
    normal = _normal_from_height(height.astype(np.float32), 3.0)
    metallic = np.zeros((size, size), dtype=np.float32)
    ao = np.where(frame, 0.72, np.clip(0.82 + 0.18 * glow, 0.0, 1.0))
    smooth = np.where(frame, 0.30, 0.86 + 0.06 * streak)
    return {"albedo": pixels, "normal": normal, "mask": _mask(metallic, ao, smooth)}


def _font(px, bold=True):
    names = ("georgiab.ttf", "georgia.ttf", "timesbd.ttf", "arialbd.ttf") if bold else ("georgia.ttf", "times.ttf", "arial.ttf")
    fonts_dir = Path("C:/Windows/Fonts")
    for name in names:
        path = fonts_dir / name
        if path.exists():
            try:
                return ImageFont.truetype(str(path), px)
            except OSError:
                pass
    try:
        return ImageFont.load_default(size=px)
    except TypeError:
        return ImageFont.load_default()


def _text(draw, center, text, font, fill):
    box = draw.textbbox((0, 0), text, font=font)
    width, height = box[2] - box[0], box[3] - box[1]
    draw.text((center[0] - width / 2 - box[0], center[1] - height / 2 - box[1]), text, font=font, fill=fill)


def _bell(draw, cx, cy, scale, fill, accent):
    s = scale
    draw.polygon([(cx - 34 * s, cy + 30 * s), (cx - 28 * s, cy - 18 * s), (cx, cy - 46 * s),
                  (cx + 28 * s, cy - 18 * s), (cx + 34 * s, cy + 30 * s)], fill=fill)
    draw.rounded_rectangle((cx - 44 * s, cy + 26 * s, cx + 44 * s, cy + 40 * s), radius=6 * s, fill=fill)
    draw.ellipse((cx - 14 * s, cy - 68 * s, cx + 14 * s, cy - 44 * s), fill=fill)
    draw.ellipse((cx - 12 * s, cy + 36 * s, cx + 12 * s, cy + 60 * s), fill=accent)


def _signage(size=1024):
    import math

    def c(key):
        h = specs.PALETTE[key].lstrip("#")
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

    def shade(color, delta):
        return tuple(max(0, min(255, v + delta)) for v in color)

    paper, red, dark, ink = c("paper"), c("warning_red"), c("wood_dark"), c("ink")
    brass, iron, stone = c("brass"), c("iron"), c("limestone")
    scale = size / 1024.0

    # Each sign is painted on its own patch (aspect matching the module face
    # mapped to specs.SIGNAGE_UV) and pasted into the shared atlas.
    img = Image.new("RGB", (size, size), dark)

    def patch(name, fill):
        x0, y0, x1, y1 = specs.SIGNAGE_REGIONS[name]
        pw, ph = int((x1 - x0) * scale), int((y1 - y0) * scale)
        surface = Image.new("RGB", (pw, ph), fill)
        return surface, ImageDraw.Draw(surface)

    def paste(name, surface):
        x0, y0, _, _ = specs.SIGNAGE_REGIONS[name]
        img.paste(surface, (int(x0 * scale), int(y0 * scale)))

    # Tavern hanging board: THE FOUNDRY ARMS (480x400).
    p, d = patch("tavern", dark)
    for x in range(10, 480, 24):
        d.line((x, 0, x, 400), fill=shade(dark, -14), width=2)
    d.rectangle((8, 8, 472, 392), outline=brass, width=8)
    d.rectangle((26, 26, 454, 374), outline=brass, width=2)
    _bell(d, 240, 148, 1.3, brass, red)
    _text(d, (240, 276), "THE FOUNDRY", _font(48), brass)
    _text(d, (240, 336), "ARMS", _font(62), brass)
    for cx, cy in ((40, 40), (440, 40), (40, 360), (440, 360)):
        d.ellipse((cx - 6, cy - 6, cx + 6, cy + 6), fill=brass)
    paste("tavern", p)

    # Shop fascia: HARBOR & CO. (1024x176).
    p, d = patch("fascia", iron)
    d.rectangle((0, 0, 1024, 14), fill=red)
    d.rectangle((0, 162, 1024, 176), fill=red)
    d.line((18, 32, 1006, 32), fill=brass, width=3)
    d.line((18, 144, 1006, 144), fill=brass, width=3)
    _text(d, (512, 88), "HARBOR & CO.", _font(88), paper)
    for cx, cy in ((32, 44), (992, 44), (32, 132), (992, 132)):
        d.ellipse((cx - 7, cy - 7, cx + 7, cy + 7), fill=brass)
    paste("fascia", p)

    # Vertical blade light boxes: HOTEL (brass on iron), BELLS (paper on wood), 224x448.
    for name, label, back, front in (("blade", "HOTEL", iron, brass), ("blade_b", "BELLS", dark, paper)):
        p, d = patch(name, back)
        d.rectangle((10, 12, 214, 436), outline=red, width=10)
        d.rectangle((26, 30, 198, 418), fill=shade(back, 26))
        font = _font(50)
        for i, ch in enumerate(label):
            _text(d, (112, 76 + i * 80), ch, font, front)
        paste(name, p)

    # Poster A: KEEP THE BELLS RINGING (384x256).
    p, d = patch("poster_a", paper)
    d.rectangle((0, 0, 384, 62), fill=red)
    _text(d, (192, 31), "KEEP THE BELLS", _font(40), paper)
    _bell(d, 100, 168, 0.95, ink, red)
    _text(d, (280, 128), "RINGING", _font(40), ink)
    _text(d, (280, 180), "THE FOUNDRY", _font(20), ink)
    _text(d, (280, 208), "NEEDS YOU", _font(20), ink)
    d.line((20, 238, 364, 238), fill=ink, width=3)
    paste("poster_a", p)

    # Poster B: BLACKOUT - LIGHTS DOWN (384x256).
    p, d = patch("poster_b", paper)
    d.rectangle((0, 0, 150, 256), fill=red)
    _bell(d, 75, 104, 0.95, paper, ink)
    _text(d, (75, 216), "BLACKOUT", _font(24), paper)
    _text(d, (266, 76), "LIGHTS", _font(54), ink)
    _text(d, (266, 146), "DOWN", _font(54), ink)
    d.rectangle((164, 194, 372, 212), fill=red)
    _text(d, (268, 232), "SHADES DRAWN AFTER ALARM", _font(16), ink)
    paste("poster_b", p)

    # Newspaper A: THE HARBOUR GAZETTE (144x144).
    p, d = patch("paper_a", paper)
    _text(d, (72, 15), "THE HARBOUR", _font(15), ink)
    _text(d, (72, 33), "GAZETTE", _font(20), ink)
    d.line((10, 48, 134, 48), fill=ink, width=2)
    rng = _rng("signage:paper_a")
    for row in range(5):
        y = 57 + row * 16
        for col in range(2):
            x0 = 10 + col * 66
            d.line((x0, y, x0 + 48 + int(rng.random() * 8), y), fill=ink, width=3)
            d.line((x0, y + 6, x0 + 34 + int(rng.random() * 10), y + 6), fill=ink, width=2)
    d.rectangle((62, 108, 78, 122), fill=red)
    paste("paper_a", p)

    # Newspaper B: FOUNDRY NEWS (144x144).
    p, d = patch("paper_b", paper)
    d.rectangle((10, 10, 134, 25), fill=ink)
    _text(d, (72, 17), "FOUNDRY NEWS", _font(13), paper)
    d.rectangle((10, 32, 64, 86), fill=tuple(int((a + b) / 2) for a, b in zip(ink, paper)))
    d.rectangle((10, 32, 64, 86), outline=ink, width=3)
    d.line((13, 83, 61, 35), fill=ink, width=3)
    for row in range(3):
        y = 38 + row * 17
        d.line((72, y, 134, y), fill=ink, width=3)
        d.line((72, y + 6, 124, y + 6), fill=ink, width=2)
    for row in range(3):
        y = 96 + row * 16
        d.line((10, y, 134, y), fill=ink, width=3)
        d.line((10, y + 6, 128, y + 6), fill=ink, width=2)
    d.rectangle((118, 96, 134, 110), fill=red)
    paste("paper_b", p)

    # Clock face (256x256).
    p, d = patch("clock", stone)
    cx, cy = 128, 128
    d.ellipse((cx - 116, cy - 116, cx + 116, cy + 116), outline=brass, width=10)
    d.ellipse((cx - 100, cy - 100, cx + 100, cy + 100), outline=ink, width=3)
    for i in range(12):
        angle = math.radians(i * 30)
        r0, r1 = (76, 94) if i % 3 == 0 else (84, 94)
        width = 5 if i % 3 == 0 else 3
        d.line((cx + math.sin(angle) * r0, cy - math.cos(angle) * r0,
                cx + math.sin(angle) * r1, cy - math.cos(angle) * r1), fill=ink, width=width)
    d.line((cx, cy, cx - 44, cy - 34), fill=brass, width=9)
    d.line((cx, cy, cx + 54, cy - 58), fill=brass, width=6)
    d.ellipse((cx - 13, cy - 13, cx + 13, cy + 13), fill=brass)
    d.ellipse((cx - 5, cy - 5, cx + 5, cy + 5), fill=red)
    for i in range(4):
        angle = math.radians(i * 90 + 45)
        px, py = cx + math.sin(angle) * 106, cy - math.cos(angle) * 106
        d.ellipse((px - 3, py - 3, px + 3, py + 3), fill=brass)
    paste("clock", p)

    # Poster C: FOR THE FRONT (232x144).
    p, d = patch("poster_c", red)
    _bell(d, 64, 76, 0.85, paper, ink)
    _text(d, (166, 52), "FOR THE", _font(26), paper)
    _text(d, (166, 100), "FRONT", _font(38), paper)
    paste("poster_c", p)

    # Hand-painted aging: light stains, fine grain, creases for normal detail.
    pixels = np.asarray(img, dtype=np.float32) / 255.0
    rng = _rng("signage_age")
    stain = (_fbm(rng, size, 5, 3) - 0.5) * 0.12
    pixels = np.clip(pixels * (1.0 + stain[..., None]), 0.0, 1.0)
    fine = (_fbm(rng, size, 48, 2) - 0.5) * 0.04
    pixels = np.clip(pixels + fine[..., None], 0.0, 1.0)
    grime = _smoothstep(0.32, 0.74, _fbm(rng, size, 9, 3))
    pixels = np.clip(pixels * (0.95 + 0.08 * grime)[..., None], 0.0, 1.0)
    height = 0.5 + (_fbm(rng, size, 6, 3) - 0.5) * 0.05
    normal = _normal_from_height(height.astype(np.float32), 1.8)
    metallic = np.zeros((size, size), dtype=np.float32)
    ao = np.clip(0.80 + 0.20 * grime + fine * 0.8, 0.0, 1.0)
    smooth = np.clip(0.34 + stain * 0.5, 0.0, 1.0)
    return {"albedo": pixels, "normal": normal, "mask": _mask(metallic, ao, smooth)}


GENERATORS = {
    "brick": _brick,
    "stone": _stone,
    "wood_roof": _wood_roof,
    "metal": _metal,
    "glass_emission": _glass_emission,
    "signage": _signage,
}


def generate_set(name, out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    maps = GENERATORS[name](specs.TEXTURE_SETS[name]["size"])
    written = []
    for kind in ("albedo", "normal", "mask"):
        path = out / f"{name}_{kind}.png"
        _save(path, maps[kind], "RGBA" if kind == "mask" else "RGB")
        written.append(path)
    return written


def generate_all(out_dir):
    files = []
    for name in specs.TEXTURE_SETS:
        files.extend(generate_set(name, out_dir))
    return files


def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    out = Path(args[0]) if args else DEFAULT_OUT
    files = generate_all(out)
    print(f"generated {len(files)} textures -> {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
