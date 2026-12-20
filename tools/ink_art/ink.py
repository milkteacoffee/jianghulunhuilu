#!/usr/bin/env python3
"""人工选稿 → 检查/压缩预览 → 明确批准 → 新建单文件游戏副本（Python 3.10+，Pillow + WebP）。

在项目根目录，指定文件而非目录；可用多个 键=图片 参数，带空格时整项加引号：
  python -B tools/ink_art/ink.py check node/n1=tools/ink_art/luoxia.png --preview review.png
  python -B tools/ink_art/ink.py pack source.html -o copy.html --approved node/n1=tools/ink_art/luoxia.png
  python -B tools/ink_art/ink.py verify copy.html

先人工检查图中无字、无角色或交互点，地标另查无路/光圈/雾/脚印、深浅底无白边。
--approved 只列审定稿，不扫描文件夹；请勿传草稿、占位图或联系表。已有键按明确指定
更新，其余保留。所有输出必须是新文件。校验尺寸是运行时预算，母版另存；不拉伸或放大。
地标：透明，短边 >=96，宽高比 0.75~2，最长边压到 384，最多 64 KiB。
净景：不透明，短边 >=360，长短边比 4:3~2:1，最长边压到 1600，最多 400 KiB。
输入最多 24 MiB / 4096x4096，内嵌字典总计最多 24 MiB。只按本轮允许的键族打包。
"""
import argparse
import base64
import io
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps, UnidentifiedImageError
from prompts import handbook

BEGIN = b'/*INK_ART_BEGIN*/'
END = b'/*INK_ART_END*/'
PREFIX = b'var INK_ART='
URL = 'data:image/webp;base64,'
MAX_BYTES = 24 * 1024 * 1024
# 加入新的键族时，先在游戏确认绘制语义；具体键始终必须存在于手册。
GROUPS = {'node': 'landmark', 'town': 'scene', 'room': 'scene', 'local': 'scene', 'lane': 'scene'}
BUDGET = {'landmark': (384, 64 * 1024), 'scene': (1600, 400 * 1024)}


def profile(key, book):
    family = key.partition('/')[0]
    if key not in book or family not in GROUPS:
        raise ValueError(f'{key} 不在手册或本轮可打包范围内')
    return GROUPS[family]


def inspect_image(data, kind, fmt, packed=False):
    side, cap = BUDGET[kind]
    if len(data) > (cap if packed else MAX_BYTES):
        raise ValueError('图片文件超预算')
    with Image.open(io.BytesIO(data), formats=['PNG', 'WEBP']) as im:
        if im.format != fmt or getattr(im, 'n_frames', 1) != 1:
            raise ValueError('格式与扩展名不符或含多帧')
        if max(im.size) > (side if packed else 4096):
            raise ValueError(f'像素尺寸过大 {im.size}')
        if 'ink_review' in im.info:
            raise ValueError('联系表不能入包')
        im = ImageOps.exif_transpose(im).convert('RGBA')
    w, h = im.size
    alpha = im.getchannel('A')
    if kind == 'landmark':
        if min(w, h) < 96 or not 0.75 <= w / h <= 2:
            raise ValueError(f'地标尺寸或比例不符 {w}x{h}')
        hist = alpha.histogram()
        if hist[0] < w*h*.05 or sum(hist[192:]) < w*h*.03:
            raise ValueError('地标需有足够透明留白及可见主体')
        if any(alpha.getpixel((x, y)) for x in (0, w-1) for y in (0, h-1)):
            raise ValueError('地标四角应全透明，请检查抠图')
    else:
        if min(w, h) < 360 or not 4/3 <= max(w, h)/min(w, h) <= 2:
            raise ValueError(f'净景尺寸或比例不符 {w}x{h}')
        if alpha.getextrema() != (255, 255):
            raise ValueError('净景不应含透明像素')
        if im.convert('RGB').getcolors(1):
            raise ValueError('不能使用纯色占位图')
    return im


def encode(path, kind):
    fmt = {'.png': 'PNG', '.webp': 'WEBP'}.get(path.suffix.lower())
    if not fmt or not path.is_file() or path.stat().st_size > MAX_BYTES:
        raise ValueError(f'{path} 需为 24 MiB 以内 PNG/WebP 文件')
    if path.stem.lower().startswith(('draft_', 'placeholder', 'preview_', 'mock_')):
        raise ValueError('请先审稿并单独导出正式文件')
    raw = path.read_bytes()
    image = inspect_image(raw, kind, fmt)
    side, cap = BUDGET[kind]
    original = image.size
    image.thumbnail((side, side), Image.Resampling.LANCZOS)
    image.info.clear()
    for quality in (92, 86, 80, 74, 68):
        buf = io.BytesIO()
        image.save(buf, 'WEBP', quality=quality, method=6)
        if buf.tell() <= cap:
            data = buf.getvalue()
            final = inspect_image(data, kind, 'WEBP', True)
            print(f'  {original[0]}x{original[1]} {len(raw)} B → WebP q{quality} {final.width}x{final.height} {len(data)} B')
            return URL + base64.b64encode(data).decode('ascii'), final
    raise ValueError(f'压缩后仍超过 {cap//1024} KiB，请人工优化后重试')


def sheet(thumbnails, target):
    if target.suffix.lower() != '.png':
        raise ValueError('联系表需为 .png')
    page = Image.new('RGB', (800, 192 * len(thumbnails)), '#233438')
    pen = ImageDraw.Draw(page)
    for i, (key, pic) in enumerate(thumbnails):
        y = i*192
        pen.text((12, y+4), 'REVIEW ONLY     '+key+'     /     WEBP     /     24   32   48 px', '#e9cd8d')
        for col, color in enumerate(('#0c2022', '#f1e2c0')):
            x = 400*col
            pen.rectangle((x, y+23, x+399, y+190), fill=color)
            for offset, width in ((116, 218), (258, 24), (298, 32), (354, 48)):
                chip = ImageOps.contain(pic, (width, min(158, width)), Image.Resampling.LANCZOS)
                page.paste(chip, (x+offset-chip.width//2, y+106-chip.height//2), chip)
    from PIL.PngImagePlugin import PngInfo
    info = PngInfo()
    info.add_text('ink_review', 'not an asset')
    with target.open('xb') as fp:
        page.save(fp, 'PNG', pnginfo=info)


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f'重复键 {key}')
        result[key] = value
    return result


def unpack(html, book):
    if html.count(BEGIN) != 1 or html.count(END) != 1:
        raise ValueError('需要唯一一对 INK_ART 锚点')
    left, _, after = html.partition(BEGIN)
    code, _, right = after.partition(END)
    if not (code.startswith(PREFIX) and code.endswith(b';')) or b'\r' in code or b'\n' in code:
        raise ValueError('锚点内须为单行 var INK_ART={...};')
    body = code[len(PREFIX):-1]
    if len(body) > MAX_BYTES:
        raise ValueError('INK_ART 字典超过 24 MiB')
    assets = json.loads(body, object_pairs_hook=unique)
    if not isinstance(assets, dict):
        raise ValueError('INK_ART 必须为字典')
    for key, uri in assets.items():
        kind = profile(key, book)
        if not isinstance(uri, str) or not uri.startswith(URL):
            raise ValueError(f'{key} 不是 WebP data URL')
        data = base64.b64decode(uri[len(URL):], validate=True)
        inspect_image(data, kind, 'WEBP', True)
    return left + BEGIN + PREFIX, assets, b';' + END + right


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='op', required=True)
    check = commands.add_parser('check', help='校验且试压，不写游戏')
    check.add_argument('images', nargs='+', metavar='键=图片')
    check.add_argument('--preview', type=Path, help='新建压缩后联系表 PNG')
    pack = commands.add_parser('pack', help='仅打包指定审定稿，新建游戏副本')
    pack.add_argument('game', type=Path)
    pack.add_argument('-o', '--output', type=Path, required=True)
    pack.add_argument('--approved', nargs='+', dest='images', required=True, metavar='键=图片')
    verify = commands.add_parser('verify', help='重新解码游戏副本中的图')
    verify.add_argument('game', type=Path)
    args = parser.parse_args()
    book = handbook()[0]
    if args.op != 'check':
        left, assets, right = unpack(args.game.read_bytes(), book)
        if args.op == 'verify':
            print(f'{len(assets)} WebP:', ', '.join(assets))
            return
        if args.output.suffix.lower() != '.html' or args.output.exists():
            raise ValueError('输出必须是未占用的 .html 路径，禁止覆盖')
    else:
        assets = {}
    files = unique(item.split('=', 1) for item in args.images)
    thumbs = []
    for key, name in files.items():
        kind = profile(key, book)
        print(key, '更新' if key in assets else '检查', name)
        assets[key], image = encode(Path(name), kind)
        if args.op == 'check' and args.preview:
            image.thumbnail((218, 158), Image.Resampling.LANCZOS)
            thumbs.append((key, image))
    if args.op == 'check':
        if args.preview:
            sheet(thumbs, args.preview)
        return
    result = left + json.dumps(assets, separators=(',', ':'), sort_keys=True).encode('ascii') + right
    unpack(result, book)
    with args.output.open('xb') as fp:
        fp.write(result)
    print(f'{len(assets)} 个内嵌 WebP → {args.output} ({len(result)} B)')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, Image.DecompressionBombError, SyntaxError) as error:
        sys.exit(f'美术校验：{error}')
