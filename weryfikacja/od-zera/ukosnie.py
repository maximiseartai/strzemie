"""Zginanie ukośne z siłą podłużną: własna całka po włóknach 2D. Potem drugi rząd i stateczność boczna."""
from __future__ import annotations

from math import cos, pi, radians, sin, sqrt

import numpy as np

from norma import ES, Beton


class Wlokna:
    def __init__(self, b, h, prety, n=60):
        """Prostokąt b×h, środek w (0, 0). prety: (y od spodu, z, pole, średnica)."""
        zy = (np.arange(n) + .5) / n - .5
        Z, Y = np.meshgrid(zy * b, zy * h)
        self.z, self.y = Z.ravel(), Y.ravel()
        self.dA = b * h / n ** 2
        self.ps = np.array([(p[0] - h / 2, p[1], p[2]) for p in prety])
        self.b, self.h = b, h
        self.nar = np.array([(h / 2, b / 2), (h / 2, -b / 2), (-h / 2, b / 2), (-h / 2, -b / 2)])

    def sily(self, c: Beton, fyd, kat, x):
        """Ściskanie w kierunku kąta `kat` (0 = góra). x = głębokość osi obojętnej. Zwraca N, My (rozciąga dół), Mz (rozciąga przód z > 0)."""
        n = np.array([cos(kat), sin(kat)])                                   # (y, z) ku ściskanemu narożu
        s = self.y * n[0] + self.z * n[1]
        smax, smin = (self.nar @ n).max(), (self.nar @ n).min()
        H = smax - smin
        if x <= H:
            k = c.ecu / x
            et = c.ecu
        else:
            k = c.ec2 / (x - (1 - c.ec2 / c.ecu) * H)
            et = k * x
        e = et - k * (smax - s)
        r = np.clip(e / c.ec2, 0, 1)
        sc = c.fcd * (1 - (1 - r) ** c.n)
        es = et - k * (smax - (self.ps[:, 0] * n[0] + self.ps[:, 1] * n[1]))
        ss = np.clip(ES * es, -fyd, fyd)
        rs = np.clip(es / c.ec2, 0, 1)
        ss = ss - np.where(es > 0, c.fcd * (1 - (1 - rs) ** c.n), 0)
        N = sc.sum() * self.dA + (ss * self.ps[:, 2]).sum()
        My = (sc * self.y).sum() * self.dA + (ss * self.ps[:, 2] * self.ps[:, 0]).sum()
        Mz = (sc * self.z).sum() * self.dA + (ss * self.ps[:, 2] * self.ps[:, 1]).sum()
        return N, My, Mz

    def na_kacie(self, c, fyd, kat, N0):
        lo, hi = 1e-2, 60 * self.h
        for _ in range(60):
            x = (lo + hi) / 2
            lo, hi = (x, hi) if self.sily(c, fyd, kat, x)[0] < N0 else (lo, x)
        return self.sily(c, fyd, kat, x)[1:]

    def nosnosc(self, c, fyd, My, Mz, N0=0.0):
        """Mnożnik promienia (My, Mz) do obwiedni przy stałym N. My > 0 rozciąga dół, Mz > 0 ściska z > 0."""
        cel = np.arctan2(Mz, My)
        kat = np.linspace(-pi, pi, 73)
        P = np.array([self.na_kacie(c, fyd, k, N0) for k in kat])
        f = np.unwrap(np.arctan2(P[:, 1], P[:, 0]))
        for j in range(len(kat) - 1):
            for s in (-2 * pi, 0, 2 * pi):
                if min(f[j], f[j + 1]) <= cel + s <= max(f[j], f[j + 1]) and f[j] != f[j + 1]:
                    lo, hi = kat[j], kat[j + 1]
                    zn = np.sign(f[j + 1] - f[j])
                    for _ in range(25):
                        m = (lo + hi) / 2
                        a = np.arctan2(*self.na_kacie(c, fyd, m, N0)[::-1])
                        d = (a - cel + pi) % (2 * pi) - pi
                        lo, hi = (m, hi) if d * zn < 0 else (lo, m)
                    return np.hypot(*self.na_kacie(c, fyd, m, N0)) / np.hypot(My, Mz)
        raise RuntimeError('kierunek')

    def promien(self, c, fyd, My, Mz, N0):
        """Mnożnik t, przy którym t·(N, My, Mz) leży na obwiedni: siła i momenty rosną razem."""
        lo, hi = 0.0, 1.0
        dosc = lambda t: self.nosnosc(c, fyd, My * t, Mz * t, N0 * t) >= 1 if self.wytrzyma(c, fyd, N0 * t) else False
        while dosc(hi) and hi < 100:
            lo, hi = hi, 2 * hi
        for _ in range(14):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if dosc(m) else (lo, m)
        return lo

    def wytrzyma(self, c, fyd, N):
        return -fyd * self.ps[:, 2].sum() * .999 < N < self.sily(c, fyd, 0.0, 59 * self.h)[0]
