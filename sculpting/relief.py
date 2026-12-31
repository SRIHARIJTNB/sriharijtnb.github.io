"""Carves the figures from gods.py into flat granite panels, as on a temple wall.
Each panel becomes three pictures: colour, surface direction (normal) and height."""
import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
import gods
from sdf import *

PX = 640                                                   # pixels for one metre of wall
rng = np.random.default_rng(7)

class Wide(Clay):
    def __init__(s, lo, hi, h): super().__init__((min(lo[0], -.88), lo[1], lo[2]), (max(hi[0], .88), hi[1], hi[2]), h)
gods.Clay = Wide
gods.plinth = lambda *a: None                              # the wall itself carries them

def peacock(C):
    """Murugan's peacock, standing behind him."""
    C.ell((.0, .8, -.13), (.32, .15, .1), .03, rot((0, 0, 1), 8)); C.tube([(-.24, .82, -.1), (-.4, .93, -.08), (-.5, 1.1, -.07), (-.47, 1.24, -.06)], [.1, .07, .046, .036], .04, 20)
    C.ell((-.475, 1.265, -.055), (.05, .042, .045), .015); C.cone((-.51, 1.262, -.05), (-.585, 1.235, -.05), .02, .006, .008); C.ell((-.488, 1.274, -.014), .009, .004)
    for a in (-.5, -.15, .2): C.cone((-.465, 1.3, -.06), (-.465 + np.sin(a)*.1, 1.3 + np.cos(a)*.1, -.06), .007, .004, .004); C.ell((-.465 + np.sin(a)*.1, 1.3 + np.cos(a)*.1, -.055), .015, .004)
    for i in range(7):
        t = -.95 - i*.115; L = .74 + .05*np.sin(i*2); e = (.2 + np.cos(t)*L, .84 + np.sin(t)*L*.78, -.12)
        C.tube([(.16, .82, -.13), (.2 + np.cos(t)*L*.5 + .03, .85 + np.sin(t)*L*.34, -.12), e], [.05, .035, .024], .012, 16); C.ell(e, (.052, .06, .03), .008); C.ring((e[0], e[1], e[2]+.026), (0, 0, 1), .032, .008, .004); C.ell((e[0], e[1], e[2]+.03), .014, .004)
    for q in (-.1, .06): C.tube([(q, .7, -.1), (q, .5, -.09), (q-.02, .335, -.07)], [.034, .02, .017], .012); C.cone((q-.02, .33, -.06), (q-.1, .325, -.03), .015, .008, .006)
    for i in range(5):                                      # wing feathers
        C.tube([(-.2+i*.02, .87-i*.035, -.04), (0, .84-i*.04, -.025), (.2-i*.02, .8-i*.035, -.045)], [.012, .016, .008], .006, 10)

def depth(C):
    n = C.F[:, :, ::-1] < 0; k = C.n[2] - 1 - n.argmax(2); some = n.any(2); k = np.clip(k, 0, C.n[2]-2)
    I, J = np.indices(k.shape); a, b = C.F[I, J, k], C.F[I, J, k+1]
    return np.where(some, C.lo[2] + C.h * (k + a / (a - b + 1e-9)), -9), some

class Wall:
    def __init__(s, w, h, base=0.0, wrap=False):
        s.w, s.h, s.W, s.H, s.wrap = w, h, round(w*PX), round(h*PX), wrap
        s.F = np.full((s.H, s.W), base, np.float32); s.y, s.x = np.mgrid[0:s.H, 0:s.W].astype(np.float32); s.x = s.x/PX - w/2; s.y = h - s.y/PX
        s.stain = np.zeros_like(s.F)
    def pt(s, p): return [((x + s.w/2)*PX, (s.h - y)*PX) for x, y in p]
    def mask(s, f):
        m = Image.new('L', (s.W, s.H)); f(ImageDraw.Draw(m)); return np.asarray(m) > 127
    def pillow(s, m, r, hh, base=None, mode='max', flat=False):
        """Raises a drawn shape with rounded edges. r: how far in it keeps rising."""
        if m.ndim != 2 or not m.any(): return
        ys, xs = np.nonzero(m); a, b, c, d = max(ys.min()-2, 0), ys.max()+3, max(xs.min()-2, 0), xs.max()+3; q = m[a:b, c:d]
        t = np.clip(nd.distance_transform_edt(np.pad(q, 1))[1:-1, 1:-1] / PX / r, 0, 1); prof = np.where(t > 0, t if flat else np.sqrt(1 - (1-t)**2), 0)
        S = s.F[a:b, c:d]; bs = S if base is None else base
        S[:] = np.where(q, np.maximum(S, bs + hh*prof) if mode == 'max' else bs + hh*prof, S)
    def poly(s, p, r, hh, base=None): s.pillow(s.mask(lambda d: d.polygon(s.pt(p), fill=255)), r, hh, base)
    def dot(s, x, y, r, hh, base=None): s.pillow(s.mask(lambda d: d.ellipse([*s.pt([(x-r, y+r)])[0], *s.pt([(x+r, y-r)])[0]], fill=255)), r, hh, base)
    def oval(s, x, y, rx, ry, a, hh, base=None):
        t = np.linspace(0, 2*np.pi, 40); c, q = np.cos(a), np.sin(a); s.poly([(x + np.cos(k)*rx*c - np.sin(k)*ry*q, y + np.cos(k)*rx*q + np.sin(k)*ry*c) for k in t], min(rx, ry), hh, base)
    def line(s, p, r, hh, base=None, taper=1.0):
        P = curve([(a, b, 0) for a, b in p], 12*len(p))[:, :2]; n = len(P)
        def f(d):
            for i, (x, y) in enumerate(P):
                q = r * (1 + (taper-1)*i/n); d.ellipse([*s.pt([(x-q, y+q)])[0], *s.pt([(x+q, y-q)])[0]], fill=255)
                if i: d.line(s.pt([P[i-1], P[i]]), fill=255, width=max(1, int(2*q*PX)))
        s.pillow(s.mask(f), r, hh, base)
    def bar(s, y0, y1, hh, kind='round', x0=None, x1=None):
        """A moulding that runs across: round, flat, or hollow."""
        x0 = -s.w if x0 is None else x0; x1 = s.w if x1 is None else x1; t = np.clip((s.y - y0) / (y1 - y0), 0, 1)
        p = {'round': np.sqrt(np.clip(1 - (2*t-1)**2, 0, 1)), 'flat': np.clip(np.minimum(t, 1-t) * (y1-y0) / .006, 0, 1), 'hollow': 1 - .55*np.sqrt(np.clip(1 - (2*t-1)**2, 0, 1))}[kind]
        m = (s.y > y0) & (s.y < y1) & (s.x > x0) & (s.x < x1); s.F[m] = np.maximum(s.F[m], (hh*p)[m])
    def petals(s, y, hh, n, tall, up=True, x0=None, x1=None):
        x0 = -s.w/2 if x0 is None else x0; x1 = s.w/2 if x1 is None else x1; st = (x1-x0)/n; q = 1 if up else -1
        for i in range(n):
            x = x0 + (i+.5)*st; g = lambda k: [(x-st*.47*k, y + q*tall*(1-k)*.4), (x-st*.47*k, y+q*tall*.55), (x-st*.3*k, y+q*tall*(.55+.3*k)), (x, y+q*tall*(.6+.4*k)), (x+st*.3*k, y+q*tall*(.55+.3*k)), (x+st*.47*k, y+q*tall*.55), (x+st*.47*k, y + q*tall*(1-k)*.4)]
            s.poly(g(1), .02, hh*.75); s.poly(g(.6), .02, hh)
    def scroll(s, x, y, r, side, hh, base=None):
        """A curling leaf."""
        t = np.linspace(0, 2.3*np.pi, 26); s.line([(x + side*np.cos(k)*r*(1-k/9.2), y + np.sin(k)*r*(1-k/9.2)) for k in t], r*.13, hh, base, .7)
        s.dot(x, y, r*.24, hh*1.1, base)
        for k in (.4, 1.5, 2.6, 3.7): s.oval(x + side*np.cos(k)*r*1.17, y + np.sin(k)*r*1.17, r*.3, r*.13, np.arctan2(np.sin(k), side*np.cos(k)) + side*.7, hh*.9, base)
    def noise(s, sg):
        n = nd.gaussian_filter(rng.standard_normal(s.F.shape).astype(np.float32), sg, mode='wrap' if s.wrap else 'reflect'); return n / n.std()
    def figure(s, C, ox, oy, scale=1.0, D=.4, z0=-.15, c=.36, floor=-.1):
        z, some = depth(C); t = np.clip(z - z0, 0, None); h = np.where(some & (t > 0), D*(1 - np.exp(-t/c)) + .022, 0).T[::-1]
        zz = C.h*scale*PX; big = nd.zoom(h.astype(np.float32), zz, order=1); big = nd.gaussian_filter(big, 1.1)
        x0 = round((ox + C.lo[0]*scale + s.w/2)*PX); y1 = round((s.h - oy - C.lo[1]*scale)*PX); y0 = y1 - big.shape[0]
        a, b = max(0, -y0), min(big.shape[0], s.H - y0); e, f = max(0, -x0), min(big.shape[1], s.W - x0); S = s.F[y0+a:y0+b, x0+e:x0+f]; q = big[a:b, e:f]
        S[:] = np.where(q > .004, np.maximum(S, floor + q), S); s.stain[y0+a:y0+b, x0+e:x0+f] = np.maximum(s.stain[y0+a:y0+b, x0+e:x0+f], np.clip(q*30, 0, 1))
    def finish(s, name, wear=1.0, blocks=None, gild=None, pack=0):
        md = 'wrap' if s.wrap else 'nearest'; g = lambda a, k: nd.gaussian_filter(a, k, mode=md); F = s.F
        # weather: soften the edges, knock off chips, pit the surface
        chips = np.clip(s.noise(9) - 1.9, 0, 1)*.012 + np.clip(s.noise(3.5) - 2.3, 0, 1)*.006; edge = np.clip(np.abs(F - g(F, 7))*30, 0, 1)
        F = g(F, 1.3)*.6 + g(F, 2.6)*.4 - chips*(.25 + edge)*wear + s.noise(60)*.0035 + s.noise(14)*.0011 + s.noise(4)*.0005 + s.noise(1.2)*.00033 - np.clip(s.noise(1.6)-2.2, 0, 1)*.0022
        marks = np.sin((s.x*np.cos(.9) + s.y*np.sin(.9))*330 + s.noise(20)*2.4) * np.clip(s.noise(45), 0, 1.4); F = F + marks*.0006*(1 - np.clip(edge*2, 0, 1))
        gy, gx = np.gradient(F*PX); nx, ny = -gx, gy; l = np.sqrt(nx**2 + ny**2 + 1); N = np.stack([nx/l, ny/l, 1/l], 2)
        ao = np.ones_like(F)
        for k, w in ((3, .35), (9, .45), (26, .5), (70, .38)): ao *= np.clip(1 - w*np.clip((g(F, k) - F)*PX/k, -.15, 1.7), .12, 1.06)
        # granite: grey-brown, with dark and light grains, soot from lamps, damp streaks and moss in the hollows
        grain = s.noise(1.1); mid = s.noise(5); big = s.noise(70); tone = .47 + .028*mid + .04*big + .045*np.clip(grain, -1.5, 1.5)
        col = tone[..., None]*np.array([1.06, .985, .88]) + np.clip(s.noise(1.5)-1.35, 0, 1)[..., None]*-.3 + np.clip(s.noise(1.3)-1.7, 0, 1)[..., None]*np.array([.36, .33, .3])
        col += (np.clip(s.noise(34), 0, 2)*.03)[..., None]*np.array([1.1, .3, -.6])                    # iron
        if blocks is not None: col *= blocks[..., None]
        streak = nd.gaussian_filter(rng.standard_normal(F.shape).astype(np.float32), (110, 5), mode=md); streak = np.clip(streak/streak.std() - .5, 0, 1.6); col *= (1 - .17*streak)[..., None]
        moss = np.clip((1 - ao)*1.5 - .35 + .22*s.noise(22), 0, 1)*np.clip(1.15 - s.y/s.h*.75, .25, 1); col = col*(1 - .62*moss[..., None]) + moss[..., None]*np.array([.1, .22, .13])*.75
        polish = np.clip((F - g(F, 24))*18, 0, 1)*s.stain; col = col*(1 + .2*polish[..., None]) * (1 - .1*s.stain[..., None])      # raised parts are touched and oiled
        if gild is not None: k = (g(gild.astype(np.float32), 1)*np.clip(1.25 + .3*s.noise(3) - np.clip(s.noise(7)-1.7, 0, 1), 0, 1))[..., None]; col = col*(1-k) + k*np.array([.98, .7, .24])*(.9 + .08*mid[..., None])
        col = np.clip(col, .02, .98)*np.clip(ao, 0, 1)[..., None]**.8
        os.makedirs('wall', exist_ok=True)
        if pack:                                            # one picture for the page background: direction in red and green, hollows in blue
            Image.fromarray(np.uint8(np.clip(np.stack([N[..., 0]*.5+.5, N[..., 1]*.5+.5, ao], 2), 0, 1)*255 + .5)).resize((round(s.W*pack), round(s.H*pack)), Image.LANCZOS).save(f'wall/{name}.webp', quality=86, method=5); return print(name, s.W, s.H, os.path.getsize(f'wall/{name}.webp')//1000)
        lo, hi = -.14, .34; h8 = np.clip((g(F, .8) - lo)/(hi - lo), 0, 1)
        os.makedirs('wall', exist_ok=True); im = lambda a: Image.fromarray(np.uint8(np.clip(a, 0, 1)*255 + .5))
        im(col).save(f'wall/{name}.webp', quality=84, method=5); im(N*.5 + .5).save(f'wall/{name}-n.webp', quality=88, method=5); im(nd.gaussian_filter(h8, 5, mode='nearest')).resize((s.W//2, s.H//2), Image.LANCZOS).save(f'wall/{name}-h.webp', quality=92, method=5)
        print(name, s.W, s.H, [os.path.getsize(f'wall/{name}{e}.webp')//1000 for e in ('', '-n', '-h')], round(float(F.min()), 3), round(float(F.max()), 3))

def niche(P, half, y0, y1, arch=True):
    """The recess the figure stands in, with pillars, a base and an arch over it (devakoshta)."""
    r = half; top = y1 - (r if arch else 0); inside = (np.abs(P.x) < half) & (P.y > y0) & ((P.y < top) | (P.x**2 + (P.y - top)**2 < r*r))
    P.F[:] = .02; edge = nd.distance_transform_edt(inside)/PX; P.F[inside] = .02 - .12*np.clip(edge[inside]/.035, 0, 1)
    # base mouldings
    P.bar(0, .05, .1, 'flat'); P.bar(.05, .12, .085, 'round'); P.bar(.125, .15, .06, 'flat'); P.petals(.155, .085, max(8, int(P.w/.13)), .085); P.bar(.24, y0, .1, 'flat')
    # pillars
    for q in (-1, 1):
        x = q*(half + .115)
        def col(a, b, w, hh, flute=0):
            t = np.abs(P.x - x)/w; m = (t < 1) & (P.y > a) & (P.y < b); v = hh*np.sqrt(np.clip(1 - t**4, 0, 1)); v = v - (flute*(.5+.5*np.cos(t*np.pi*5)) if flute else 0); P.F[m] = np.maximum(P.F[m], v[m])
        col(y0, y0+.13, .098, .115); col(y0+.13, top-.2, .068, .095, .014)
        for a, b, w, hh in ((.13, .15, .08, .11), (.42, .45, .08, .112), (.45, .47, .074, .1)): col(y0+a, y0+b, w, hh)
        col(top-.2, top-.17, .085, .11); col(top-.165, top-.09, .098, .12); col(top-.085, top-.06, .08, .1); col(top-.055, top, .115, .125)
        P.dot(x, y0+.065, .04, .03, .115); P.dot(x, top-.127, .026, .02, .12)
        for k in range(5): P.dot(x + (k-2)*.026, y0+.39, .0115, .02, .085)
    if arch:
        d = np.sqrt(P.x**2 + (P.y-top)**2); up = P.y > top - .005
        for a, b, hh in ((r+.004, r+.03, .1), (r+.036, r+.05, .075), (r+.15, r+.168, .085)):
            t = np.clip((d-a)/(b-a), 0, 1); m = (d > a) & (d < b) & up; P.F[m] = np.maximum(P.F[m], (hh*np.sqrt(np.clip(1-(2*t-1)**2, 0, 1)))[m])
        n = 21
        for i in range(n):
            a = -np.pi/2 + np.pi*(i+.5)/n; P.oval(np.sin(a)*(r+.1), top + np.cos(a)*(r+.1), .042, .03, np.pi/2 - a, .095)
            P.oval(np.sin(a)*(r+.205), top + np.cos(a)*(r+.205), .036, .024, np.pi/2 - a, .07)
        P.dot(0, top+r+.11, .085, .13); [P.oval(np.sin(k)*.062, top+r+.11+np.cos(k)*.062, .026, .019, np.pi/2-k, .035, .1) for k in np.linspace(0, 2*np.pi, 9)[:-1]]; P.dot(0, top+r+.11, .027, .05, .115)
        for q in (-1, 1):                                    # leaves in the corners
            cx = q*(P.w/2 - .17); 
            for (ax, ay, rr) in ((0, P.h-.31, .1), (-.005*q, P.h-.56, .065)): 
                if (cx+ax)**2 + (ay-top)**2 > (r+.24+rr)**2*.93: P.scroll(cx+ax, ay, rr, q, .07)
    P.bar(P.h-.045, P.h, .1, 'flat'); P.bar(P.h-.09, P.h-.05, .08, 'round')
    for q in (-1, 1):
        m = np.abs(P.x - q*(P.w/2-.02)) < .02; P.F[m] = np.maximum(P.F[m], .09)

def panel_ganesha():
    P = Wall(2.1, 2.62); niche(P, .75, .28, 2.32); C = gods.ganesha(.0036); P.figure(C, 0, .165, 1.16); P.finish('ganesha')
def panel_murugan():
    P = Wall(2.1, 3.0); niche(P, .77, .28, 2.7); C = gods.murugan(.0036); peacock(C); P.figure(C, -.0, .16, 1.13); P.finish('murugan')
def panel_nataraja():
    P = Wall(2.7, 2.95); P.F[:] = .02; cy = 1.52; R = 1.0
    d = np.sqrt(P.x**2 + (P.y-cy)**2); inside = ((d < R-.03) | ((np.abs(P.x) < .5) & (P.y < .9))) & (P.y > .3); e = nd.distance_transform_edt(inside)/PX; P.F[inside] = .02 - .12*np.clip(e[inside]/.04, 0, 1)
    P.bar(0, .05, .1, 'flat'); P.bar(.05, .12, .085, 'round'); P.bar(.125, .15, .06, 'flat'); P.petals(.155, .085, 20, .085); P.bar(.24, .3, .1, 'flat')
    for a, b, hh in ((R-.03, R+.02, .11), (R+.026, R+.045, .08)):
        t = np.clip((d-a)/(b-a), 0, 1); m = (d > a) & (d < b) & (P.y > .3); P.F[m] = np.maximum(P.F[m], (hh*np.sqrt(np.clip(1-(2*t-1)**2, 0, 1)))[m])
    n = 35
    for i in range(n):                                       # the ring of flames
        a = -2.62 + 5.24*i/(n-1); u, w = v2(np.sin(a), np.cos(a)), v2(np.cos(a), -np.sin(a)); at = lambda l, s_: tuple(np.array([0, cy]) + u*(R+.045+l) + w*s_)
        for off, L, wd in ((-.036, .1, .018), (.036, .1, .018), (0, .165, .028)): P.poly([at(0, off-wd*.7), at(L*.35, off*1.3-wd), at(L*.75, off*1.5-wd*.35), at(L, off*1.5+.012), at(L*.7, off*1.5+wd*.6), at(L*.35, off*1.3+wd), at(0, off+wd*.7)], .02, .1 if off == 0 else .075)
        P.dot(*at(.045, 0), .012, .018, .1)
    for q in (-1, 1):
        for (x, y, r) in ((1.17, 2.66, .11), (1.2, .52, .1)): P.scroll(q*x, y, r, q, .075)
        m = np.abs(P.x - q*(P.w/2-.02)) < .02; P.F[m] = np.maximum(P.F[m], .09)
    P.bar(P.h-.045, P.h, .1, 'flat')
    C = gods.nataraja(.0036); P.figure(C, 0, .17, 1.1); P.finish('nataraja')
v2 = lambda *a: np.array(a, float)

def elephant(P, x, y, s, base):
    e = lambda dx, dy, rx, ry, a, h: P.oval(x+dx*s, y+dy*s, rx*s, ry*s, a, h, base)
    for dx, sw in ((-.27, -.03), (-.13, .03), (.13, -.03), (.25, .04)): P.line([(x+dx*s, y+.3*s), (x+(dx+sw)*s, y+.16*s), (x+(dx+sw*1.3)*s, y+.03*s)], .066*s, .055, base, .85)
    e(0, .42, .38, .22, 0, .085); e(-.38, .53, .17, .18, 0, .1); P.line([(x-.46*s, y+.5*s), (x-.59*s, y+.38*s), (x-.6*s, y+.2*s), (x-.68*s, y+.14*s), (x-.74*s, y+.2*s)], .058*s, .09, base, .45)
    P.oval(x-.29*s, y+.51*s, .1*s, .15*s, .15, .03, base+.09); P.line([(x-.5*s, y+.42*s), (x-.62*s, y+.4*s), (x-.7*s, y+.46*s)], .018*s, .1, base, .5); P.dot(x-.45*s, y+.56*s, .014*s, .02, base+.09)
    P.line([(x+.37*s, y+.47*s), (x+.44*s, y+.35*s), (x+.41*s, y+.2*s)], .02*s, .05, base, .7); P.poly([(x-.16*s, y+.63*s), (x+.18*s, y+.63*s), (x+.14*s, y+.36*s), (x-.12*s, y+.36*s)], .03, .02, base+.082)
    for k in range(5): P.dot(x+(-.1+k*.05)*s, y+.37*s, .014*s, .02, base+.095)

def band():
    """The strip of walking elephants, above and below."""
    P = Wall(2.4, .75, .03, True); P.bar(0, .05, .1, 'flat'); P.bar(.055, .1, .075, 'round'); P.F[(P.y > .1) & (P.y < .55)] = -.02
    for i in range(3): elephant(P, -.8 + i*.8 + .04, .1, .62, -.02)
    P.bar(.55, .575, .08, 'flat'); P.petals(.7, .09, 24, .115, False); P.bar(.7, .75, .1, 'flat'); P.finish('band', .8)
def stones():
    P = Wall(2.4, 2.4, 0, True); b = np.ones_like(P.F)
    for r in range(4):
        off = (r % 2)*.4 + .13*r
        for c in range(3):
            cx = ((P.x + 1.2 - off - c*.8) % 2.4) ; m = (cx < .8) & (P.y >= r*.6) & (P.y < (r+1)*.6); u, w = cx - .4, (P.y - r*.6) - .3
            e = np.minimum(.4 - np.abs(u), .3 - np.abs(w)); P.F[m] = (rng.uniform(-.006, .006) + u*rng.uniform(-.008, .008) + w*rng.uniform(-.01, .01) - .022*np.exp(-np.clip(e, 0, 1)/.006))[m]; b[m] = rng.uniform(.88, 1.1)
    P.finish('stones', .7, b)
def title():
    """The greeting cut into the stone, and the name standing out of it. Lettering comes from title.png."""
    P = Wall(3.3, 2.0, .03); L = np.asarray(Image.open('title.png').convert('RGB').resize((P.W, P.H), Image.LANCZOS)); e = np.minimum(P.w/2 - np.abs(P.x), np.minimum(P.y, P.h-P.y))
    P.F[:] = .03 + .06*np.clip(e/.02, 0, 1); P.F[e > .13] = 0; P.F[(e > .16)] = -.03
    n = 44
    for i in range(n): P.dot(-P.w/2+.07 + (P.w-.14)*i/(n-1), .068, .024, .03, .085); P.dot(-P.w/2+.07 + (P.w-.14)*i/(n-1), P.h-.068, .024, .03, .085)
    for i in range(1, 26): P.dot(-P.w/2+.068, .068+(P.h-.136)*i/26, .024, .03, .085); P.dot(P.w/2-.068, .068+(P.h-.136)*i/26, .024, .03, .085)
    for q in (-1, 1):                                        # a lotus on either side of the welcome
        x, y = q*1.325, .345
        for k in (.32, 2.82, .8, 2.34, np.pi/2): P.oval(x + np.cos(k)*.07, y + np.sin(k)*.062, .066, .027, k, .05, -.03)
        P.line([(x - .1, y - .02), (x, y - .055), (x + .1, y - .02)], .01, .045, -.03)
    P.pillow(L[..., 0] > 127, .03, .1, -.03); cut = L[..., 1] > 127; t = nd.distance_transform_edt(cut)/PX; P.F[cut] = (-.03 - np.minimum(t*1.25, .032))[cut]
    P.stain = np.clip((L[..., 0] > 127)*1., 0, 1).astype(np.float32); P.finish('title', .7, gild=(L[..., 0] > 127) | cut)

# ---------- Carvings for the rest of the page: frames for the projects, an arch and a temple tower ----------

def backs(P, kind, cx, cy, w, h):
    """Patterns for the back of a frame, from -1 to 1."""
    x, y = P.x - cx, P.y - cy; r = np.hypot(x, y); a = np.arctan2(y, x); ridge = lambda t: np.sqrt(np.clip(1 - (2*(t % 1) - 1)**2, 0, 1))
    if kind == 'rays': return np.where(r < .13, ridge(r/.13*.5 + .5), np.where(r < .16, 0, ridge(a/(2*np.pi)*28)*np.clip((r-.16)/.05, 0, 1)))
    if kind == 'lotus':
        F = np.zeros_like(x)
        for i, R in enumerate((1.35, 1.12, .9, .7, .52, .36, .22)):
            n = 16 if R > .5 else 12; t = np.abs(((a/(2*np.pi)*n + .5*(i % 2)) % 1)*2 - 1); m = r < R*(1 - .2*t**2.2); v = np.clip(1 - t**3, 0, 1)*.55 + .45*np.clip(r/R, 0, 1); F = np.where(m, v*np.clip((R*(1-.2*t**2.2) - r)/.012, 0, 1), F)
        return np.where(r < .09, .9*ridge(r/.09*.5+.5), F)
    if kind == 'lattice':
        u, v = (x + y)/.2, (x - y)/.2; g = lambda t: np.clip(1 - np.abs(((t + .5) % 1) - .5)/.11, 0, 1)**.5; e = np.hypot((u % 1) - .5, (v % 1) - .5); return np.maximum(np.maximum(g(u), g(v)), np.sqrt(np.clip(1 - (e/.17)**2, 0, 1)))
    if kind == 'scales':
        F = np.zeros_like(x); c = .19; row0 = np.floor(y/(c/2))
        for k in (2, 1, 0, -1):                              # rows further down lie on top
            j = row0 + k; X = (x/c + .5*(j % 2)) % 1 - .5; Y = (y - j*c/2)/c; d = np.hypot(X, Y - .0); m = d < .56; F = np.where(m, .35 + .65*ridge(d/.56*2.5)*np.clip((.56-d)/.05, 0, 1) - .35*k*.2, F)
        return F
    if kind == 'knots':                                      # kolam: a line that loops around dots
        c = .24; u, v = x/c, y/c; f = np.sin(np.pi*u)*np.sin(np.pi*v); line = np.exp(-((np.abs(np.cos(np.pi*u)*np.cos(np.pi*v)) - .33)/.12)**2); e = np.minimum(np.hypot((u + .5) % 1 - .5, (v + .5) % 1 - .5), 9); return np.maximum(line, np.sqrt(np.clip(1 - (e/.11)**2, 0, 1)))
    if kind == 'waves': return ridge((y + .035*np.sin(x*2*np.pi/.34))/.085)

def frame(name, w, inw, inh, kind):
    side, top, bot = (w - inw)/2, .226, .136; h = inh + top + bot; P = Wall(w, h); hx = inw/2; y0, y1 = bot, bot + inh
    e = np.minimum(hx - np.abs(P.x), np.minimum(P.y - y0, y1 - P.y)); inside = e > 0; back = -.075 + .03*backs(P, kind, 0, y0 + inh*.5, inw, inh)*np.clip((e - .02)/.03, 0, 1)
    P.F[:] = .03; P.F[inside] = (.03 + (back - .03)*np.clip(e/.022, 0, 1))[inside]
    rim = (e > -.026) & (e < 0); P.F[rim] = .1*np.sqrt(np.clip(1 - ((e + .013)/.013)**2, 0, 1))[rim] + .02
    # base: steps, petals and a shelf
    P.bar(0, .03, .1, 'flat'); P.petals(.034, .066, int(w/.085), .085); P.bar(.088, .112, .1, 'round')
    # pillars
    for q in (-1, 1):
        x = q*(w/2 - side*.42)
        def col(a, b, hw, hh, flute=0):
            t = np.abs(P.x - x)/hw; m = (t < 1) & (P.y > a) & (P.y < b); v = hh*np.sqrt(np.clip(1 - t**4, 0, 1)) - (flute*(.5 + .5*np.cos(t*np.pi*4)) if flute else 0); P.F[m] = np.maximum(P.F[m], v[m])
        a, b = .112, h - .2; s = side/.145
        col(a, a+.09, .056*s, .11); col(a+.09, b-.13, .038*s, .09, .012)
        for c in (.1, .125, .33, .355): col(a+c, a+c+.014, .046*s, .105)
        col(a+.35*1 + .0, a+.35, .04*s, .1); col(b-.13, b-.112, .05*s, .105); col(b-.108, b-.05, .056*s, .115); col(b-.045, b, .068*s, .12)
        P.dot(x, a+.045, .028*s, .03, .11); P.dot(x, b-.08, .016*s, .02, .115); P.dot(x, (a+b)/2, .034*s, .035, .08); [P.dot(x + np.cos(k)*.03*s, (a+b)/2 + np.sin(k)*.03*s, .009, .02, .09) for k in np.linspace(0, 2*np.pi, 9)[:-1]]
    # lintel: beads, hanging petals, cornice, and horseshoe gables with a flower in each
    P.bar(h-.2, h-.182, .1, 'flat'); P.petals(h-.105, .075, int(w/.075), .1, False); P.bar(h-.108, h-.094, .115, 'round')
    n = int(w/.036)
    for i in range(n): P.dot(-w/2 + w*(i+.5)/n, h-.078, .012, .03, .08)
    P.bar(h-.064, h-.05, .1, 'round'); P.bar(h-.048, h, .06, 'flat')
    m = 5 if w > 2.5 else 3
    for i in range(m):
        x = (i - (m-1)/2)*w/m; y = h - .1; big = .092 if i == m//2 else .074; P.dot(x, y, big, .13, .03); P.dot(x, y, big*.74, .02, .02, ); P.pillow(np.hypot(P.x-x, P.y-y) < big*.7, .02, -.05, .12, 'set')
        [P.oval(x + np.cos(k)*big*.36, y + np.sin(k)*big*.36, big*.2, big*.13, k, .05, .08) for k in np.linspace(0, 2*np.pi, 9)[:-1]]; P.dot(x, y, big*.2, .07, .09)
    P.finish(name, .7, pack=.8 if w > 2.5 else .72)

FRAMES = dict(rays=0, lotus=0, lattice=0, scales=0, knots=0, waves=0)
def frames(k): frame(f'frame-{k}', 2.1, 1.81, 1.3575, k)
for _k in FRAMES: globals()[f'frame_{_k}'] = (lambda k: lambda: frames(k))(_k)
def frame_wide(): frame('frame-wide', 3.2, 2.9, 1.234, 'lotus')

def arch():
    """An empty shrine with rays, for the phone."""
    P = Wall(2.1, 2.62); niche(P, .77, .28, 2.34); r = .77; top = 2.34 - r; ins = (np.abs(P.x) < r) & (P.y > .28) & ((P.y < top) | (P.x**2 + (P.y-top)**2 < r*r)); e = nd.distance_transform_edt(ins)/PX
    P.F += np.where(ins, .035*backs(P, 'rays', 0, 1.3, 1, 1)*np.clip((e-.05)/.04, 0, 1), 0).astype(np.float32); P.finish('arch', pack=.62)

def gopuram():
    """A temple tower, storey upon storey, with a small shrine in every bay."""
    P = Wall(1.62, 2.42); P.F[:] = 0; q = np.minimum(P.w/2 - np.abs(P.x), np.minimum(P.y, P.h - P.y)); P.F[:] = np.where(q < .03, .06, np.where(q < .05, .02, -.05))
    base = -.05
    def box(x0, x1, y0, y1, hh): P.F[(P.x > x0) & (P.x < x1) & (P.y > y0) & (P.y < y1)] = hh
    def ledge(hw, y0, y1, hh): m = (np.abs(P.x) < hw) & (P.y > y0) & (P.y < y1); t = np.clip((P.y-y0)/(y1-y0), 0, 1); P.F[m] = (hh*(.55 + .45*np.sqrt(np.clip(1-(2*t-1)**2, 0, 1))))[m]
    def bay(x, y, w, h, hh, door=False):
        for d in (-1, 1): P.line([(x+d*w*.4, y), (x+d*w*.4, y+h*.62)], w*.075, .035, hh)
        a = (np.abs(P.x-x) < w*.3) & (P.y > y) & ((P.y < y+h*.6) | (np.hypot(P.x-x, P.y-y-h*.6) < w*.3)); P.F[a] = hh - .045
        P.line([(x + np.cos(k)*w*.4, y + h*.62 + np.sin(k)*w*.4) for k in np.linspace(0, np.pi, 9)], w*.06, .03, hh); P.dot(x, y+h*.62+w*.45, w*.09, .04, hh)
        if not door:                                        # a small seated figure
            z = hh - .045; P.oval(x, y+h*.08, w*.2, h*.08, 0, .04, z); P.oval(x, y+h*.3, w*.1, h*.2, 0, .05, z); P.dot(x, y+h*.56, w*.085, .055, z); P.poly([(x-w*.06, y+h*.62), (x+w*.06, y+h*.62), (x, y+h*.82)], .012, .045, z)
            for d in (-1, 1): P.line([(x+d*w*.08, y+h*.42), (x+d*w*.2, y+h*.28), (x+d*w*.1, y+h*.16)], w*.035, .045, z)
    ledge(.74, .05, .1, .1); ledge(.71, .1, .15, .07); ledge(.735, .15, .19, .1); box(-.68, .68, .19, .62, .05)
    for x in (-.6, -.45, -.3, .3, .45, .6):
        P.line([(x, .2), (x, .55)], .022, .05, .05); P.dot(x, .55, .034, .06, .05); P.dot(x, .22, .034, .05, .05); P.dot(x, .38, .028, .06, .05)
    a = (np.abs(P.x) < .15) & (P.y > .19) & (P.y < .52); P.F[a] = -.09
    for d in (-1, 1): P.line([(d*.19, .2), (d*.19, .53)], .03, .05, .06); P.dot(d*.375, .4, .03, .05, .06)
    P.line([(np.cos(k)*.2, .52 + np.sin(k)*.075) for k in np.linspace(0, np.pi, 11)], .022, .05, .05)
    y = .62; ledge(.75, y, y+.05, .115); y += .05
    for i in range(7):
        hw = .63 - i*.066; h = .2 - i*.0125; hh = .055 - i*.004; box(-hw, hw, y, y+h, hh); n = 9 - i if (9-i) % 2 else 8 - i; n = max(n, 3); st = 2*hw/n
        for k in range(n): bay(-hw + st*(k+.5), y+.012, st*(.98), h*.72, hh, abs(k - (n-1)/2) < .4)
        ledge(hw+.045, y+h*.86, y+h, .12); ledge(hw+.02, y+h, y+h+.018, .09)
        for k in range(n+1): P.dot(-hw + st*k, y+h*.95, .024 - i*.0012, .045, .1)
        y += h + .018
    hw = .19; box(-hw*.9, hw*.9, y, y+.05, .05); ledge(hw+.05, y+.04, y+.065, .11); y += .065
    P.poly([(-hw-.05, y), (-hw-.075, y+.06), (-hw-.04, y+.13), (-hw+.02, y+.165), (hw-.02, y+.165), (hw+.04, y+.13), (hw+.075, y+.06), (hw+.05, y)], .09, .12, .02); P.dot(0, y+.07, .075, .06, .1); P.dot(0, y+.07, .045, -.0, .12)
    [P.oval(np.cos(k)*.045, y+.07+np.sin(k)*.045, .018, .012, k, .04, .13) for k in np.linspace(0, 2*np.pi, 9)[:-1]]; y += .165; print('gold from', y/P.h)
    for x in (-.18, -.09, 0, .09, .18): P.dot(x, y+.028, .03, .08, .0); P.dot(x, y+.066, .018, .07, .0); P.poly([(x-.013, y+.075), (x+.013, y+.075), (x, y+.135)], .01, .07, 0); P.poly([(x-.022, y-.005), (x+.022, y-.005), (x+.014, y+.012), (x-.014, y+.012)], .01, .07, 0)
    P.finish('gopuram', .6, pack=.8)

def grain():
    P = Wall(1.0, 1.0, 0, True); P.finish('grain', .5)

if __name__ == '__main__': 
    for n in sys.argv[1:]: globals()[n]()
