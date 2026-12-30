"""Rama przestrzenna metodą przemieszczeń, w czystym Pythonie. Udaje solver obcego programu, więc nie ma nic wspólnego z silnikiem Strzemienia.

Osie jak w Robocie: Z w górę, x wzdłuż pręta, prawoskrętnie. Jednostki dowolne, byle spójne. Siły w przekroju to działanie lewej części na
prawą, dlatego na początku pręta mają zwroty zgodne z osiami: N dodatnie ściska, a My dodatnie rozciąga dół.
"""
import math

GAUSS = ((-math.sqrt(0.6), 5 / 9), (0.0, 8 / 9), (math.sqrt(0.6), 5 / 9))


def macierz(n, m):
    return [[0.0] * m for _ in range(n)]


def rozwiaz(A, B):
    """Eliminacja Gaussa dla macierzy symetrycznej i nieujemnej. B ma wiele prawych stron. Kierunek, którego nic nie trzyma, na przykład
    obrót węzła między samymi przegubami, dostaje ruch zero, o ile nic go nie obciąża."""
    n, m = len(A), len(B[0])
    M = [list(A[i]) + list(B[i]) for i in range(n)]
    wolne = set()
    for k in range(n):
        if M[k][k] <= 1e-10 * A[k][k]:
            if any(abs(v) > 1e-6 * max(1.0, *(abs(B[i][c]) for i in range(n) for c in range(m))) for v in M[k][n:]):
                raise ValueError("Układ nie stoi.")
            wolne.add(k)
            continue
        wk = M[k]
        for i in range(k + 1, n):
            wi = M[i]
            f = wi[k] / wk[k]
            if f:
                for j in range(k, n + m):
                    wi[j] -= f * wk[j]
    X = [[0.0] * m for _ in range(n)]
    for i in reversed(range(n)):
        if i not in wolne:
            for c in range(m):
                X[i][c] = (M[i][n + c] - sum(M[i][j] * X[j][c] for j in range(i + 1, n))) / M[i][i]
    return X


def sztywnosc(E, G, A, Ix, Iy, Iz, L):
    k = macierz(12, 12)
    for i, j, v in ((0, 6, E * A / L), (3, 9, G * Ix / L)):
        k[i][i] = k[j][j] = v
        k[i][j] = k[j][i] = -v
    # Zginanie w płaszczyźnie x-y (uy, rz) i x-z (uz, ry). W drugiej dodatni obrót ry opuszcza koniec pręta.
    for I, u, r, z in ((Iz, 1, 5, 1), (Iy, 2, 4, -1)):
        a, b, c, d = 12 * E * I / L ** 3, z * 6 * E * I / L ** 2, 4 * E * I / L, 2 * E * I / L
        d1, r1, d2, r2 = u, r, u + 6, r + 6
        for i, j, v in ((d1, d1, a), (d2, d2, a), (d1, d2, -a), (d1, r1, b), (d1, r2, b), (d2, r1, -b), (d2, r2, -b), (r1, r1, c), (r2, r2, c), (r1, r2, d)):
            k[i][j] = k[j][i] = v
    return k


def ksztalty(x, L):
    """Hermite: ugięcie od [w1, w1', w2, w2'] i jego pochodna."""
    s = x / L
    return ((1 - 3 * s ** 2 + 2 * s ** 3, x * (1 - s) ** 2, 3 * s ** 2 - 2 * s ** 3, x * (s ** 2 - s)),
            ((6 * s ** 2 - 6 * s) / L, 1 - 4 * s + 3 * s ** 2, (6 * s - 6 * s ** 2) / L, 3 * s ** 2 - 2 * s))


def na_wezly(L, x, f):
    """Siły węzłowe równoważne sześciu składowym (siły, momenty) skupionym w x."""
    N, dN = ksztalty(x, L)
    s = x / L
    p = [0.0] * 12
    p[0], p[6] = f[0] * (1 - s), f[0] * s
    p[3], p[9] = f[3] * (1 - s), f[3] * s
    for sila, moment, u, r, z in ((f[1], f[5], 1, 5, 1), (f[2], f[4], 2, 4, -1)):
        for i, (gdzie, znak) in enumerate(((u, 1), (r, z), (u + 6, 1), (r + 6, z))):
            p[gdzie] += znak * (N[i] * sila + dN[i] * z * moment)
    return p


class Pret:
    def __init__(self, nr, a, b, osie, L, cechy, wolne, sprezyny, alfa):
        self.nr, self.a, self.b, self.osie, self.L, self.alfa = nr, a, b, osie, L, alfa
        self.EA = cechy[0] * cechy[2]
        self.k = sztywnosc(*cechy, L)
        self.polaczenia = [(i, sprezyny[i]) for i in range(12) if wolne[i]]
        # Na przypadek: [(x, siły i momenty)], [(x1, x2, wartości na początku i na końcu)] i ogrzanie osi, wszystko w osiach pręta.
        self.skupione, self.ciagle, self.dT = {}, {}, {}

    def obciazenie(self, c):
        """Siły węzłowe od obciążeń, gdy oba końce są sztywno połączone."""
        p = [0.0] * 12
        for x, f in self.skupione.get(c, ()):
            p = [a + b for a, b in zip(p, na_wezly(self.L, x, f))]
        for x1, x2, f1, f2 in self.ciagle.get(c, ()):
            h = (x2 - x1) / 2
            for g, w in GAUSS:
                t = (1 + g) / 2
                f = [w * h * (a + (b - a) * t) for a, b in zip(f1, f2)]
                p = [a + b for a, b in zip(p, na_wezly(self.L, x1 + 2 * h * t, f))]
        N = self.EA * self.alfa * self.dT.get(c, 0.0)
        p[0] -= N
        p[6] += N
        return p

    def zwolnij(self, prawe):
        """Końce wolne i sprężyste znikają: ich ruch wynika z reszty. Oddaje macierz i siły widziane przez węzły."""
        k = [list(w) for w in self.k]
        P = [list(p) for p in prawe]
        for i, s in self.polaczenia:
            # Pręt i sprężyna połączone szeregowo. s = 0 to przegub.
            d = k[i][i] + s
            if d < 1e-9 * self.k[i][i]:
                continue  # Drugi koniec już puścił ten ruch, więc nie ma czego zwalniać.
            wiersz = list(k[i])
            for p in P:
                q = p[i]
                for a in range(12):
                    p[a] = p[a] - k[a][i] * q / d if a != i else q * s / d
            for a in range(12):
                for b in range(12):
                    if a == i or b == i:
                        continue
                    k[a][b] -= wiersz[a] * wiersz[b] / d
            for a in range(12):
                k[i][a] = k[a][i] = wiersz[a] * s / d
            k[i][i] = wiersz[i] * s / d
        return k, P


class Rama:
    """wezly: {nr: (x, y, z)}. nieruchome: które z sześciu ruchów nie istnieją, bo układ jest płaski."""

    def __init__(self, wezly, nieruchome=()):
        self.wezly, self.nieruchome = wezly, set(nieruchome)
        self.podpory, self.prety, self.sily, self.ruchy = {}, {}, {}, {}

    def podpora(self, w, stale, sprezyny):
        self.podpory[w] = (stale, sprezyny)

    def pret(self, nr, a, b, z, cechy, wolne=(False,) * 12, sprezyny=(0.0,) * 12, alfa=0.0):
        """z to kierunek góry przekroju w osiach układu."""
        d = [q - p for p, q in zip(self.wezly[a], self.wezly[b])]
        L = math.sqrt(sum(v * v for v in d))
        x = [v / L for v in d]
        rzut = sum(p * q for p, q in zip(x, z))
        z = [q - rzut * p for p, q in zip(x, z)]
        dl = math.sqrt(sum(v * v for v in z))
        z = [v / dl for v in z]
        y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
        self.prety[nr] = Pret(nr, a, b, (x, y, z), L, cechy, wolne, sprezyny, alfa)
        return self.prety[nr]

    def licz(self, przypadki):
        numer = {w: 6 * i for i, w in enumerate(self.wezly)}
        n = 6 * len(self.wezly)
        K, F = macierz(n, n), macierz(n, len(przypadki))
        gotowe = {}
        for p in self.prety.values():
            k, prawe = p.zwolnij([p.obciazenie(c) for c in przypadki])
            gdzie = [numer[p.a] + i for i in range(6)] + [numer[p.b] + i for i in range(6)]
            T = macierz(12, 12)
            for blok in range(4):
                for i in range(3):
                    T[3 * blok + i][3 * blok:3 * blok + 3] = p.osie[i]
            kT = [[sum(k[i][m] * T[m][j] for m in range(12)) for j in range(12)] for i in range(12)]
            for i in range(12):
                for j in range(12):
                    K[gdzie[i]][gdzie[j]] += sum(T[m][i] * kT[m][j] for m in range(12))
                for c, q in enumerate(prawe):
                    F[gdzie[i]][c] += sum(T[m][i] * q[m] for m in range(12))
            gotowe[p.nr] = (kT, prawe, gdzie)
        for (w, c), f in self.sily.items():
            for i in range(6):
                F[numer[w] + i][przypadki.index(c)] += f[i]
        skala = max(K[i][i] for i in range(n))
        for w, (stale, sprezyny) in self.podpory.items():
            for i in range(6):
                K[numer[w] + i][numer[w] + i] += sprezyny[i]
        for w in self.wezly:
            stale = self.podpory.get(w, ((False,) * 6, None))[0]
            for i in range(6):
                k = numer[w] + i
                if stale[i] or i in self.nieruchome or max(abs(v) for v in K[k]) < 1e-12 * skala:
                    ruch = [self.ruchy.get((w, c), (0.0,) * 6)[i] for c in przypadki]
                    for a in range(n):
                        for c, r in enumerate(ruch):
                            F[a][c] -= K[a][k] * r
                        K[a][k] = K[k][a] = 0.0
                    K[k][k] = 1.0
                    F[k] = ruch
        u = rozwiaz(K, F)
        self.konce = {}
        for nr, (kT, prawe, gdzie) in gotowe.items():
            for c, nazwa in enumerate(przypadki):
                self.konce[nr, nazwa] = [sum(kT[i][j] * u[gdzie[j]][c] for j in range(12)) - prawe[c][i] for i in range(6)]

    def w_przekroju(self, nr, c, x):
        """[Fx, Fy, Fz, Mx, My, Mz] tuż za miejscem x, a na końcu pręta tuż przed nim."""
        p = self.prety[nr]
        f = list(self.konce[nr, c])
        f[4] += x * f[2]
        f[5] -= x * f[1]
        dodaj = lambda s, q, m: [f[0] + q[0], f[1] + q[1], f[2] + q[2], f[3] + m[0], f[4] + m[1] + (x - s) * q[2], f[5] + m[2] - (x - s) * q[1]]
        for s, q in p.skupione.get(c, ()):
            if s < x or (s <= x < p.L):
                f = dodaj(s, q[:3], q[3:])
        for x1, x2, f1, f2 in p.ciagle.get(c, ()):
            k = min(x2, x)
            if k <= x1:
                continue
            h = (k - x1) / 2
            for g, w in GAUSS:
                s = x1 + h * (1 + g)
                q = [w * h * (a + (b - a) * (s - x1) / (x2 - x1)) for a, b in zip(f1, f2)]
                f = dodaj(s, q[:3], q[3:])
        return f
