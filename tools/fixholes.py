#!/usr/bin/env python3
"""切好的像素圖收尾：把被包在裡面的小透明洞補成指定顏色（綠幕版把綠色鏡片挖掉時用），並刪掉離本體很遠的零星小點。
用法：uv run --with pillow --with numpy --with scipy python tools/fixholes.py <png…> [--fill 214,224,236] [--max 40] [--box x0,y0,x1,y1（只補這個範圍內的洞，比例 0～1）]"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
args = sys.argv[1:]; fs = [a for a in args if a.endswith('.png')]; opt = {args[i][2:]: args[i + 1] for i in range(len(args) - 1) if args[i].startswith('--')}
fill = [int(v) for v in opt.get('fill', '214,224,236').split(',')]; mx = int(opt.get('max', 40)); box = [float(v) for v in opt.get('box', '0,0,1,1').split(',')]
for f in fs:
    a = np.asarray(Image.open(f).convert('RGBA')).copy(); h, w = a.shape[:2]; op = a[..., 3] > 0; lab, n = ndi.label(~op); edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))); holes = 0
    for k in range(1, n + 1):
        if k in edge: continue
        m = lab == k; ys, xs = np.nonzero(m)
        if m.sum() <= mx and box[0] * w <= xs.mean() <= box[2] * w and box[1] * h <= ys.mean() <= box[3] * h: a[m] = fill + [255]; holes += 1
    lab, n = ndi.label(a[..., 3] > 0, structure=np.ones((3, 3))); sizes = ndi.sum(a[..., 3] > 0, lab, range(1, n + 1)); specks = 0
    for k, sz in enumerate(sizes, 1):
        if sz < 8 and n > 1: a[lab == k] = 0; specks += 1
    Image.fromarray(a).save(f); print(f, '補洞', holes, '刪小點', specks)
