"""A small sculpting kit: shapes are blended together in a grid of distances, then turned into a mesh."""
import numpy as np, struct, sys
from skimage import measure
import fast_simplification as fs

class Clay:
    def __init__(s, lo, hi, h):
        s.lo, s.h = np.array(lo, float), h
        s.n = np.ceil((np.array(hi) - s.lo) / h).astype(int) + 1
        s.F = np.full(s.n, 1.0, np.float32)
        s.ax = [(s.lo[i] + h * np.arange(s.n[i])).astype(np.float32) for i in range(3)]
    def put(s, lo, hi, f, k=0.02, cut=False):
        m = k + 4 * s.h
        a = np.clip(((np.array(lo) - m - s.lo) / s.h).astype(int), 0, s.n)
        b = np.clip(((np.array(hi) + m - s.lo) / s.h).astype(int) + 2, 0, s.n)
        if (b <= a).any(): return
        X, Y, Z = np.meshgrid(*[s.ax[i][a[i]:b[i]] for i in range(3)], indexing='ij', sparse=True)
        d = f(X, Y, Z).astype(np.float32)
        S = s.F[a[0]:b[0], a[1]:b[1], a[2]:b[2]]
        if cut:
            q = np.maximum(k - np.abs(S + d), 0) / k; S[:] = np.maximum(S, -d) + q * q * k * .25
        else:
            q = np.maximum(k - np.abs(S - d), 0) / k; S[:] = np.minimum(S, d) - q * q * k * .25
    def ell(s, c, r, k=.02, rot=None, cut=False):
        c, r = np.array(c, float), np.array([r]*3 if np.isscalar(r) else r, float)
        R = np.eye(3) if rot is None else rot
        def f(X, Y, Z):
            p = [X - c[0], Y - c[1], Z - c[2]]
            q = [sum(R[j, i] * p[j] for j in range(3)) for i in range(3)]
            k0 = np.sqrt(sum((q[i] / r[i]) ** 2 for i in range(3))); k1 = np.sqrt(sum((q[i] / r[i] ** 2) ** 2 for i in range(3)))
            return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
        m = r.max() if rot is not None else r
        s.put(c - m, c + m, f, k, cut)
    def cone(s, a, b, ra, rb, k=.02, cut=False):
        a, b = np.array(a, float), np.array(b, float); ba = b - a; L = max(ba @ ba, 1e-9)
        def f(X, Y, Z):
            p = (X - a[0], Y - a[1], Z - a[2])
            t = np.clip((p[0]*ba[0] + p[1]*ba[1] + p[2]*ba[2]) / L, 0, 1)
            return np.sqrt((p[0]-ba[0]*t)**2 + (p[1]-ba[1]*t)**2 + (p[2]-ba[2]*t)**2) - (ra + (rb - ra) * t)
        r = max(ra, rb); s.put(np.minimum(a, b) - r, np.maximum(a, b) + r, f, k, cut)
    def tube(s, pts, rad, k=.02, n=None, smooth=True):
        P = curve(pts, n or 10 * (len(pts) - 1)) if smooth else np.array(pts, float)
        R = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(rad)), rad) if not np.isscalar(rad) else np.full(len(P), rad)
        for i in range(len(P) - 1): s.cone(P[i], P[i+1], R[i], R[i+1], k if i == 0 else max(.004, min(k, R[i] * .5)))
    def beads(s, pts, r, gap=None, k=.004, closed=False):
        P = curve(pts, 400, closed); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        n = max(2, int(d[-1] / (gap or r * 1.9)))
        for t in np.linspace(0, d[-1], n): s.ell([np.interp(t, d, P[:, i]) for i in range(3)], r, k)
    def ring(s, c, axis, R, r, k=.006, squash=(1, 1), u=None):
        c = np.array(c, float); w = np.array(axis, float); w /= np.linalg.norm(w)
        u = np.array(u if u is not None else ([1, 0, 0] if abs(w[0]) < .9 else [0, 0, 1]), float); u -= w * (u @ w); u /= np.linalg.norm(u); v = np.cross(w, u)
        def f(X, Y, Z):
            p = (X - c[0], Y - c[1], Z - c[2]); D = lambda q: p[0]*q[0] + p[1]*q[1] + p[2]*q[2]
            a, b = D(u) / squash[0], D(v) / squash[1]
            return np.sqrt((np.sqrt(a*a + b*b) - R) ** 2 * min(squash) ** 2 + D(w) ** 2) - r
        m = R * max(squash) + r; s.put(c - m, c + m, f, k)
    def lathe(s, c, prof, k=.006, sq=(1, 1), flute=0, nf=0, lean=0):
        """prof: list of (y, radius) from bottom to top, around a vertical axis."""
        c = np.array(c, float); P = np.array(prof, float); ym, yM = P[0, 0], P[-1, 0]; rm = P[:, 1].max() * (1 + flute)
        def f(X, Y, Z):
            y = Y - c[1]; r0 = np.interp(np.clip(y, ym, yM), P[:, 0], P[:, 1])
            x, z = (X - c[0] - lean * y) / sq[0], (Z - c[2]) / sq[1]; r = np.sqrt(x*x + z*z)
            if nf: r0 = r0 * (1 + flute * np.cos(nf * np.arctan2(x, z)))
            dy = np.maximum(ym - y, y - yM); dr = (r - r0) * .75 * min(sq)
            return np.where(dy > 0, np.sqrt(dy**2 + np.maximum(dr, 0)**2), np.maximum(dr, dy))
        s.put(c + [-rm*sq[0]-abs(lean)*yM, ym, -rm*sq[1]], c + [rm*sq[0]+abs(lean)*yM, yM, rm*sq[1]], f, k)
    def front(s, pts, out=0.0):
        """Moves points forwards or backwards so that they lie on the front of what is already sculpted."""
        R = []
        for p in pts:
            i, j = [int(round((p[a] - s.lo[a]) / s.h)) for a in (0, 1)]; z = np.nonzero(s.F[i, j] < 0)[0]
            R.append((p[0], p[1], s.ax[2][z[-1]] + out if len(z) else p[2]))
        return R
    def mesh(s, tris):
        V, T, _, _ = measure.marching_cubes(s.F, 0)
        V, T = fs.simplify(V.astype(np.float32), T.astype(np.int32), target_count=min(tris, len(T) - 1), agg=4)
        used = np.unique(T); m = np.zeros(len(V), int); m[used] = np.arange(len(used)); V, T = V[used], m[T]
        g = np.gradient(s.F)
        def at(A, P):
            P = np.clip(P, 0, s.n - 1.001); i = P.astype(int); t = P - i; o = 0
            for dx in (0, 1):
                for dy in (0, 1):
                    for dz in (0, 1):
                        w = (t[:, 0] if dx else 1-t[:, 0]) * (t[:, 1] if dy else 1-t[:, 1]) * (t[:, 2] if dz else 1-t[:, 2])
                        o = o + w * A[i[:, 0]+dx, i[:, 1]+dy, i[:, 2]+dz]
            return o
        N = np.stack([at(q, V) for q in g], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        ao = 0
        for j, dist in enumerate((.012, .03, .065)):
            ao = ao + np.clip(at(s.F, V + N * dist / s.h) / dist, 0, 1) * (.4, .33, .27)[j]
        # triangle order must match the normals
        a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
        flip = (np.cross(b - a, c - a) * N[T[:, 0]]).sum(1) < 0; T[flip] = T[flip][:, ::-1]
        return V * s.h + s.lo, N, np.clip(ao, 0, 1), T

def curve(pts, n, closed=False):
    P = np.array(pts, float)
    if len(P) == 2: return P[0] + (P[1] - P[0]) * np.linspace(0, 1, n + 1)[:, None]
    Q = np.vstack([P[-2] if closed else 2*P[0]-P[1], P, P[1] if closed else 2*P[-1]-P[-2]]); out = []
    for t in np.linspace(0, len(P) - 1, n + 1):
        i = min(int(t), len(P) - 2); u = t - i; a, b, c, d = Q[i:i+4]
        out.append(.5 * (2*b + (c-a)*u + (2*a-5*b+4*c-d)*u*u + (3*b-a-3*c+d)*u**3))
    return np.array(out)
def rot(axis, deg):
    w = np.array(axis, float); w /= np.linalg.norm(w); t = np.radians(deg); K = np.array([[0, -w[2], w[1]], [w[2], 0, -w[0]], [-w[1], w[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
def save(path, m):
    V, N, ao, T = m; lo, hi = V.min(0), V.max(0)
    q = np.round((V - lo) / (hi - lo) * 65535).astype('<u2'); nn = np.round(N * 127).astype('i1'); a = np.round(ao * 255).astype('u1')
    with open(path, 'wb') as f:
        f.write(struct.pack('<II6f', len(V), len(T), *lo, *hi)); f.write(q.tobytes())
        if len(V) % 2: f.write(b'\0\0')
        f.write(np.c_[nn.view('u1'), a].tobytes()); f.write(T.astype('<u2' if len(V) < 65536 else '<u4').tobytes())
    print(path, len(V), len(T))
