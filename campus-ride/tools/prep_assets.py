#!/usr/bin/env python3
"""Shrinks the CC0 source files (Poly Haven, ambientCG) into the web files in assets/. Needs opencv-python, numpy, Pillow.
   python3 tools/prep_assets.py <folder with the downloaded sources>"""
import sys, os, json, math, glob
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2, numpy as np
from PIL import Image
SRC, OUT = sys.argv[1], 'assets/textures'
find = lambda pat: sorted(glob.glob(os.path.join(SRC, '*', pat)))[0]
def save(a, name, q): Image.fromarray(a.astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)
def load(p, s, gray=False): return np.asarray(Image.open(p).convert('L' if gray else 'RGB').resize((s, s), Image.LANCZOS)).astype(np.float32)
PH = {'brick': 'red_brick', 'concrete': 'dirty_concrete', 'plaster': 'painted_plaster_wall', 'pavers': 'interlocking_concrete_pavers', 'dirt': 'grass_path_2', 'soil': 'dirt_floor', 'bark': 'bark_brown_02'}
for n, a in PH.items():
    s = 512 if n in ('soil',) else 1024
    c = load(find(f'{a}/1k/{a}_diff_1k.jpg'), s)
    if n == 'concrete': c = c.mean((0, 1)) + (c - c.mean((0, 1))) * 0.62  # calmer stains
    save(c, n + '_c', 80); save(load(find(f'{a}/1k/{a}_nor_gl_1k.jpg'), s), n + '_n', 82); save(load(find(f'{a}/1k/{a}_arm_1k.jpg'), 512), n + '_m', 76)
for n, a in {'grass': 'Grass004', 'asphalt': 'Asphalt020L'}.items():
    b = find(f'{a}/1K-JPG/{a}_1K-JPG_Color.jpg')[:-9]
    save(load(b + 'Color.jpg', 1024), n + '_c', 78); save(load(b + 'NormalGL.jpg', 1024), n + '_n', 80)
    ao = load(b + 'AmbientOcclusion.jpg', 512, True) if os.path.exists(b + 'AmbientOcclusion.jpg') else np.full((512, 512), 255.)
    save(np.dstack([ao, load(b + 'Roughness.jpg', 512, True), np.zeros((512, 512))]), n + '_m', 74)
def cut(a, name, size):  # colour + opacity -> one image with a clear background; edge colour spread outwards
    b = find(f'{a}/1K-JPG/{a}_1K-JPG_Color.jpg')[:-9]; c = np.asarray(Image.open(b + 'Color.jpg').convert('RGB')); o = np.asarray(Image.open(b + 'Opacity.jpg').convert('L'))
    m = (o < 128).astype(np.uint8); c = cv2.inpaint(c[..., ::-1].copy(), cv2.dilate(m, np.ones((3, 3))), 3, cv2.INPAINT_TELEA)[..., ::-1]
    Image.fromarray(np.dstack([c, o])).resize(size, Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=84, exact=True)
cut('Foliage001', 'blades', (512, 512)); cut('LeafSet008', 'leaf', (512, 512))
b = find('ManholeCover003/1K-JPG/ManholeCover003_1K-JPG_Color.jpg')[:-9]
Image.fromarray(np.dstack([load(b + 'Color.jpg', 256), load(b + 'Opacity.jpg', 256, True)[..., None]]).astype(np.uint8)).save(f'{OUT}/cover.webp', quality=82)
# skies: keep the real sky, find the sun, store brightness x as x/(1+x) so an 8-bit file keeps the bright parts
info = {}
for n, a in {'morning': 'qwantani_morning_puresky', 'day': 'kloofendal_48d_partly_cloudy_puresky', 'evening': 'evening_road_01_puresky', 'night': 'qwantani_night_puresky'}.items():
    x = cv2.imread(find(f'{a}/{a}_2k.hdr'), cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32); H, W = x.shape[:2]; lum = cv2.GaussianBlur(x.mean(2), (0, 0), 6)
    j, i = np.unravel_index(np.argmax(lum[:H // 2]), lum[:H // 2].shape); el = 90 - (j + .5) / H * 180
    top = x[:H // 2 + 8]; med = float(np.median(top.mean(2)[H // 8:])); top = top / med * (0.55 if n != 'night' else 0.5)
    y = top / (1 + top); y = np.where(y <= .0031308, y * 12.92, 1.055 * np.power(y, 1 / 2.4) - .055)
    Image.fromarray((np.clip(y, 0, 1) * 255 + .5).astype(np.uint8)).save(f'assets/sky/{n}.webp', quality=90, method=6); info[n] = {'sunU': round((i + .5) / W, 4), 'sunEl': round(float(el), 2), 'rows': round(top.shape[0] / H, 4)}
json.dump(info, open('assets/sky/sky.json', 'w'), indent=1); print(info)
