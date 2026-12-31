"""Rama żelbetowa po latach, z rysami, pełzaniem i skurczem. Element od sił: siły w pręcie są zawsze w równowadze, a zgodność obrotów i wydłużeń daje
metoda przemieszczeń z krzywizną (7.18). Na przekroju całym i na pękniętym zgadza się z OpenSees 3.8 do 0,1% w przemieszczeniach i 0,3% w ugięciu.

Jednostki: kN, m, kPa. Układ płaski. Moment dodatni rozciąga dół pręta, a w słupie prawą stronę, patrząc od początku.
Użycie: python rama_po_rysach.py ramy.json wynik.json, gdzie ramy.json zapisuje ramy-po-rysach.ts."""
import json
import math
import sys

import numpy as np

ES = 200e6
N_SLICES = 40


def reologia(b, h, fck, RH=50, t0=28):
    fcm = fck + 8
    h0 = 2 * b * h / (2 * (b + h)) * 1000
    a1, a2, a3 = (35 / fcm) ** 0.7, (35 / fcm) ** 0.2, (35 / fcm) ** 0.5
    big = fcm > 35
    phiRH = (1 + (1 - RH / 100) / (0.1 * h0 ** (1 / 3)) * (a1 if big else 1)) * (a2 if big else 1)
    phi = phiRH * 16.8 / math.sqrt(fcm) / (0.1 + t0 ** 0.2)
    kh = np.interp(h0, [100, 200, 300, 500], [1, 0.85, 0.75, 0.70])
    bRH = 1.55 * (1 - (RH / 100) ** 3)
    ecd0 = 0.85 * (220 + 110 * 4) * math.exp(-0.12 * fcm / 10) * 1e-6 * bRH
    return phi, kh * ecd0 + 2.5 * (fck - 10) * 1e-6


class Przekroj:
    """Prostokąt z prętami dolnymi i górnymi. Prawo (N, M) -> (eps, kappa) z udziałem betonu między rysami."""

    def __init__(self, b, h, Ad, Ag, c, fck, dlugo=True, skurcz=True, phi=None, ecs=None, beta=None):
        self.b, self.h, self.Ad, self.Ag, self.c = b, h, Ad, Ag, c
        fcm = fck + 8
        self.fctm = 0.3 * fck ** (2 / 3) * 1e3
        Ecm = 22e6 * (fcm / 10) ** 0.3
        p, e = reologia(b, h, fck)
        phi = p if phi is None else phi
        ecs = e if ecs is None else ecs
        self.Ec = Ecm / (1 + phi) if dlugo else Ecm
        self.ecs = ecs if skurcz else 0.0
        self.beta = beta if beta is not None else (0.5 if dlugo else 1.0)
        self.f1, self.f1s = self.sprezysty(self.Ec)
        self.I0, self.y0, self.A0 = self.cechy(Ecm)[2], self.cechy(Ecm)[1], self.cechy(Ecm)[0]

    def cechy(self, Ec, x=None, odgory=True):
        """A, środek od spodu, I przekroju sprowadzonego do betonu. x = wysokość strefy ściskanej (None = cały)."""
        n = ES / Ec
        b, h, c = self.b, self.h, self.c
        if x is None:
            parts = [(b * h, h / 2, b * h ** 3 / 12), ((n - 1) * self.Ad, c, 0), ((n - 1) * self.Ag, h - c, 0)]
        else:
            yc = h - x / 2 if odgory else x / 2
            w = [n - 1 if (h - c > h - x if odgory else h - c < x) else n, n - 1 if (c > h - x if odgory else c < x) else n]
            parts = [(b * x, yc, b * x ** 3 / 12), (w[1] * self.Ad, c, 0), (w[0] * self.Ag, h - c, 0)]
        A = sum(p[0] for p in parts)
        y = sum(p[0] * p[1] for p in parts) / A
        I = sum(p[2] + p[0] * (p[1] - y) ** 2 for p in parts)
        return A, y, I

    def sprezysty(self, Ec):
        A, y, I = self.cechy(Ec)
        e = self.h / 2 - y
        # odkształcenie w połowie wysokości i krzywizna od N i M względem połowy wysokości
        F = np.array([[1 / A + e * e / I, -e / I], [-e / I, 1 / I]]) / Ec
        S = self.Ad * (y - self.c) + self.Ag * (y - self.h + self.c)
        kcs = self.ecs * ES / Ec * S / I
        ecs0 = -self.ecs * (A - ES / Ec * (self.Ad + self.Ag)) / A
        return F, np.array([ecs0 - kcs * e, kcs])

    def pekniety(self, N, M):
        """Faza II przy N i M: macierz podatności stycznej w połowie wysokości i odkształcenie od skurczu."""
        gora = M >= 0
        b, h, c, Ec = self.b, self.h, self.c, self.Ec

        def reszta(x):
            A, y, I = self.cechy(Ec, x, gora)
            yn = h - x if gora else x
            return N / A - (M - N * (h / 2 - y)) / I * (yn - y), A, y, I

        lo, hi = 1e-4 * h, h
        rl, rh = reszta(lo)[0], reszta(hi)[0]
        if rl * rh > 0:
            lo = hi = (1e-6 * h if N > 0 else h)
        for _ in range(50 if lo < hi else 0):
            m = (lo + hi) / 2
            r = reszta(m)[0]
            if r * rl > 0:
                lo = m
            else:
                hi = m
        A, y, I = self.cechy(Ec, (lo + hi) / 2, gora)
        e = h / 2 - y
        F = np.array([[1 / A + e * e / I, -e / I], [-e / I, 1 / I]]) / Ec
        S = self.Ad * (y - c) + self.Ag * (y - h + c)
        kcs = self.ecs * ES / Ec * S / I
        ecs0 = -self.ecs * (A - ES / Ec * (self.Ad + self.Ag)) / A
        return F, np.array([ecs0 - kcs * e, kcs])

    def naprezenie_rysujace(self, N, M):
        """Największe rozciąganie na krawędzi względem fctm w chwili rysy (bez pełzania)."""
        Mc = M - N * (self.h / 2 - self.y0)
        return (N / self.A0 + abs(Mc) / self.I0 * (self.y0 if Mc >= 0 else self.h - self.y0)) / self.fctm

    def zeta(self, stopien):
        return 0.0 if stopien <= 1 else 1 - self.beta / stopien ** 2

    def odpowiedz(self, N, M, z):
        F, s = self.f1, self.f1s
        q = np.array([N, M])
        d = F @ q + s
        if z > 0:
            p = self.pekniety(N, M)
            if p is not None:
                F2, s2 = p
                return (1 - z) * d + z * (F2 @ q + s2), (1 - z) * F + z * F2
        return d, F


class Rama:
    def __init__(self, wezly, prety, podpory):
        """wezly {id: (x, y)}, prety [{id, od, do, przekroj, przeguby}], podpory {id: (ux, uy, fi)}"""
        self.w, self.p, self.pod = wezly, prety, podpory
        self.nr = {k: i for i, k in enumerate(wezly)}
        for q in prety:
            (xa, ya), (xb, yb) = wezly[q['od']], wezly[q['do']]
            q['L'] = math.hypot(xb - xa, yb - ya)
            q['c'], q['s'] = (xb - xa) / q['L'], (yb - ya) / q['L']
            n = N_SLICES
            q['x'] = (np.arange(n) + 0.5) * q['L'] / n
            q['dx'] = q['L'] / n
            c, s, L = q['c'], q['s'], q['L']
            A = np.zeros((3, 6))
            A[0] = [-c, -s, 0, c, s, 0]
            rot = np.array([-s, c, 0, s, -c, 0]) / L
            # v2, v3: obrót cięciwy względem końców; M dodatni = rozciąga dół, więc koniec początkowy obraca się w dół
            A[1] = -rot
            A[2] = rot
            A[1, 2] -= 1
            A[2, 5] += 1
            q['A'] = A
            q['dof'] = [3 * self.nr[q['od']] + k for k in range(3)] + [3 * self.nr[q['do']] + k for k in range(3)]
        self.wolne = [3 * self.nr[w] + k for w in wezly for k in range(3) if not podpory.get(w, (0, 0, 0))[k]]

    def czastkowe(self, obc):
        """Siły w pręcie wolnopodpartym od obciążeń i siły węzłowe. obc: {id: [(typ, a, b, qa, qb, pa..)]} w osiach lokalnych (w dół lokalnie +)."""
        P = np.zeros(3 * len(self.w))
        sily = {}
        for q in self.p:
            x, L = q['x'], q['L']
            Mp, Np = np.zeros_like(x), np.zeros_like(x)
            RA = RB = H = 0.0
            for o in obc.get(q['id'], []):
                if o[0] == 'q':
                    _, qa, qb, ta, tb = o
                    R1 = L * (2 * qa + qb) / 6
                    Mp += R1 * x - qa * x ** 2 / 2 - (qb - qa) * x ** 3 / (6 * L)
                    RA += R1
                    RB += L * (qa + 2 * qb) / 6
                    T = L * (ta + tb) / 2
                    # obciążenie podłużne przejmuje początek: N(x) = całka od x do L
                    Np += T - (ta * x + (tb - ta) * x ** 2 / (2 * L))
                    H += T
                else:
                    _, a, F, t = o
                    Mp += np.where(x < a, F * (L - a) / L * x, F * a / L * (L - x))
                    RA += F * (L - a) / L
                    RB += F * a / L
                    Np += np.where(x < a, t, 0)
                    H += t
            c, s = q['c'], q['s']
            # lokalne „w dół” = (s, -c), wzdłuż = (c, s)
            i, j = 3 * self.nr[q['od']], 3 * self.nr[q['do']]
            P[i] += RA * s + H * c
            P[i + 1] += -RA * c + H * s
            P[j] += RB * s
            P[j + 1] += -RB * c
            sily[q['id']] = (Np, Mp)
        return P, sily

    def licz(self, obc, zety=None, tol=1e-9, poczatek=None):
        """zety {id: tablica} albo None = bez rys. Zwraca u, siły w przekrojach i krzywizny."""
        P, cz = self.czastkowe(obc)
        nd = len(P)
        u = np.zeros(nd)
        q0 = {p['id']: np.zeros(3) for p in self.p} if poczatek is None else {k: v.copy() for k, v in poczatek.items()}
        for it in range(60):
            K = np.zeros((nd, nd))
            R = P.copy()
            pom = {}
            for p in self.p:
                Np, Mp = cz[p['id']]
                x, L = p['x'], p['L']
                q = q0[p['id']]
                F = np.zeros((3, 3))
                v = np.zeros(3)
                z = np.zeros_like(x) if zety is None else zety[p['id']]
                eps = np.zeros((2, len(x)))
                for k in range(len(x)):
                    B = np.array([[1, 0, 0], [0, 1 - x[k] / L, x[k] / L]])
                    N, M = q[0] + Np[k], q[1] * (1 - x[k] / L) + q[2] * x[k] / L + Mp[k]
                    d, D = p['przekroj'].odpowiedz(N, M, z[k])
                    eps[:, k] = d
                    v += B.T @ d * p['dx']
                    F += B.T @ D @ B * p['dx']
                FI = np.linalg.inv(F)
                r = p['A'] @ u[p['dof']] - v
                K[np.ix_(p['dof'], p['dof'])] += p['A'].T @ FI @ p['A']
                R[p['dof']] -= p['A'].T @ (q + FI @ r)
                pom[p['id']] = (FI, r, eps)
            w = self.wolne
            du = np.zeros(nd)
            du[w] = np.linalg.solve(K[np.ix_(w, w)], R[w])
            naj = 0
            for p in self.p:
                FI, r, _ = pom[p['id']]
                dq = FI @ (r + p['A'] @ du[p['dof']])
                q0[p['id']] = q0[p['id']] + dq
                naj = max(naj, np.abs(dq).max())
            u += du
            if naj < tol * max(1, max(np.abs(q).max() for q in q0.values())):
                break
        else:
            raise RuntimeError(f'brak zbieżności {naj}')
        wyn = {}
        for p in self.p:
            Np, Mp = cz[p['id']]
            x, L = p['x'], p['L']
            q = q0[p['id']]
            wyn[p['id']] = dict(N=q[0] + Np, M=q[1] * (1 - x / L) + q[2] * x / L + Mp, eps=pom[p['id']][2][0], kappa=pom[p['id']][2][1], q=q)
        return u, wyn, it + 1


def od_cieciwy(p, kappa):
    """Ugięcie względem cięciwy w środkach kawałków: całka z krzywizny razy moment od siły 1 (dodatnie w dół)."""
    x, L, dx = p['x'], p['L'], p['dx']
    m = np.where(x[None, :] < x[:, None], x[None, :] * (L - x[:, None]) / L, x[:, None] * (L - x[None, :]) / L)
    return m @ kappa * dx


def rysy_razem(rama, obciazenia, sprezyste):
    """Rysa raz otwarta zostaje, więc po przesunięciu momentów może ich tylko przybyć."""
    def zety(sily):
        return {p['id']: np.array([p['przekroj'].zeta(p['przekroj'].naprezenie_rysujace(n, m)) for n, m in zip(sily[p['id']]['N'], sily[p['id']]['M'])]) for p in rama.p}

    z = zety(sprezyste)
    for _ in range(8):
        sily = rama.licz(obciazenia, z)[1]
        nowe = {k: np.maximum(z[k], v) for k, v in zety(sily).items()}
        if max(np.abs(nowe[k] - z[k]).max() for k in z) < 1e-3:
            break
        z = nowe
    return sily


def policz(dane):
    wezly = {k: tuple(v) for k, v in dane['wezly'].items()}
    caly = lambda q: Przekroj(q['b'], q['h'], 1e-9, 1e-9, q['c'], dane['fck'], dlugo=False, skurcz=False)
    prety = [dict(id=q['id'], od=q['od'], do=q['do'], przekroj=caly(q)) for q in dane['prety']]
    rama = Rama(wezly, prety, {k: tuple(v) for k, v in dane['podpory'].items()})
    obciazenia = {k: [tuple(o) for o in v] for k, v in dane['obciazenia'].items()}
    sprezyste = rama.licz(obciazenia)[1]
    for p, q in zip(prety, dane['prety']):
        p['przekroj'] = Przekroj(q['b'], q['h'], q['Ad'], q['Ag'], q['c'], dane['fck'])
    sily = rysy_razem(rama, obciazenia, sprezyste)
    return {p['id']: round(1000 * float(np.abs(od_cieciwy(p, sily[p['id']]['kappa'])).max()), 3) for p in prety if p['id'].startswith('Rygiel')}


if __name__ == '__main__':
    wejscie, wyjscie = sys.argv[1:]
    ramy = json.load(open(wejscie))
    json.dump([dict(ziarno=r['ziarno'], ugiecieMm=policz(r)) for r in ramy], open(wyjscie, 'w'), ensure_ascii=False)
