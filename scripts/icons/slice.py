"""
Cuts the ingredient icon sheets into one photo per cell (the printed label is left out).
Usage: python3 scripts/icons/slice.py /path/to/sheets /path/to/out   (sheets named 43.webp … 49.webp)
Needs Pillow + numpy. The source sheets are not kept in the repo; only the cut icons are.
"""
import sys, os, numpy as np
from PIL import Image

SRC, OUT = sys.argv[1].rstrip('/'), sys.argv[2].rstrip('/')
os.makedirs(OUT, exist_ok=True)

def lines(mask, axis, thr):
    """Grid lines as (position, strength)."""
    p = mask.mean(axis=axis); v = [i for i in range(len(p)) if p[i] > thr]; out = []
    for x in v:
        if out and x - out[-1][-1] <= 4: out[-1].append(x)
        else: out.append([x])
    return [(int(np.mean(o)), float(max(p[i] for i in o))) for o in out]

def clean(ls, n, minband):
    """Drops the weaker line of any band narrower than minband (a stray mark, not a cell edge)."""
    ls = sorted({0: 9.0, **{l: s for l, s in ls if 6 < l < n - 6}, n - 1: 9.0}.items())
    while True:
        small = [i for i in range(1, len(ls)) if ls[i][0] - ls[i - 1][0] < minband]
        if not small: break
        i = small[0]
        del ls[i if ls[i][1] < ls[i - 1][1] else i - 1]
    xs = [l for l, _ in ls]
    return list(zip(xs[:-1], xs[1:]))

def label_top(cell):
    """Top row of the printed label: up to two short bands of near-black text at the bottom of the cell."""
    g = cell.mean(axis=2); sat = cell.max(axis=2) - cell.min(axis=2)
    dark = ((g < 110) & (sat < 60)).sum(axis=1); h = len(dark)
    blocks = []; y = h - 1
    while y >= 0:
        if dark[y] > 0:
            b = y
            while y >= 0 and dark[y] > 0: y -= 1
            blocks.append((y + 1, b))
        y -= 1
    top = h; prev = None; used = 0
    for t, b in blocks:                                # bottom → top
        limit = 40 if used == 0 else 24               # two label lines can touch and read as one block
        if b - t + 1 > limit or used == 2 or (prev is not None and prev - b > 8): break
        top, prev, used = t, t, used + 1
    return top if used else int(h * 0.74)

# Cells whose label the detector misses: cut at this share of the cell height instead.
OVERRIDE = {(45, 0, 0): 0.64, (44, 8, 0): 0.56, (44, 9, 9): 0.55, (46, 9, 7): 0.58}

for sheet in range(43, 50):
    im = Image.open(f'{SRC}/{sheet}.webp').convert('RGB'); a = np.asarray(im).astype(int); H, W = a.shape[:2]
    g = a.mean(axis=2); sat = a.max(axis=2) - a.min(axis=2); line = (g > 185) & (g < 244) & (sat < 18)
    rows = clean(lines(line, 1, 0.3), H, 60)
    counts = []
    for r, (y0, y1) in enumerate(rows):
        band = ((g > 170) & (g < 249) & (sat < 20))[y0 + 3:y1 - 3]   # cell lines are faint on some sheets
        cols = clean(lines(band, 0, 0.7), W, 90)
        counts.append(len(cols))
        for c, (x0, x1) in enumerate(cols):
            cell = a[y0 + 5:y1 - 5, x0 + 5:x1 - 5]
            t = int(len(cell) * OVERRIDE[(sheet, r, c)]) if (sheet, r, c) in OVERRIDE else label_top(cell)
            pic = cell[:max(t - 2, 10)]
            g2 = pic.mean(axis=2); s2 = pic.max(axis=2) - pic.min(axis=2)
            m = (g2 < 238) | (s2 > 20)
            ys, xs = np.where(m)
            if len(ys): pic = pic[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
            ph, pw = pic.shape[:2]; side = int(max(ph, pw) * 1.08) + 2
            canvas = np.full((side, side, 3), 255, dtype=np.uint8)
            oy, ox = (side - ph) // 2, (side - pw) // 2
            canvas[oy:oy + ph, ox:ox + pw] = pic
            Image.fromarray(canvas).resize((128, 128), Image.LANCZOS).save(f'{OUT}/{sheet}_{r:02d}_{c:02d}.webp', 'WEBP', quality=82, method=6)
    print(sheet, 'rows', len(rows), 'cols per row', counts)
