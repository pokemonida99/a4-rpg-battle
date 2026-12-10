#!/usr/bin/env python3
"""綠幕動作表 → 切成單格，並讓第一格（站姿）剛好是指定的高度（12/10 尾牙篇用）。
用法：python3 tools/fitcut.py <raw.png> <outdir> <名1,名2,…> <站姿要幾像素高> [--gap 2]
先用格子 4 切一次量站姿多高，換算出格子大小再切一次（做法跟 tools/swing.py 一樣），最後把邊緣殘留的綠色清掉。"""
import sys, os, json, subprocess, tempfile
from PIL import Image
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src, out, names, want = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]); extra = sys.argv[5:]; first = names.split(',')[0]
def cut(o, cell):
    r = subprocess.run(['uv', 'run', '--quiet', '--with', 'pillow', '--with', 'numpy', '--with', 'scipy', 'python', 'tools/cut.py', src, o, names, '--cell', str(cell), '--key', 'green', *extra], capture_output=True, text=True)
    assert '警告' not in r.stdout, r.stdout
    return json.loads(r.stdout.strip().split('\n')[-1])
m = cut(tempfile.mkdtemp(), 4); cell = round(m[first][1] * 4 / want, 3); m = cut(out, cell)
def degreen(f):
    im = Image.open(f).convert('RGBA'); px = im.load(); w, h = im.size; n = 0
    for _ in range(2):
        kill = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if not a or g - max(r, b) < 24: continue
                edge = any(not (0 <= x + dx < w and 0 <= y + dy < h) or px[x + dx, y + dy][3] == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
                if edge: kill.append((x, y))
                else: px[x, y] = (r, max(r, b), b, a)
        for x, y in kill: px[x, y] = (0, 0, 0, 0)
        n += len(kill)
    im.save(f); return n
print(src, '格子', cell, {k: v for k, v in m.items() if k != 'cell'}, '清綠邊', sum(degreen(f'{out}/{k}.png') for k in names.split(',')))
