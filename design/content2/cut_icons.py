"""12/10 內容更新 2 的圖示切圖：art/raw/icons4_A.png（新招式 4×4）、icons4_B.png（新強化、新道具、路線卡 4×4）→ art/map/icons/ 透明底 128×128。
照格子切（有些零件離主體太遠，照連通塊切會切錯），只把跟外圍連通的洋紅當背景。
用法：uv run --with pillow --with numpy --with scipy python design/content2/cut_icons.py [--force]"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
os.chdir(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
def grid(src, names, cols, rows):
    a = np.asarray(Image.open(src).convert('RGB')).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]; bg = (r - g > 60) & (b - g > 60) & (abs(r - b) < 110)
    lab, _ = ndi.label(bg); edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}; bg = np.isin(lab, list(edge)) | ((r > 215) & (g < 50) & (b > 215))
    fg = ndi.binary_opening(~bg, iterations=1); H, W = fg.shape
    # 格線：用前景的行列投影找空隙，比平均切準
    def cuts(prof, n): L = len(prof); return [int(round(L * i / n)) for i in range(n + 1)]
    xs, ys = cuts(fg.sum(0), cols), cuts(fg.sum(1), rows)
    for k, nm in enumerate(names):
        if not nm: continue
        i, j = k % cols, k // cols; sl = (slice(ys[j], ys[j + 1]), slice(xs[i], xs[i + 1])); m = fg[sl]
        lb, n = ndi.label(ndi.binary_dilation(m, iterations=6)); 
        if n == 0: print('空格', nm); continue
        sizes = ndi.sum(m, lb, range(1, n + 1)); keep = np.isin(lb, [q + 1 for q in range(n) if sizes[q] > sizes.max() * .04]) & m
        dst = f'art/map/icons/{nm}.png'
        if os.path.exists(dst) and '--force' not in sys.argv: print('已存在，跳過', dst); continue
        rgba = np.dstack([a[sl], np.where(keep, 255, 0)]).astype(np.uint8); im = Image.fromarray(rgba); im = im.crop(im.getbbox()); s = max(im.size); sq = Image.new('RGBA', (s, s)); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
        sq.resize((128, 128), Image.LANCZOS).save(dst)
    print(src, len(names))
grid('art/raw/icons4_A.png', ['sk_tableflip', 'sk_seenzone', 'sk_firewall', 'sk_thankyou', 'sk_uninvite', 'sk_namecard', 'sk_gossip', 'sk_unbox', 'sk_frozen', 'sk_poppers', 'sk_passpot', 'sk_cheese', 'sk_bitter', 'sk_spill', 'sk_citation', None], 4, 4)
grid('art/raw/icons4_B.png', ['up_lunchbox', 'up_allnighter', 'up_megaphone', 'up_sofa', 'up_bumper', 'up_table', 'up_merge', 'up_cc', 'it_sanitizer', 'it_essence', 'it_ticket', 'it_snackbox', 'it_aircon', 'it_shredder', 'rush', 'party'], 4, 4)      # 最後兩格：獎盃＝頭目連戰的路線卡、紅包＝尾牙篇的路線卡
