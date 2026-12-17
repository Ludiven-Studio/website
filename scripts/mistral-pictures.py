"""Turn pixel-art images into Le Mistral boards: 32 x 32 cubes, each a letter of the game's palette.

Each image is cut into a 32 x 32 grid; a cell takes its block's most common colour, mapped to the nearest palette
colour (CIE Lab). The rarest colours merge into their nearest kept one until at most 8 remain. Prints how clean each
grid was (share of cells whose block held one colour), so an image drawn off the grid shows at once.

Run: python scripts/mistral-pictures.py <out.json> <image> [<image> ...]
"""
import json
import sys
from collections import Counter
from pathlib import Path

from PIL import Image

PALETTE = {
    'r': '#8f2d2a', 't': '#b9583a', 'o': '#df8d3a', 'a': '#b08a3e', 'y': '#ecd06c', 's': '#a9b97f', 'g': '#5b7c4a',
    'c': '#a3c7d6', 'b': '#365f86', 'l': '#8f84bf', 'p': '#d495a0', 'w': '#f4efe4', 'e': '#a39d91', 'k': '#3b3a42',
    'm': '#7a5a40', 'd': '#2f4a3a',
}
N = 32
MAX_COLOURS = 8


def lab(rgb):
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (lin(v) for v in rgb)
    x, y, z = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    return 116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))


def hex_rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


PAL_LAB = {k: lab(hex_rgb(v)) for k, v in PALETTE.items()}


def dist(a, b):
    return sum((p - q) ** 2 for p, q in zip(a, b))


def nearest(rgb, allowed=PALETTE):
    l = lab(rgb)
    return min(allowed, key=lambda k: dist(l, PAL_LAB[k]))


def convert(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = im.load()
    rows, clean = [], 0
    for y in range(N):
        row = ''
        for x in range(N):
            x0, x1, y0, y1 = x * w // N, (x + 1) * w // N, y * h // N, (y + 1) * h // N
            # Sample the block's inner part: a block edge may hold a sliver of the neighbour.
            m = max(1, (x1 - x0) // 6)
            block = Counter(px[i, j] for i in range(x0 + m, x1 - m) for j in range(y0 + m, y1 - m))
            rgb, n = block.most_common(1)[0]
            clean += n == sum(block.values())
            row += nearest(rgb)
        rows.append(row)
    counts = Counter(''.join(rows))
    while len(counts) > MAX_COLOURS:
        rare = min(counts, key=counts.get)
        into = min((k for k in counts if k != rare), key=lambda k: dist(PAL_LAB[rare], PAL_LAB[k]))
        rows = [r.replace(rare, into) for r in rows]
        counts = Counter(''.join(rows))
    return rows, clean / (N * N), len(counts)


def main():
    out, images = sys.argv[1], sys.argv[2:]
    result = {}
    for p in images:
        rows, clean, colours = convert(p)
        key = Path(p).stem.split('-', 1)[-1]
        result[key] = rows
        print(f'{key:14} {colours} colours, {clean:.0%} of cells drawn on the grid')
    Path(out).write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding='utf-8')


if __name__ == '__main__':
    main()
