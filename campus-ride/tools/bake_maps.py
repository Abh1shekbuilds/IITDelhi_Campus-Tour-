"""Makes the extra surface maps for surface depth, from the files already in assets/textures.

  *_h.webp      height, recovered from each scanned normal map (Frankot-Chellappa integration)
  gravel_*.webp a complete gravel material, built from random stones

Run from the campus-ride folder:  python tools/bake_maps.py      Needs: NumPy, Pillow
"""
import numpy as np
from PIL import Image

T = 'assets/textures/'
SETS = ['brick', 'pavers']


def integrate(p, q):
    """Height field whose slopes best match p = dh/dx and q = dh/dy. The result tiles."""
    h, w = p.shape
    u, v = np.meshgrid(np.fft.fftfreq(w) * 2 * np.pi, np.fft.fftfreq(h) * 2 * np.pi)
    d = u * u + v * v
    d[0, 0] = 1
    H = (-1j * u * np.fft.fft2(p) - 1j * v * np.fft.fft2(q)) / d
    H[0, 0] = 0
    return np.real(np.fft.ifft2(H))


def norm01(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi])
    return np.clip((h - a) / (b - a), 0, 1)


def save(a, name, q=90):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(T + name, quality=q, method=6)


def heights():
    for s in SETS:
        n = np.asarray(Image.open(T + s + '_n.webp').convert('RGB'), float) / 127.5 - 1
        nz = np.maximum(n[..., 2], 0.25)
        p = -n[..., 0] / nz
        h = integrate(p, n[..., 1] / nz)  # green points up in all sets (checked against the mortar in the brick photo)
        w = h.shape[0]  # remove very long waves, which are drift and not surface detail
        fy, fx = np.meshgrid(np.fft.fftfreq(w), np.fft.fftfreq(w), indexing='ij')
        keep = 1 - np.exp(-(np.hypot(fx, fy) * w / 3.0) ** 2)
        h = norm01(np.real(np.fft.ifft2(np.fft.fft2(h) * keep)))
        save(h, s + '_h.webp', 88)
        print(f'{s:9s} mean height {h.mean():.2f}')


def gravel(n=1024, seed=4):
    r = np.random.default_rng(seed)
    H = np.zeros((n, n))
    C = np.zeros((n, n, 3)) + np.array([0.30, 0.25, 0.19])
    pal = np.array([[.52, .48, .42], [.44, .41, .38], [.60, .54, .45], [.36, .34, .33], [.55, .45, .36], [.66, .62, .56]])
    for k in range(2600):  # small stones first, large ones on top
        R = 9 + 30 * (k / 2600) ** 2.2 * r.uniform(.6, 1.2)
        cx, cy, a, e, lift = r.uniform(0, n), r.uniform(0, n), r.uniform(0, np.pi), r.uniform(.62, 1), r.uniform(.75, 1.05)
        m = int(R * 1.5) + 2
        yy, xx = np.mgrid[-m:m + 1, -m:m + 1]
        x, y = xx * np.cos(a) + yy * np.sin(a), (-xx * np.sin(a) + yy * np.cos(a)) / e
        ph = r.uniform(0, 6.28, 3)
        t = np.arctan2(y, x)
        d = np.hypot(x, y) / (R * (1 + .09 * np.sin(3 * t + ph[0]) + .06 * np.sin(5 * t + ph[1])))
        z = np.sqrt(np.clip(1 - d ** 2.6, 0, 1)) * R * .028 * lift + k / 2600 * .16
        iy, ix = (int(cy) + yy) % n, (int(cx) + xx) % n
        on = (d < 1) & (z > H[iy, ix])
        H[iy, ix] = np.where(on, z, H[iy, ix])
        col = pal[r.integers(len(pal))] * r.uniform(.8, 1.15)
        C[iy, ix] = np.where(on[..., None], col, C[iy, ix])
    f = lambda a, s: np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * s) ** 2 * (np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None] ** 2))))
    speck = f(r.standard_normal((n, n)), 1.1)
    speck /= speck.std()
    H = f(H, .8) + speck * .006
    ao = np.clip(1 - (f(H, 9) - H) * 1.5, .25, 1)
    C = np.clip(C * (1 + speck[..., None] * .07) * (.55 + .45 * ao[..., None]), 0, 1)
    k = 14.0
    gx, gy = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * k / 2, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k / 2
    N = np.dstack([-gx, gy, np.ones_like(H)])
    N /= np.linalg.norm(N, axis=2, keepdims=True)
    save(C, 'gravel_c.webp', 84)
    save(N * .5 + .5, 'gravel_n.webp', 88)
    save(np.dstack([ao, .82 + .1 * (1 - ao), np.zeros_like(ao)])[::2, ::2], 'gravel_m.webp', 86)
    save(norm01(H, .5, 99.5), 'gravel_h.webp', 88)


if __name__ == '__main__':
    heights()
    gravel()
