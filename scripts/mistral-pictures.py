"""Turn pixel-art images into Le Mistral boards: 32 x 32 cubes, each a letter of the game's palette.

Each image is cut into a 32 x 32 grid; a cell takes its block's most common colour, mapped to the nearest palette
colour (CIE Lab). The rarest colours merge into their nearest kept one until at most 8 remain. Prints how clean each
grid was (share of cells whose block held one colour), so an image drawn off the grid shows at once, and the closest
two colours of each picture (CIEDE2000, normal vision and red-green colour blindness): under 20 or 12, it fails.

Run: python scripts/mistral-pictures.py <out.json> <image> [<image> ...]
"""
import json
import math
import sys
from collections import Counter
from pathlib import Path

from PIL import Image

PALETTE = {
    'r': '#7b0c03',
    't': '#c1542e',
    'o': '#e6933d',
    'a': '#94780a',
    'y': '#fada68',
    's': '#abcb97',
    'g': '#638862',
    'c': '#a0c8da',
    'b': '#355f86',
    'l': '#8f84bf',
    'p': '#dfa2b3',
    'w': '#f8f4e8',
    'e': '#898488',
    'k': '#2c2a3e',
    'm': '#6a5544',
    'd': '#23372d',
}
# Lot 1 (ticket 0064) was drawn with the palette before 17-12-2026: its colours map to the same letters.
OLD_PALETTE = {
    'r': '#8f2d2a', 't': '#b9583a', 'o': '#df8d3a', 'a': '#b08a3e', 'y': '#ecd06c', 's': '#a9b97f', 'g': '#5b7c4a',
    'c': '#a3c7d6', 'b': '#365f86', 'l': '#8f84bf', 'p': '#d495a0', 'w': '#f4efe4', 'e': '#a39d91', 'k': '#3b3a42',
    'm': '#7a5a40', 'd': '#2f4a3a',
}
N = 32
MAX_COLOURS = 8
MIN_NORMAL, MIN_CVD = 20, 12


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
CANDIDATES = [(k, lab(hex_rgb(v))) for pal in (PALETTE, OLD_PALETTE) for k, v in pal.items()]


def dist(a, b):
    return sum((p - q) ** 2 for p, q in zip(a, b))


def nearest(rgb):
    l = lab(rgb)
    return min(CANDIDATES, key=lambda c: dist(l, c[1]))[0]


def lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def unlin(v):
    v = max(0.0, min(1.0, v))
    return 255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)


MACHADO = {
    'protan': ((0.152286, 1.052583, -0.204868), (0.114503, 0.786281, 0.099216), (-0.003882, -0.048116, 1.051998)),
    'deutan': ((0.367322, 0.860646, -0.227968), (0.280085, 0.672501, 0.047413), (-0.011820, 0.042940, 0.968881)),
    'tritan': ((1.255528, -0.076749, -0.178779), (-0.078411, 0.930809, 0.147602), (0.004733, 0.691367, 0.303900)),
}

def simulate(rgb, kind):
    l = [lin(v) for v in rgb]
    m = MACHADO[kind]
    return tuple(unlin(sum(m[i][j] * l[j] for j in range(3))) for i in range(3))


def de2000(l1, l2):
    L1, a1, b1 = l1
    L2, a2, b2 = l2
    C1, C2 = math.hypot(a1, b1), math.hypot(a2, b2)
    Cb = (C1 + C2) / 2
    G = 0.5 * (1 - math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)))
    a1p, a2p = (1 + G) * a1, (1 + G) * a2
    C1p, C2p = math.hypot(a1p, b1), math.hypot(a2p, b2)
    h1p = math.degrees(math.atan2(b1, a1p)) % 360
    h2p = math.degrees(math.atan2(b2, a2p)) % 360
    dLp, dCp = L2 - L1, C2p - C1p
    dh = h2p - h1p
    if C1p * C2p == 0: dh = 0
    elif dh > 180: dh -= 360
    elif dh < -180: dh += 360
    dHp = 2 * math.sqrt(C1p * C2p) * math.sin(math.radians(dh / 2))
    Lbp, Cbp = (L1 + L2) / 2, (C1p + C2p) / 2
    if C1p * C2p == 0: hbp = h1p + h2p
    elif abs(h1p - h2p) <= 180: hbp = (h1p + h2p) / 2
    elif h1p + h2p < 360: hbp = (h1p + h2p + 360) / 2
    else: hbp = (h1p + h2p - 360) / 2
    T = 1 - 0.17 * math.cos(math.radians(hbp - 30)) + 0.24 * math.cos(math.radians(2 * hbp)) + 0.32 * math.cos(math.radians(3 * hbp + 6)) - 0.20 * math.cos(math.radians(4 * hbp - 63))
    dth = 30 * math.exp(-(((hbp - 275) / 25) ** 2))
    RC = 2 * math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7))
    SL = 1 + 0.015 * (Lbp - 50) ** 2 / math.sqrt(20 + (Lbp - 50) ** 2)
    SC, SH = 1 + 0.045 * Cbp, 1 + 0.015 * Cbp * T
    RT = -math.sin(math.radians(2 * dth)) * RC
    return math.sqrt((dLp / SL) ** 2 + (dCp / SC) ** 2 + (dHp / SH) ** 2 + RT * (dCp / SC) * (dHp / SH))


def closest_pair(letters, kind=None):
    def view(k):
        rgb = hex_rgb(PALETTE[k])
        return lab(simulate(rgb, kind) if kind else rgb)
    return min((de2000(view(x), view(y)), x + y) for i, x in enumerate(letters) for y in letters[i + 1:])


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
        letters = sorted(set(''.join(rows)))
        n = closest_pair(letters)
        cvd = min(closest_pair(letters, 'protan'), closest_pair(letters, 'deutan'))
        verdict = 'ok' if n[0] >= MIN_NORMAL and cvd[0] >= MIN_CVD else 'TOO CLOSE'
        print(f'{key:14} {colours} colours, {clean:.0%} on the grid, closest {n[1]} {n[0]:.1f} / colour-blind {cvd[1]} {cvd[0]:.1f}: {verdict}')
    Path(out).write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding='utf-8')


if __name__ == '__main__':
    main()
