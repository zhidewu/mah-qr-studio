"""生成安卓启动器图标（与网站 index.html 品牌标志完全一致，纯标准库 + 4x 超采样）

网站标志源：
<rect width="32" height="32" rx="9" fill="currentColor"/>
<path d="M7.5 7.5h7v7h-7zm10 0h7v7h-7zm-10 10h7v7h-7zm10 0h3v3h-3zm4 0h3v3h-3zm-4 4h3v3h-3zm4 0h3v3h-3z" fill="#fff"/>

安卓分层：
- ic_launcher.png       紫色圆角方块 + 白色码（由系统再裁切）
- ic_launcher_round.png 紫色圆形底 + 白色码
- ic_launcher_foreground.png  仅白色码，落在 108dp 中央 66dp 安全区内；
                              背景由 @color/ic_launcher_background (#4F46E5) 提供
"""
import os, struct, zlib

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'android', 'app', 'src', 'main', 'res'))
BG = (79, 70, 229, 255)   # #4F46E5
FG = (255, 255, 255, 255)

N = 256.0
K = N / 32.0              # 网站 32x32 viewBox -> 256 归一化画布
CORNER = 9 * K            # rx=9

# 网站 path 的 7 个白色矩形，按 32 -> 256 映射
WHITE_RECTS = [
    (7.5, 7.5, 14.5, 14.5),
    (17.5, 7.5, 24.5, 14.5),
    (7.5, 17.5, 14.5, 24.5),
    (17.5, 17.5, 20.5, 20.5),
    (21.5, 17.5, 24.5, 20.5),
    (17.5, 21.5, 20.5, 24.5),
    (21.5, 21.5, 24.5, 24.5),
]
WHITE_RECTS = [tuple(v * K for v in r) for r in WHITE_RECTS]


def in_round_rect(x, y, x0, y0, x1, y1, r):
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def white_mark(x, y):
    for x0, y0, x1, y1 in WHITE_RECTS:
        if x0 <= x < x1 and y0 <= y < y1:
            return True
    return False


def pixel_color(x, y, mode):
    if mode == 'foreground':
        return FG if white_mark(x, y) else (0, 0, 0, 0)
    if mode == 'round':
        if (x - N / 2) ** 2 + (y - N / 2) ** 2 > (N / 2) ** 2:
            return (0, 0, 0, 0)
        return FG if white_mark(x, y) else BG
    # square：与网站一致的圆角方块，四角透明
    if not in_round_rect(x, y, 0, 0, N, N, CORNER):
        return (0, 0, 0, 0)
    return FG if white_mark(x, y) else BG


def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)


def make_png(size, mode):
    ss = 4
    scale = N / size
    rows = []
    for py in range(size):
        row = bytearray([0])
        for px in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(ss):
                for sx in range(ss):
                    ux = (px + (sx + 0.5) / ss) * scale
                    uy = (py + (sy + 0.5) / ss) * scale
                    c = pixel_color(ux, uy, mode)
                    for i in range(4):
                        acc[i] += c[i]
            row.extend(bytes(v // (ss * ss) for v in acc))
        rows.append(bytes(row))
    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(b''.join(rows), 9))
            + chunk(b'IEND', b''))


DENSITIES = {
    'mdpi': (48, 108),
    'hdpi': (72, 162),
    'xhdpi': (96, 216),
    'xxhdpi': (144, 324),
    'xxxhdpi': (192, 432),
}
for density, (legacy_size, fg_size) in DENSITIES.items():
    folder = os.path.join(ROOT, 'mipmap-' + density)
    os.makedirs(folder, exist_ok=True)
    for name, png in [
        ('ic_launcher.png', make_png(legacy_size, 'square')),
        ('ic_launcher_round.png', make_png(legacy_size, 'round')),
        ('ic_launcher_foreground.png', make_png(fg_size, 'foreground')),
    ]:
        with open(os.path.join(folder, name), 'wb') as f:
            f.write(png)

for xml_path, body in [
    (os.path.join(ROOT, 'values', 'ic_launcher_background.xml'),
     '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
     '    <color name="ic_launcher_background">#4F46E5</color>\n</resources>\n'),
    (os.path.join(ROOT, 'drawable', 'ic_launcher_background.xml'),
     '<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
     '    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n'
     '    <path android:fillColor="#4F46E5" android:pathData="M0,0h108v108h-108z" />\n</vector>\n'),
]:
    with open(xml_path, 'w', encoding='utf-8') as f:
        f.write(body)

print('Android launcher icons synced with website brand mark.')
