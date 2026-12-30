"""Własny rachunek według PN-EN 1992-1-1 z polskim załącznikiem, napisany bez zaglądania do silnika.

mm, MPa, N, Nmm. W nawiasach punkty normy. Przekrój to lista pasów (y0, y1, szerokość) od spodu, pręty to (y, z, pole, średnica).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from math import exp, log, pi, sqrt

ES = 200_000.0
FYK = {'B500A': 500, 'B500B': 500, 'B500C': 500, 'B500SP': 500, 'RB500W': 500, 'BSt500S': 500, 'St0S-b': 220, 'St3SX-b': 240,
       'St50B': 355, '18G2-b': 355, '20G2Y-b': 355, '25G2S': 395, '35G2Y': 410, '34GS': 410, '20G2VY-b': 490}
GLADKIE = {'St0S-b', 'St3SX-b'}


@dataclass
class Beton:
    """Tablica 3.1 ze wzorów, αcc = αct = 1."""
    fck: float
    gc: float = 1.4
    kruszywo: float = 1.0

    def __post_init__(self):
        f = self.fck
        w = f > 50
        self.fcm = f + 8
        self.fctm = 2.12 * log(1 + self.fcm / 10) if w else 0.30 * f ** (2 / 3)
        self.fctk = 0.7 * self.fctm
        self.Ecm = 22_000 * (self.fcm / 10) ** 0.3 * self.kruszywo            # 3.1.3(2)
        self.n = 1.4 + 23.4 * ((90 - f) / 100) ** 4 if w else 2.0
        self.ecu = (2.6 + 35 * ((90 - f) / 100) ** 4 if w else 3.5) / 1000
        self.ec2 = min((2.0 + 0.085 * (f - 50) ** 0.53 if w else 2.0) / 1000, self.ecu)
        self.fcd = f / self.gc                                               # (3.15)
        self.fctd = self.fctk / self.gc                                      # (3.16)
        self.nu = 0.6 * (1 - f / 250)                                        # (6.6N)

    def sigma(self, e: float) -> float:
        """(3.17), (3.18), ściskanie dodatnie."""
        if e <= 0:
            return 0.0
        return self.fcd if e >= self.ec2 else self.fcd * (1 - (1 - e / self.ec2) ** self.n)


@dataclass
class Przekroj:
    pasy: list            # (y0, y1, szerokość)
    prety: list           # (y, z, pole, średnica)
    bw: float
    h: float
    krok: float = 2.0
    wlokna: list = field(default_factory=list)

    def __post_init__(self):
        for y0, y1, b in self.pasy:
            m = max(1, round((y1 - y0) / self.krok))
            dy = (y1 - y0) / m
            self.wlokna += [(y0 + (i + 0.5) * dy, b * dy) for i in range(m)]
        self.A = sum(b * (y1 - y0) for y0, y1, b in self.pasy)
        self.obwod = self._obwod()

    def _obwod(self):
        p = self.pasy
        u = p[0][2] + p[-1][2] + 2 * self.h
        return u + sum(abs(a[2] - b[2]) for a, b in zip(p, p[1:]))

    def odwrocony(self):
        h = self.h
        return Przekroj([(h - y1, h - y0, b) for y0, y1, b in reversed(self.pasy)], [(h - y, z, a, f) for y, z, a, f in self.prety],
                        self.bw, h, self.krok)


def d_uzyteczne(p: Przekroj) -> tuple[float, float]:
    """Środek ciężkości prętów z dolnej połowy: pole i d od góry."""
    dol = [(y, a) for y, _, a, _ in p.prety if y < p.h / 2]
    A = sum(a for _, a in dol)
    return (A, p.h - sum(y * a for y, a in dol) / A) if A else (0.0, 0.0)


def zgiecie(p: Przekroj, c: Beton, fyd: float, N: float = 0.0, sciskane=True):
    """MRd przy rozciąganym dole [Nmm], x [mm] i odkształcenie dolnych prętów. 6.1, 3.1.7 parabola z prostokątem, stal bez wzmocnienia.

    N > 0 ściska, przyłożona w połowie wysokości. `sciskane` = czy wolno liczyć pręty ściskane (9.2.1.2(3)).
    """
    h = p.h

    def stan(x):
        if x <= h:
            et, k = c.ecu, c.ecu / x
        else:                                                                # obrót wokół punktu C, rys. 6.1
            k = c.ec2 / (x - (1 - c.ec2 / c.ecu) * h)
            et = k * x
        Fc = Mc = 0.0
        for y, a in p.wlokna:
            e = et - k * (h - y)
            if e > 0:
                f = c.sigma(e) * a
                Fc += f
                Mc += f * (y - h / 2)
        for y, _, a, _ in p.prety:
            e = et - k * (h - y)
            s = max(-fyd, min(fyd, ES * e))
            if e > 0:
                if not sciskane:
                    continue
                s -= c.sigma(e)                                              # beton wyparty przez pręt
            Fc += s * a
            Mc += s * a * (y - h / 2)
        return Fc, Mc, et, k

    lo, hi = 1e-3, 50 * h
    if stan(hi)[0] < N:
        return 0.0, hi, 0.0
    for _ in range(70):
        x = (lo + hi) / 2
        lo, hi = (x, hi) if stan(x)[0] < N else (lo, x)
    _, M, et, k = stan(x)
    ymin = min((y for y, *_ in p.prety), default=0)
    return M, x, k * (h - ymin) - et


def vrdc_a(c: Beton, bw, d, Asl):
    """Sam wzór (6.2.a). Tylko z nim wolno porównać siłę zmniejszoną przez β, 6.2.2(6)."""
    return 0.18 / c.gc * min(2, 1 + (200 / d) ** 0.5) * (100 * min(0.02, Asl / (bw * d)) * c.fck) ** (1 / 3) * bw * d


def vrdc(c: Beton, bw, d, Asl, scp=0.0):
    """6.2.2(1), (6.2.a), (6.2.b), (6.3N)."""
    k = min(1 + sqrt(200 / d), 2)
    rho = min(Asl / (bw * d), 0.02)
    vmin = 0.035 * k ** 1.5 * c.fck ** 0.5
    return max(0.18 / c.gc * k * (100 * rho * c.fck) ** (1 / 3), vmin) * bw * d + 0.15 * min(scp, 0.2 * c.fcd) * bw * d


def vrds(asw_s, z, fywd, cot):
    return asw_s * z * fywd * cot                                            # (6.8)


def vrdmax(c: Beton, bw, z, cot):
    return bw * z * c.nu * c.fcd / (cot + 1 / cot)                           # (6.9), αcw = 1


def cot_najlepszy(c: Beton, bw, asw_s, fywd, lo=1.0, hi=2.0):
    """VRd,s = VRd,max, potem granice NA.2.5: 1 ≤ cot θ ≤ 2."""
    q = bw * c.nu * c.fcd / (asw_s * fywd) - 1
    return min(max(sqrt(q) if q > 0 else 0, lo), hi)


@dataclass
class Rura:
    """Zastępczy przekrój cienkościenny prostokąta, 6.3.2(1), rys. 6.11."""
    b: float
    h: float
    a_osi: float

    def __post_init__(self):
        self.t = max(self.b * self.h / (2 * (self.b + self.h)), 2 * self.a_osi)
        self.Ak = (self.b - self.t) * (self.h - self.t)
        self.uk = 2 * (self.b + self.h - 2 * self.t)

    def trdc(self, c):
        return 2 * self.Ak * self.t * c.fctd                                 # (6.26) przy τ = fctd

    def trdmax(self, c, cot):
        return 2 * c.nu * c.fcd * self.Ak * self.t * cot / (1 + cot * cot)   # (6.30)

    def trds(self, asw1_s, fywd, cot):
        return 2 * self.Ak * asw1_s * fywd * cot                             # (6.26), (6.27), (6.8)

    def trdl(self, Asl, fyd, cot):
        return 2 * self.Ak * Asl * fyd / (self.uk * cot)                     # (6.28)


# --- Reologia, zał. B ---

def pelzanie(c: Beton, h0, RH, t0):
    a1, a2, a3 = ((35 / c.fcm) ** w if c.fcm > 35 else 1 for w in (0.7, 0.2, 0.5))
    fRH = (1 + (1 - RH / 100) / (0.1 * h0 ** (1 / 3)) * a1) * a2             # (B.3)
    return fRH * 16.8 / sqrt(c.fcm) / (0.1 + max(t0, 0.5) ** 0.20)           # (B.2), (B.4), (B.5), t = ∞


def skurcz(c: Beton, h0, RH):
    ecd0 = 0.85 * (220 + 110 * 4) * exp(-0.12 * c.fcm / 10) * 1e-6 * 1.55 * (1 - (RH / 100) ** 3)    # (B.11), cement N
    pkt = [(100, 1.0), (200, 0.85), (300, 0.75), (500, 0.70)]                # tabl. 3.3
    kh = 1.0 if h0 <= 100 else 0.70
    for (u, a), (v, b) in zip(pkt, pkt[1:]):
        if u <= h0 <= v:
            kh = a + (b - a) * (h0 - u) / (v - u)
    return kh * ecd0 + 2.5 * (c.fck - 10) * 1e-6                             # (3.8), (3.9), (3.12)


# --- Stan użytkowalności ---

@dataclass
class Faza:
    x: float      # od góry
    I: float      # moment bezwładności sprowadzony do betonu
    S: float      # moment statyczny prętów względem osi


def faza1(p: Przekroj, ae) -> Faza:
    A = p.A + sum((ae - 1) * a for *_, a, _ in p.prety)
    ys = (sum(y * a for y, a in p.wlokna) + sum((ae - 1) * a * y for y, _, a, _ in p.prety)) / A
    I = sum(b * (y1 - y0) ** 3 / 12 + b * (y1 - y0) * ((y0 + y1) / 2 - ys) ** 2 for y0, y1, b in p.pasy)
    I += sum((ae - 1) * a * (y - ys) ** 2 for y, _, a, _ in p.prety)
    return Faza(p.h - ys, I, sum(a * (ys - y) for y, _, a, _ in p.prety))


def faza2(p: Przekroj, ae) -> Faza:
    """Rysa, góra ściskana, beton rozciągany pominięty."""
    h = p.h

    def S(x):
        s = 0.0
        for y0, y1, b in p.pasy:                                             # moment statyczny betonu nad osią
            g0, g1 = h - y1, min(h - y0, x)
            if g1 > g0:
                s += b * ((x - g0) ** 2 - (x - g1) ** 2) / 2
        for y, _, a, _ in p.prety:
            r = x - (h - y)
            s += (ae - 1 if r > 0 else ae) * a * r
        return s

    lo, hi = 1e-6, h
    for _ in range(60):
        x = (lo + hi) / 2
        lo, hi = (x, hi) if S(x) < 0 else (lo, x)
    I = 0.0
    for y0, y1, b in p.pasy:
        g0, g1 = h - y1, min(h - y0, x)
        if g1 > g0:
            I += b * ((x - g0) ** 3 - (x - g1) ** 3) / 3
    for y, _, a, _ in p.prety:
        r = x - (h - y)
        I += (ae - 1 if r > 0 else ae) * a * r * r
    return Faza(x, I, sum(a * ((h - y) - x) for y, _, a, _ in p.prety))


def rysa(p: Przekroj, c: Beton, M, phi, c_pret, gladka=False, kt=0.4, b_rozc=None):
    """wk przy rozciąganym dole, 7.3.4. M w Nmm z kombinacji prawie stałej. Zwraca (wk, σs, sr,max)."""
    ae = ES * (1 + phi) / c.Ecm
    if M <= c.fctm * faza1(p, ae).I / (p.h - faza1(p, ae).x):
        pass                                                                 # o zarysowaniu rozstrzyga wywołujący
    f2 = faza2(p, ae)
    rozc = [(y, a, f) for y, _, a, f in p.prety if (p.h - y) > f2.x]
    if not rozc:
        return None
    ymin = min(y for y, *_ in rozc)
    ss = ae * M * (p.h - ymin - f2.x) / f2.I                                 # najbliżej rysy
    As0, d = d_uzyteczne(p)
    hc = min(2.5 * (p.h - d), (p.h - f2.x) / 3, p.h / 2)                     # 7.3.2(3)
    b = b_rozc or p.pasy[0][2]
    w = [(a, f) for y, a, f in rozc if y <= hc]
    As = sum(a for a, _ in w)
    if not As:
        return None
    rho = As / (b * hc)
    fi = sum(a / f * f * f for a, f in w) / sum(a / f for a, f in w) if w else 0          # (7.12): Σnφ²/Σnφ
    fi = sum(a for a, _ in w) / sum(a / f for a, f in w)
    e = max((ss - kt * c.fctm / rho * (1 + ES / c.Ecm * rho)) / ES, 0.6 * ss / ES)         # (7.9)
    sr = 3.4 * c_pret + 0.425 * (1.6 if gladka else 0.8) * 0.5 * fi / rho                  # (7.11)
    zs = sorted(z for y, z, *_ in p.prety if abs(y - ymin) < 1)
    odst = max((b2 - b1 for b1, b2 in zip(zs, zs[1:])), default=1e9)
    if odst > 5 * (c_pret + fi / 2):
        sr = max(sr, 1.3 * (p.h - f2.x))                                     # (7.14)
    return sr * e, ss, sr


def krzywizna(p: Przekroj, c: Beton, M, phi, ecs, Mrys=None, beta=0.5):
    """7.4.3 (7.18)-(7.21). M > 0 rozciąga dół. Mrys = największy moment, który mógł zarysować przekrój."""
    if M < 0:
        return -krzywizna(p.odwrocony(), c, -M, phi, -ecs if False else ecs, Mrys, beta)
    ae = ES * (1 + phi) / c.Ecm
    E = c.Ecm / (1 + phi)
    f1, f2 = faza1(p, ae), faza2(p, ae)
    Mcr = c.fctm * f1.I / (p.h - f1.x)
    Mr = max(M, Mrys or 0)
    z = 1 - beta * (Mcr / Mr) ** 2 if Mr > Mcr else 0.0
    k1 = M / (E * f1.I) + ecs * ae * f1.S / f1.I
    k2 = M / (E * f2.I) + ecs * ae * f2.S / f2.I
    return z * k2 + (1 - z) * k1


# --- Zakotwienie, 8.4 ---

def fbd(c: Beton, fi, dobre=True):
    fctk = min(c.fctk, 0.7 * 2.12 * log(1 + 68 / 10))                        # 8.4.2(2): nie więcej niż dla C60/75
    return 2.25 * (1 if dobre else 0.7) * (1 if fi <= 32 else (132 - fi) / 100) * fctk / c.gc


def lbd(c: Beton, fi, sigma, cd, dobre=True):
    """Pręt prosty, α1 = α3 = α5 = 1. (8.3), (8.4), (8.6), tabl. 8.2."""
    lb = fi / 4 * sigma / fbd(c, fi, dobre)
    a2 = min(max(1 - 0.15 * (cd - fi) / fi, 0.7), 1)
    return max(a2 * lb, 0.3 * lb, 10 * fi, 100)


def pole(fi):
    return pi * fi * fi / 4
