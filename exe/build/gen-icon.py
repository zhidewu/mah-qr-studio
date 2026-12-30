"""生成 Windows 应用图标 icon.ico（与网站 index.html 品牌标志完全一致）

网站标志源：
<rect width="32" height="32" rx="9" fill="currentColor"/>
<path d="M7.5 7.5h7v7h-7zm10 0h7v7h-7zm-10 10h7v7h-7zm10 0h3v3h-3zm4 0h3v3h-3zm-4 4h3v3h-3zm4 0h3v3h-3z" fill="#fff"/>
"""
import os, struct, zlib

SIZE = 256
BG = (79, 70, 229, 255)   # #4F46E5
FG = (255, 255, 255, 255)
K = SIZE / 32.0
CORNER = 9 * K

WHITE_RECTS = [tuple(v * K for v in r) for r in [
    (7.5, 7.5, 14.5, 14.5),
    (17.5, 7.5, 24.5, 14.5),
    (7.5, 17.5, 14.5, 24.5),
    (17.5, 17.5, 20.5, 20.5),
    (21.5, 17.5, 24.5, 20.5),
    (17.5, 21.5, 20.5, 24.5),
    (21.5, 21.5, 24.5, 24.5),
]]


def in_round_rect(x, y, x0, y0, x1, y1, r):
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def pixel_color(x, y):
    if not in_round_rect(x, y, 0, 0, SIZE, SIZE, CORNER):
        return (0, 0, 0, 0)
    for x0, y0, x1, y1 in WHITE_RECTS:
        if x0 <= x < x1 and y0 <= y < y1:
            return FG
    return BG


def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)


ss = 4
rows = []
for py in range(SIZE):
    row = bytearray([0])
    for px in range(SIZE):
        acc = [0, 0, 0, 0]
        for sy in range(ss):
            for sx in range(ss):
                c = pixel_color(px + (sx + 0.5) / ss, py + (sy + 0.5) / ss)
                for i in range(4):
                    acc[i] += c[i]
        row.extend(bytes(v // (ss * ss) for v in acc))
    rows.append(bytes(row))

png = (b'\x89PNG\r\n\x1a\n'
       + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0))
       + chunk(b'IDAT', zlib.compress(b''.join(rows), 9))
       + chunk(b'IEND', b''))

ico = struct.pack('<HHH', 0, 1, 1)
ico += struct.pack('<BBBBHHII', 0, 0, 0, 0, 1, 32, len(png), 6 + 16)
ico += png

out = os.path.join(os.path.dirname(__file__), 'icon.ico')
with open(out, 'wb') as f:
    f.write(ico)
print('Generated', out, len(ico), 'bytes')
