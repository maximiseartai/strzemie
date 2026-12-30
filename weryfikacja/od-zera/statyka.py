"""Statyka belki i kombinacje PN-EN 1990. m, kN, kNm. M > 0 rozciąga dół, V = dM/dx, obciążenie dodatnie w dół."""
from __future__ import annotations

import numpy as np

PSI = {'A': (.7, .5, .3), 'B': (.7, .5, .3), 'C': (.7, .7, .6), 'D': (.7, .7, .6), 'E': (1, .9, .8), 'F': (.7, .7, .6),
       'Gp': (.7, .5, .3), 'H': (0, 0, 0), 'snieg': (.5, .2, 0), 'sniegGory': (.7, .5, .2), 'wiatr': (.6, .2, 0), 'temperatura': (.6, .5, 0)}


UZYTKOWE = {'A', 'B', 'C', 'D', 'E', 'F', 'Gp', 'H'}


class Statyka:
    """Metoda przemieszczeń: węzły w podporach i końcach obciążeń, więc wynik jest dokładny."""

    def __init__(self, L, podpory, EI=1.0e5):
        self.L, self.podpory, self.EI = L, podpory, EI

    def licz(self, sily=(), liniowe=(), momenty=(), x=(), osiadania=None, kappa0=0.0):
        """sily (x, P), liniowe (x1, x2, q1, q2), momenty (x, M0). Zwraca M, V w punktach (x, strona), reakcje i momenty utwierdzenia."""
        w = sorted({0.0, self.L, *(p['x'] for p in self.podpory), *(s[0] for s in sily), *(m[0] for m in momenty),
                    *(l[0] for l in liniowe), *(l[1] for l in liniowe)})
        w = [a for i, a in enumerate(w) if i == 0 or a - w[i - 1] > 1e-9]
        nr = lambda a: int(np.argmin([abs(a - b) for b in w]))
        n = len(w)
        K, F = np.zeros((2 * n, 2 * n)), np.zeros(2 * n)
        elem = []
        for i in range(n - 1):
            a, l = w[i], w[i + 1] - w[i]
            k = self.EI / l ** 3 * np.array([[12, 6 * l, -12, 6 * l], [6 * l, 4 * l * l, -6 * l, 2 * l * l],
                                             [-12, -6 * l, 12, -6 * l], [6 * l, 2 * l * l, -6 * l, 4 * l * l]])
            qa = qb = 0.0
            for x1, x2, q1, q2 in liniowe:
                if x1 - 1e-9 <= a and a + l <= x2 + 1e-9:
                    f = lambda s: q1 + (q2 - q1) * (s - x1) / (x2 - x1)
                    qa += f(a)
                    qb += f(a + l)
            feq = -l * np.array([(7 * qa + 3 * qb) / 20, l * (3 * qa + 2 * qb) / 60, (3 * qa + 7 * qb) / 20, -l * (2 * qa + 3 * qb) / 60])
            m0 = self.EI * kappa0                                            # wymuszona krzywizna (temperatura)
            feq = feq + np.array([0, -m0, 0, m0])
            ix = [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3]
            K[np.ix_(ix, ix)] += k
            F[ix] += feq
            elem.append((a, l, k, feq, qa, qb, ix))
        for a, P in sily:
            F[2 * nr(a)] -= P
        for a, M in momenty:
            F[2 * nr(a) + 1] -= M
        stale, wart = [], []
        for j, p in enumerate(self.podpory):
            i = nr(p['x'])
            stale.append(2 * i)
            wart.append(-(osiadania[j] if osiadania else 0.0))
            if p['rodzaj'] == 'utwierdzenie':
                stale.append(2 * i + 1)
                wart.append(0.0)
        wolne = [i for i in range(2 * n) if i not in stale]
        u = np.zeros(2 * n)
        u[stale] = wart
        u[wolne] = np.linalg.solve(K[np.ix_(wolne, wolne)], F[wolne] - K[np.ix_(wolne, stale)] @ np.array(wart))
        R = K @ u - F
        M, V = [], []
        for xx, strona in x:
            kand = [e for e in elem if e[0] - 1e-9 <= xx <= e[0] + e[1] + 1e-9]
            a, l, k, feq, qa, qb, ix = kand[-1] if strona == 'P' and len(kand) > 1 else kand[0]
            f = k @ u[ix] - feq
            s = xx - a
            V.append(f[0] - qa * s - (qb - qa) * s * s / (2 * l))
            M.append(-f[1] + f[0] * s - qa * s * s / 2 - (qb - qa) * s ** 3 / (6 * l))
        reakcje = [(R[2 * nr(p['x'])], R[2 * nr(p['x']) + 1] if p['rodzaj'] == 'utwierdzenie' else 0.0) for p in self.podpory]
        return np.array(M), np.array(V), np.array([r[0] for r in reakcje]), np.array([r[1] for r in reakcje])


def strony(x):
    """Stacje silnika: podwojona = lewa i prawa strona skoku."""
    r = []
    for i, a in enumerate(x):
        if i + 1 < len(x) and abs(x[i + 1] - a) < 1e-12:
            r.append((a, 'L'))
        elif i and abs(x[i - 1] - a) < 1e-12:
            r.append((a, 'P'))
        else:
            r.append((a, 'P' if i == 0 else 'L'))
    return r


def pole_przekroju(p):
    k = p['ksztalt']
    if k == 'prostokat':
        return p['b'] * p['h']
    if k == 'teowy':
        return p['bw'] * p['h'] + (p['bf'] - p['bw']) * p['hf']
    raise ValueError(k)


class Kombinacje:
    """Skutki G i każdego przęsła każdego oddziaływania zmiennego osobno, potem 6.10a i 6.10b po stacjach."""

    def __init__(self, projekt, x, osobno=False):
        """`osobno` = każde obciążenie zmienne może zniknąć samo i wszystkie użytkowe A do H są jednym oddziaływaniem (ostrzej niż norma)."""
        self.p, self.osobno = projekt, osobno
        b = projekt['belka']
        self.L = b['dlugosc']
        self.podpory = sorted(b['podpory'], key=lambda s: s['x'])
        self.x = strony(x)
        self.st = Statyka(self.L, self.podpory)
        self.G, self.Q = {}, {}
        if projekt['ciezarWlasny']:
            g = pole_przekroju(projekt['przekroj']) * 1e-6 * projekt['materialy']['ciezar']
            self._dodaj(self.G, 'G', liniowe=[(0, self.L, g, g)])
        gr = [0, *[s['x'] for s in self.podpory], self.L]
        self.przesla = [(a, c) for a, c in zip(gr, gr[1:]) if c - a > 1e-9]
        for o in projekt['obciazenia']:
            for i, (a, c) in enumerate(self.przesla):
                kaw = self._kawalek(o, a, c, i == len(self.przesla) - 1)
                if not kaw:
                    continue
                if o['dzialanie'] == 'G':
                    self._dodaj(self.G, o['id'] if osobno else 'G', **kaw)
                else:
                    self._dodaj(self.Q, (o['dzialanie'], (i, o['id']) if osobno else i), **kaw)

    @staticmethod
    def _kawalek(o, a, c, ostatnie):
        if o['rodzaj'] == 'sila':
            if a <= o['x'] < c or (ostatnie and o['x'] == c):
                return dict(sily=[(o['x'], o['P'])], skret=[(o['x'], o['P'] * o['mimosrod'] / 1000)])
        elif o['rodzaj'] == 'moment':
            if a <= o['x'] < c or (ostatnie and o['x'] == c):
                return dict(momenty=[(o['x'], o['M'])])
        elif o['rodzaj'] == 'liniowe':
            x1, x2 = max(a, o['x1']), min(c, o['x2'])
            if x2 - x1 > 1e-9:
                f = lambda s: o['q1'] + (o['q2'] - o['q1']) * (s - o['x1']) / (o['x2'] - o['x1'])
                e = o['mimosrod'] / 1000
                return dict(liniowe=[(x1, x2, f(x1), f(x2))], skretlin=[(x1, x2, f(x1) * e, f(x2) * e)])
        else:
            raise ValueError(o['rodzaj'])
        return None

    def _dodaj(self, gdzie, klucz, sily=(), liniowe=(), momenty=(), skret=(), skretlin=()):
        M, V, R, Mu = self.st.licz(sily, liniowe, momenty, self.x)
        T = self._skrecanie(skret, skretlin)
        d = gdzie.setdefault(klucz, {'M': 0 * M, 'V': 0 * V, 'T': 0 * T, 'R': 0 * R, 'Mu': 0 * Mu})
        for k, v in dict(M=M, V=V, T=T, R=R, Mu=Mu).items():
            d[k] = d[k] + v

    def _skrecanie(self, skret, lin):
        """GIt stałe: kąt liniowy między węzłami. Rozwiązane siatką 1D (pręt skręcany = pręt rozciągany)."""
        if not any(t for _, t in skret) and not any(a or b for *_, a, b in lin):
            return np.zeros(len(self.x))
        w = sorted({0.0, self.L, *(p['x'] for p in self.podpory), *(s for s, _ in skret), *(s for l in lin for s in l[:2])})
        n = len(w)
        K, F = np.zeros((n, n)), np.zeros(n)
        q = []
        for i in range(n - 1):
            l = w[i + 1] - w[i]
            K[i:i + 2, i:i + 2] += np.array([[1, -1], [-1, 1]]) / l
            a = b = 0.0
            for x1, x2, t1, t2 in lin:
                if x1 - 1e-9 <= w[i] and w[i + 1] <= x2 + 1e-9:
                    f = lambda s: t1 + (t2 - t1) * (s - x1) / (x2 - x1)
                    a += f(w[i])
                    b += f(w[i + 1])
            q.append((a, b))
            F[i] += l * (2 * a + b) / 6
            F[i + 1] += l * (a + 2 * b) / 6
        for s, t in skret:
            F[w.index(s)] += t
        st = [w.index(p['x']) for p in self.podpory if p['blokujeSkrecanie']]
        wolne = [i for i in range(n) if i not in st]
        u = np.zeros(n)
        if wolne:
            u[wolne] = np.linalg.solve(K[np.ix_(wolne, wolne)], F[wolne])
        T = []
        for xx, s in self.x:
            kand = [i for i in range(n - 1) if w[i] - 1e-9 <= xx <= w[i + 1] + 1e-9]
            i = kand[-1] if s == 'P' and len(kand) > 1 else kand[0]
            l, (a, b), r = w[i + 1] - w[i], q[i], xx - w[i]
            T0 = (u[i + 1] - u[i]) / l + l * (2 * a + b) / 6                 # siła w prawo od węzła i
            T.append(T0 - a * r - (b - a) * r * r / (2 * l))
        return np.array(T)

    def obwiednia(self, co, znak, gsup=1.35, ginf=1.0, gq=1.5, ksi=0.85, psi0=True, regula='ab', rodzaj='sgn'):
        """Najgorsza wartość: znak +1 największa, −1 najmniejsza."""
        G = sum((v[co] for v in self.G.values()), 0.0)
        zero = 0 * np.asarray(next(iter([*self.G.values(), *self.Q.values()]))[co]) if (self.G or self.Q) else 0.0
        kat = sorted({k for k, _ in self.Q})
        uz = [k for k in kat if k in UZYTKOWE]
        gr = [[k] for k in kat if k not in uz] + ([uz] if uz else []) if self.osobno else [[k] for k in kat]
        S = {}
        for k in kat:                                                        # szachownica: tylko przęsła, które szkodzą
            cz = [v[co] for (kk, _), v in self.Q.items() if kk == k]
            S[k] = sum(np.maximum(znak * c, 0) for c in cz)
            if not self.p['parametry']['szachownica']:
                S[k] = np.maximum(znak * sum(cz), 0)
        zG = znak * (G + zero)
        if rodzaj == 'quasi':
            return znak * (zG + sum(PSI[k][2] * S[k] for k in kat) + zero)
        if rodzaj == 'char':
            wyn = [zG + zero] + [zG + sum(S[k] * (1 if k in g else PSI[k][0]) for k in kat) for g in gr]
            return znak * np.max(wyn, axis=0)
        duze = sum((np.maximum(znak * v[co], 0) for v in self.G.values()), 0.0)              # jedno źródło G ma jeden γ (tabl. A1.2(B), uw. 3)
        male = sum((np.minimum(znak * v[co], 0) for v in self.G.values()), 0.0)
        g = lambda gs: duze * gs + male * ginf
        wyn = []
        if regula == '6.10':
            wyn += [g(gsup)] + [g(gsup) + gq * sum(S[k] * (1 if k in v else PSI[k][0]) for k in kat) for v in gr]
        else:
            wyn.append(g(gsup) + gq * sum(PSI[k][0] * S[k] for k in kat))                                            # (6.10a)
            wyn += [g(ksi * gsup) + gq * sum(S[k] * (1 if k in v else PSI[k][0]) for k in kat) for v in gr]         # (6.10b)
        return znak * np.max(wyn, axis=0)
