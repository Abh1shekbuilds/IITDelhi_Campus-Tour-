"""Repairs the tree branches in assets/trees. Run it once after tools/bake_trees.py.

The simplifier in bake_trees.py leaves the trunk whole but breaks thin branches into hundreds of loose slivers.
This tool keeps the trunk up to the height where its surface is still sound. The torn limbs and slivers above still
show where branches used to be, so it uses them as stepping stones: it finds the shortest routes from the trunk to the
leaf clusters and builds smooth tubes along them. Limbs keep the thickness they had.

    python tools/repair_branches.py [folder with trees.json and trees.mesh]      Needs: NumPy
"""
import heapq
import json
import sys

import numpy as np

TIP, PIPE, FORK = 0.012, 2.15, 2.1  # twig radius (m); how branch areas add up at a fork; higher FORK = more, shorter hops
SOUND = {'neem': (6.2, 4.2), 'rain': (3.3, 2.3), 'peepal': (5.6, 4.0)}  # metres of trunk to keep in the near and the middle model


def weld(P, F):
    u, inv = np.unique(np.round(P, 3), axis=0, return_inverse=True)
    F = inv.ravel()[F]
    ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    return u.astype(float), F[ok]


def pieces(n, F):
    p = np.arange(n)

    def find(a):
        while p[a] != a:
            p[a] = p[p[a]]
            a = p[a]
        return a
    for a, b, c in F:
        p[find(a)] = find(b)
        p[find(b)] = find(c)
    r = np.array([find(a) for a in F[:, 0]])
    return sorted((F[r == k] for k in set(r)), key=len, reverse=True)


def far(A, B):
    return np.sqrt(((A[:, None] - B[None]) ** 2).sum(-1))


def spread(P, gap):
    """Keeps points that are at least gap apart."""
    keep = []
    for q in P:
        if all(np.linalg.norm(q - k) >= gap for k in keep):
            keep.append(q)
    return np.array(keep).reshape(-1, 3)


def axis_points(P, N, k=70, rounds=25):
    """Points on the centre line of the trunk and limbs, with the limb radius at each.

    On a round limb, point = centre + radius * normal. Fitting that line gives the radius of a single limb,
    even where a group of points spans two limbs."""
    r = np.random.default_rng(1)
    C = P[r.choice(len(P), min(k, len(P) // 6), replace=False)]
    for _ in range(rounds):
        n = far(P, C).argmin(1)
        C = np.array([P[n == i].mean(0) if (n == i).any() else C[i] for i in range(len(C))])
    n = far(P, C).argmin(1)
    R = np.zeros(len(C))
    for i in range(len(C)):
        q, m = P[n == i], N[n == i]
        if len(q) > 3:
            q, m = q - q.mean(0), m - m.mean(0)
            R[i] = np.clip((q * m).sum() / max((m * m).sum(), 1e-6), 0, .6)
    return C, R


def simplify(P, F, goal):
    """Quadric edge collapse (Garland and Heckbert)."""
    P = P.copy()
    F = [tuple(f) for f in F]
    Q = np.zeros((len(P), 4, 4))
    for a, b, c in F:
        n = np.cross(P[b] - P[a], P[c] - P[a])
        l = np.linalg.norm(n)
        if l > 1e-9:
            q = np.append(n / l, -np.dot(n / l, P[a]))
            for v in (a, b, c):
                Q[v] += np.outer(q, q) * l
    use = [set() for _ in P]
    for i, f in enumerate(F):
        for v in f:
            use[v].add(i)
    live, stamp, heap = set(range(len(F))), np.zeros(len(P), int), []

    rim = {}
    for f in F:
        for e in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            rim[tuple(sorted(e))] = rim.get(tuple(sorted(e)), 0) + 1
    fixed = {v for e, n in rim.items() if n == 1 and P[e[0]][1] > P[:, 1].max() - 1 for v in e}  # the cut edge must stay where it is

    def cost(a, b):
        M = Q[a] + Q[b]
        best = min(((P[a] + P[b]) / 2, P[a], P[b]), key=lambda x: np.append(x, 1) @ M @ np.append(x, 1))
        h = np.append(best, 1)
        return h @ M @ h + 1e-5 * np.sum((P[a] - P[b]) ** 2), best

    def push(a, b):
        if a in fixed or b in fixed:
            return
        c, x = cost(a, b)
        heapq.heappush(heap, (c, a, b, stamp[a], stamp[b], tuple(x)))
    for a, b in {tuple(sorted(e)) for f in F for e in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0]))}:
        push(a, b)
    while len(live) > goal and heap:
        _, a, b, sa, sb, x = heapq.heappop(heap)
        if sa != stamp[a] or sb != stamp[b]:
            continue
        x, flip = np.array(x), False
        for v, o in ((a, b), (b, a)):  # do not fold the surface over
            for i in use[v] & live:
                f = F[i]
                if o in f:
                    continue
                A = [P[k] for k in f]
                B = [x if k == v else P[k] for k in f]
                if np.dot(np.cross(A[1] - A[0], A[2] - A[0]), np.cross(B[1] - B[0], B[2] - B[0])) <= 0:
                    flip = True
        if flip:
            continue
        P[a], Q[a] = x, Q[a] + Q[b]
        stamp[a] += 1
        stamp[b] = -1
        for i in list(use[b] & live):
            f = tuple(a if k == b else k for k in F[i])
            if len(set(f)) < 3:
                live.discard(i)
            else:
                F[i] = f
                use[a].add(i)
        for k in {k for i in use[a] & live for k in F[i]} - {a}:
            push(a, k)
    F = np.array([F[i] for i in sorted(live)])
    n, inv = np.unique(F, return_inverse=True)
    return P[n], inv.reshape(-1, 3)


def shaded(P, F):
    N = np.zeros_like(P)
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for k in range(3):
        np.add.at(N, F[:, k], n)
    return P, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9), F


def routes(S, SR, G, GR, C):
    """Shortest-route tree from the limbs (S) over stepping stones (G) to the leaf clusters (C)."""
    X = np.vstack([S, G, C])
    ns, first = len(S), len(S) + len(G)
    D = far(X, X)
    cost, parent, done = np.full(len(X), np.inf), np.full(len(X), -1), np.zeros(len(X), bool)
    cost[:ns] = 0
    for _ in range(len(X)):
        a = int(np.where(done, np.inf, cost).argmin())
        if done[a] or not np.isfinite(cost[a]):
            break
        done[a] = True
        step = cost[a] + D[a] ** FORK
        better = ~done & (step < cost) & (np.arange(len(X)) >= ns)
        cost[better], parent[better] = step[better], a
    need = np.zeros(len(X), bool)
    for t in range(first, len(X)):
        while t >= 0 and not need[t]:
            need[t] = True
            t = parent[t]
    kids = {i: [] for i in range(len(X))}
    for i in np.where(need)[0]:
        if parent[i] >= 0:
            kids[parent[i]].append(int(i))
    R, known = np.zeros(len(X)), np.concatenate([SR, GR, np.zeros(len(C))])

    def size(i):
        own = sum(size(k) ** PIPE for k in kids[i])
        R[i] = max(TIP, own ** (1 / PIPE), known[i] * .9) if own else TIP
        return R[i]
    sys.setrecursionlimit(10000)
    for s in range(ns):
        for k in kids[s]:
            size(k)
    for _ in range(3):  # soften the corners
        Y = X.copy()
        for i in range(ns, len(X)):
            if need[i] and kids[i]:
                Y[i] = X[i] * .5 + .25 * (X[parent[i]] + np.mean([X[k] for k in kids[i]], 0))
        X = Y
    chains = []

    def walk(path, radius):
        while True:
            c = sorted(kids[path[-1]], key=lambda k: -R[k])
            if not c:
                break
            for k in c[1:]:
                a = min(R[k] * 1.2, radius[-1] * .85)
                walk([path[-1], k], [a, min(a * np.exp(-.3 * np.linalg.norm(X[k] - X[path[-1]])), R[k])])
            step = np.linalg.norm(X[c[0]] - X[path[-1]])
            path.append(c[0])
            radius.append(min(R[c[0]], radius[-1] * np.exp(-.3 * step)))
        chains.append((X[path], np.array(radius)))
    for s in range(ns):
        for k in kids[s]:
            a = min(SR[s] * 1.02, max(R[k] * 1.15, SR[s] * .8 if R[k] > .05 else 0))
            walk([s, k], [a, min(a, R[k])])
    return chains


def tubes(chains, sides, longest, wobble, thin=0.0):  # sides = corners of a thick, a medium and a thin branch
    V, N, F, r = [], [], [], np.random.default_rng(3)
    for P, R in chains:
        if thin:  # leave thin twigs out of the middle-distance trees
            n = int((R > thin).sum())
            if n < 2:
                continue
            P, R = P[:n], R[:n]
        ring, Q, W = sides[0 if R[0] > .085 else 1 if R[0] > .035 else 2], [P[0]], [R[0]]
        for i in range(1, len(P)):
            l = np.linalg.norm(P[i] - P[i - 1])
            m = max(1, int(np.ceil(l / longest)))
            for k in range(1, m + 1):
                t = k / m
                bend = r.normal(size=3) * wobble * l * (0 if k == m else 1)
                Q.append(P[i - 1] * (1 - t) + P[i] * t + bend)
                W.append(R[i - 1] * (1 - t) + R[i] * t)
        Q, W = np.array(Q), np.array(W)
        W[-1] *= .35
        d = np.gradient(Q, axis=0)
        d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
        a = np.cross(d[0], [0.31, 0.2, 0.93] if abs(d[0][2]) < .9 else [1, 0, 0])
        base = sum(map(len, V))
        for q, t, w in zip(Q, d, W):
            a = a - t * np.dot(a, t)
            a /= max(np.linalg.norm(a), 1e-9)
            b = np.cross(t, a)
            g = np.arange(ring) / ring * 2 * np.pi
            n = np.cos(g)[:, None] * a + np.sin(g)[:, None] * b
            V.append(q + n * w)
            N.append(n)
        for i in range(len(Q) - 1):
            for k in range(ring):
                p, q = base + i * ring + k, base + i * ring + (k + 1) % ring
                F += [(p, q, q + ring), (p, q + ring, p + ring)]
    return np.vstack(V), np.vstack(N), np.array(F)


def join(*parts):
    P, N, F, o = [], [], [], 0
    for p, n, f in parts:
        P.append(p); N.append(n); F.append(f + o)
        o += len(p)
    return np.vstack(P), np.vstack(N), np.vstack(F)


def main(folder='assets/trees'):
    J, blob = json.load(open(folder + '/trees.json')), open(folder + '/trees.mesh', 'rb').read()
    if J.get('repaired'):
        sys.exit('These trees are already repaired. Run tools/bake_trees.py first.')
    out, pos, idx = [], 0, {'repaired': True}

    def put(a):
        nonlocal pos
        b = a.tobytes()
        at = [pos, a.size]
        b += b'\0' * (-len(b) % 4)
        out.append(b)
        pos += len(b)
        return at
    for name, m in J.items():
        floats = lambda q: np.frombuffer(blob, np.float32, q[1], q[0])
        v, i, n = m['wood0']
        P, F = weld(floats(v).reshape(-1, 8)[:, :3], np.frombuffer(blob, np.uint16 if n < 65536 else np.uint32, i[1], i[0]).reshape(-1, 3).astype(int))
        parts, N = pieces(len(P), F), shaded(P, F)[1]
        leaf = floats(m['leaf0']).reshape(-1, 4)
        C = spread(leaf[np.argsort(-leaf[:, 1]), :3].astype(float), 1.15)
        made = []
        for L, cut in enumerate(SOUND[name]):
            below = (P[parts[0]][:, :, 1] < cut).all(1)
            f = pieces(len(P), parts[0][below])[0]
            limb, f = np.unique(f, return_inverse=True)
            top = limb[P[limb][:, 1] > cut - 1.5]
            limb, f = P[limb], f.reshape(-1, 3)
            S, SR = axis_points(P[top], N[top], 16)
            rest = np.unique(parts[0][~below])
            stones = [axis_points(P[rest], N[rest], 60)]
            for q in parts[1:]:
                v = np.unique(q)
                stones.append(axis_points(P[v], N[v], max(1, len(v) // 9), 8) if len(q) >= 24 else (P[v].mean(0)[None], np.zeros(1)))
            G, GR = np.vstack([a for a, _ in stones]), np.concatenate([b for _, b in stones])
            order = np.argsort(-GR)
            G, GR = G[order], GR[order]
            pick = [i for i in range(len(G)) if far(G[i:i + 1], S).min() > .3 and (i == 0 or far(G[i:i + 1], G[:i]).min() > .22)]
            chains = routes(S, SR, G[pick], GR[pick], C)
            if L == 0:
                made.append(join(shaded(limb, f), tubes(chains, (6, 4, 3), 1.2, 0.04)))
            else:
                made.append(join(shaded(*simplify(limb, f, 110)), tubes(chains, (4, 3, 3), 9, 0, thin=TIP * 2.3)))
        near, mid = made
        e = idx[name] = {k: m[k] for k in ('h', 'mid', 'rad', 'half', 'tileR')}
        for L, (p, nn, ff) in enumerate((near, mid)):
            e[f'wood{L}'] = [put(np.hstack([p, nn, np.zeros((len(p), 2))]).astype(np.float32)), put(ff.astype(np.uint16).ravel()), len(p)]
            e[f'leaf{L}'] = put(floats(m[f'leaf{L}']).copy())
        print(f'{name:7s} {len(parts)} pieces -> trunk + {len(chains)} joined branches, near {len(near[2])} triangles, middle {len(mid[2])}')
    open(folder + '/trees.mesh', 'wb').write(b''.join(out))
    json.dump(idx, open(folder + '/trees.json', 'w'), separators=(',', ':'))
    print('trees.mesh', pos // 1024, 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:])
