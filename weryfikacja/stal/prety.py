import json
from concurrent.futures import ProcessPoolExecutor
from math import inf, pi, sqrt
from pathlib import Path

import numpy as np
from scipy.linalg import eigh, null_space, solve_banded

from stal import E, FALE, FY, G, TU, cm_lt, klasa, profile, z_wzorow

PRETOW = 160
ZIARNO = 20270104
WYBOCZENIE = {'a0': 0.13, 'a': 0.21, 'b': 0.34, 'c': 0.49, 'd': 0.76}


def cechy(wymiary):
    h, b, tw, tf, r = wymiary
    p = z_wzorow(*wymiary)
    naroze, cwiartka = (4 - pi) * r**2 / 4, r * (10 - 3 * pi) / (12 - 3 * pi)
    Wz = tf * b**2 / 2 + (h - 2 * tf) * tw**2 / 4 + 4 * naroze * (tw / 2 + cwiartka)
    return {**p, 'h': h, 'b': b, 'tw': tw, 'tf': tf, 'r': r, 'WelY': p['Wel'], 'WplY': p['Wpl'], 'WelZ': 2 * p['Iz'] / b, 'WplZ': Wz}


def sily(d):
    L, q = 1000 * d['L'], d['q']
    M1, M2 = d['M1'] * 1e6, d['M2'] * 1e6
    Mz1, Mz2 = d['Mz1'] * 1e6, d['Mz2'] * 1e6
    return {
        'My': lambda x: q * x * (L - x) / 2 + M1 + (M2 - M1) * x / L, 'Vz': lambda x: q * (L / 2 - x) + (M2 - M1) / L,
        'Mz': lambda x: Mz1 + (Mz2 - Mz1) * x / L, 'Vy': (Mz2 - Mz1) / L, 'T': lambda x: 1e6 * d['T'] * np.where(x < L / 2, 1.0, -1.0), 'N': 1e3 * d['N'],
    }


def skrecanie(p, L, T, n=4000):
    x = np.linspace(0, L, n + 1)
    k, dx = sqrt(G * p['It'] / (E * p['Iw'])), L / n
    wPolowie = np.where(np.isclose(x, L / 2), 0.0, T(x))
    pasma = np.zeros((3, n + 1))
    pasma[0, 1:], pasma[2, :-1], pasma[1] = 1, 1, -2 - (k * dx) ** 2
    pasma[0, 1] = pasma[2, -2] = 2
    nachylenie = solve_banded((1, 1), pasma, -wPolowie / (E * p['Iw']) * dx**2)
    obrot = np.concatenate([[0], np.cumsum((nachylenie[1:] + nachylenie[:-1]) / 2 * dx)])
    swobodne = G * p['It'] * nachylenie
    return x, swobodne, T(x) - swobodne, -E * p['Iw'] * np.gradient(nachylenie, dx, edge_order=2), obrot - obrot[-1] * x / L


def krytyczne(p, L, moment, q, N, zg, trzyma):
    x = np.linspace(0, L, 6001)
    w = np.full(x.size, L / (x.size - 1))
    w[1:-1:2] *= 4 / 3
    w[2:-1:2] *= 2 / 3
    w[[0, -1]] /= 3
    k = np.arange(1, FALE + 1) * pi / L
    S, C = np.sin(np.outer(x, k)), np.cos(np.outer(x, k)) * k
    M, Z = moment(x), np.zeros((FALE, FALE))
    K = np.block([[np.diag(E * p['Iz'] * k**4 * L / 2), Z], [Z, np.diag((E * p['Iw'] * k**4 + G * p['It'] * k**2) * L / 2)]])
    sprzezenie = (-S * k**2 * (w * M)[:, None]).T @ S
    osiowe = N * (C * w[:, None]).T @ C
    Kg = np.block([[-osiowe, sprzezenie], [sprzezenie.T, -q * zg * (S * w[:, None]).T @ S - (p['Iy'] + p['Iz']) / p['A'] * osiowe]])
    if trzyma == 'plyta':
        T = np.vstack([-p['h'] / 2 * np.eye(FALE), np.eye(FALE)])
    elif trzyma:
        s, skala = np.sin(np.outer(trzyma, k)), np.r_[np.full(FALE, 1.0), np.full(FALE, 2 / p['h'])]
        T = null_space(np.hstack([s, p['h'] / 2 * s]) * skala) * skala[:, None]
    else:
        T = np.eye(2 * FALE)
    najwieksza = eigh(-(T.T @ Kg @ T), T.T @ K @ T, eigvals_only=True)[-1]
    return 1 / najwieksza if najwieksza > 1e-12 else inf


def chi(lam, alfa, poczatek=0.2, beta=1.0):
    if lam <= poczatek:
        return 1.0
    fi = 0.5 * (1 + alfa * (lam - poczatek) + beta * lam**2)
    return min(1, 1 / (fi + sqrt(fi**2 - beta * lam**2)), 1 / lam**2 if beta < 1 else 1)


def klasa_przekroju(p, fy, N, My, bok):
    eps, c = sqrt(235 / fy), p['h'] - 2 * p['tf'] - 2 * p['r']
    if N <= 0 and not My:
        srodnik = 1
    else:
        a = min(1, max(0, 0.5 * (1 + N / (c * p['tw'] * fy)))) if My else 1
        psi = min(1, 2 * N / (p['A'] * fy) - 1) if My else 1
        g3 = 42 / (0.67 + 0.33 * psi) if psi > -1 else 62 * (1 - psi) * sqrt(-psi)
        srodnik = klasa(c / p['tw'], (396 / (13 * a - 1), 456 / (13 * a - 1), g3) if a > 0.5 else (36 / a if a else inf, 41.5 / a if a else inf, g3), eps)
    pas = 1 if N <= 0 and not My and not bok else klasa((p['b'] - p['tw'] - 2 * p['r']) / 2 / p['tf'], (9, 10, 14), eps)
    return max(srodnik, pas)


def pole(p, fy):
    eps, c = sqrt(235 / fy), p['h'] - 2 * p['tf'] - 2 * p['r']
    lw = c / p['tw'] / (28.4 * eps * 2)
    lf = (p['b'] - p['tw'] - 2 * p['r']) / 2 / p['tf'] / (28.4 * eps * sqrt(0.43))
    rw = 1 if lw <= 0.673 else min(1, (lw - 0.22) / lw**2)
    rf = 1 if lf <= 0.748 else min(1, (lf - 0.188) / lf**2)
    return p['A'] - (1 - rw) * c * p['tw'] - 4 * (1 - rf) * (p['b'] - p['tw'] - 2 * p['r']) / 2 * p['tf']


def przekroj(p, fy, N, Vz, Vy, My, Mz, Tt, Tw, B):
    tau, hw = fy / sqrt(3), p['h'] - 2 * p['tf']
    Av = max(p['A'] - 2 * p['b'] * p['tf'] + (p['tw'] + 2 * p['r']) * p['tf'], 1.2 * hw * p['tw'])
    tt, tw = abs(Tt) * p['tf'] / p['It'], abs(Tw) * p['b'] ** 2 * (p['h'] - p['tf']) / (16 * p['Iw'])
    Vplz = Av * tau * sqrt(1 - abs(Tt) * p['tw'] / p['It'] / (1.25 * tau))
    Vply = (p['A'] - hw * p['tw']) * tau * (sqrt(1 - tt / (1.25 * tau)) - tw / tau)
    rz, ry = ((2 * abs(V) / Vpl - 1) ** 2 if abs(V) > Vpl / 2 else 0 for V, Vpl in ((Vz, Vplz), (Vy, Vply)))
    kl = klasa_przekroju(p, fy, -N, bool(My), bool(Mz) or bool(B))
    A = pole(p, fy) if kl == 4 and N < 0 else p['A']
    n = abs(N) / ((A - rz * Av - ry * 2 * p['b'] * p['tf']) * fy)
    MyRd = min(p['WelY'] if kl > 2 else p['WplY'], p['WplY'] - rz * (hw * p['tw']) ** 2 / (4 * p['tw'])) * (1 - ry) * fy
    MzRd = (p['WelZ'] if kl > 2 else p['WplZ']) * (1 - ry) * fy
    if kl > 2:
        return n + abs(My) / MyRd + abs(Mz) / MzRd + abs(B) / (p['h'] - p['tf']) / (p['tf'] * p['b'] ** 2 / 6) / fy / (1 - ry)
    a = min(0.5, (p['A'] - 2 * p['b'] * p['tf']) / p['A'])
    MN = MyRd * min(1, (1 - n) / (1 - 0.5 * a))
    MNz = MzRd if n <= a else MzRd * (1 - ((n - a) / (1 - a)) ** 2)
    y, z = abs(My) / MN, (abs(Mz) + 2 * abs(B) / (p['h'] - p['tf'])) / MNz
    return max(n, y, z, y**2 + z ** max(1, 5 * n))


def cm(moment, a, b):
    m1, m2 = moment(a), moment(b)
    glowny, drugi = (m1, m2) if abs(m1) >= abs(m2) else (m2, m1)
    psi = drugi / glowny if glowny else 1
    x = np.linspace(a, b, 2001)
    w = moment(x)
    szczyt = np.nonzero((w[1:-1] - w[:-2]) * (w[2:] - w[1:-1]) < 0)[0] + 1

    def dla(s):
        if abs(s) <= abs(glowny):
            alfa = s / glowny if glowny else 1
            return max(0.4, 0.2 + 0.8 * alfa if alfa >= 0 else 0.1 * (1 if psi >= 0 else 1 - psi) - 0.8 * alfa)
        alfa = glowny / s
        return 0.95 + 0.05 * alfa * (1 if alfa >= 0 or psi >= 0 else 1 + 2 * psi)

    return max(dla(s) for s in [moment((a + b) / 2), *w[szczyt]])


def pret(d):
    p, fy, L, s = cechy(d['wymiary']), FY[d['gatunek']], 1000 * d['L'], sily(d)
    x, Tt, Tw, B, obrot = skrecanie(p, L, s['T'])
    My, Vz = s['My'](x), s['Vz'](x)
    Mz = np.abs(s['Mz'](x)) + np.abs(obrot * My)
    N = s['N']
    miejsca = sorted({0, *range(0, x.size, 20), x.size // 2 - 1, x.size - 1})
    wynik = {'bimoment': float(np.max(np.abs(B)) / 1e9), 'przekroj': max(przekroj(p, fy, N, Vz[i], s['Vy'], My[i], Mz[i], Tt[i], Tw[i], B[i]) for i in miejsca)}
    P, Mmax, Mzmax, Bmax = max(0, -N), float(np.max(np.abs(My))), float(np.max(Mz)), float(np.max(np.abs(B)))
    kl = klasa_przekroju(p, fy, P, Mmax > 0, Mzmax > 0 or Bmax > 0)
    W, Wz = (p['WelY'], p['WelZ']) if kl > 2 else (p['WplY'], p['WplZ'])
    NRk, MyRk, MzRk = (pole(p, fy) if kl == 4 else p['A']) * fy, W * fy, Wz * fy
    trzyma = 'plyta' if d['trzyma'] == 'plyta' else [1000 * t for t in d['trzyma']]
    zg = p['h'] / 2 if d['naPasie'] else 0
    granice = [0, *trzyma, L] if trzyma != 'plyta' else [0, L]
    odcinki = list(zip(granice, granice[1:]))
    szczyty = [float(np.max(np.abs(s['My'](np.linspace(*o, 2001))))) for o in odcinki]
    najwieksze = [o for o, m in zip(odcinki, szczyty) if m >= 0.99 * max(szczyty)]
    alfaM = krytyczne(p, L, s['My'], d['q'], 0, zg, trzyma)
    Ncry = pi**2 * E * p['Iy'] / L**2
    Ncrz = krytyczne(p, L, lambda t: 0 * t, 0, P, 0, trzyma) * P if P else inf
    s460, smukly = d['gatunek'] == 'S460', p['h'] / p['b'] > 1.2
    ay, az = (WYBOCZENIE[k] for k in (('a0' if s460 else 'a', 'a0' if s460 else 'b') if smukly else ('a' if s460 else 'b', 'a' if s460 else 'c')))
    ly, lz = sqrt(NRk / Ncry), sqrt(NRk / (Ncrz if P else pi**2 * E * p['Iz'] / max(b - a for a, b in odcinki) ** 2))
    chiy, chiz = chi(ly, ay), chi(lz, az)
    Cmy, Cmz, CmLT = cm(s['My'], 0, L), max(cm(s['Mz'], *o) for o in najwieksze), max(cm(s['My'], *o) for o in najwieksze)
    lLT = sqrt(MyRk / (alfaM * Mmax))
    if d['metoda'] == 'ogolna':
        chiLT = chi(lLT, 0.21 if p['h'] / p['b'] <= 2 else 0.34)
    else:
        kc = sqrt(CmLT)
        chiLT = min(1, chi(lLT, 0.34 if p['h'] / p['b'] <= 2 else 0.49, 0.4, 0.75) / min(1, 1 - 0.5 * (1 - kc) * (1 - 2 * (lLT - 0.8) ** 2)))
    ny, nz, my, mz = P / (chiy * NRk), P / (chiz * NRk), Mmax / (chiLT * MyRk), Mzmax / MzRk
    if kl > 2:
        kyy, kzz = Cmy * (1 + 0.6 * min(1, ly) * ny), Cmz * (1 + 0.6 * min(1, lz) * nz)
        kyz, kzy = kzz, 1 - 0.05 * min(1, lz) * nz / (CmLT - 0.25)
    else:
        kyy, kzz = Cmy * (1 + min(ly - 0.2, 0.8) * ny), Cmz * (1 + min(2 * lz - 0.6, 1.4) * nz)
        kyz, kzy = 0.6 * kzz, 1 - 0.1 * min(1, lz) * nz / (CmLT - 0.25)
        kzy = min(0.6 + lz, kzy) if lz < 0.4 else kzy
    BRd = p['tf'] * p['b'] ** 2 / (6 if kl > 2 else 4) * (p['h'] - p['tf']) * fy
    spaczenie = max(0, 0.7 - 0.2 * Bmax / BRd) * max(0, 1 - mz) / (1 - min(0.99, 1 / alfaM)) * Bmax / BRd
    return {**wynik, 'klasa': kl, 'Ncrz': Ncrz / 1e3 if P else None, 'NbRd': min(chiy, chiz) * NRk / 1e3 if P else None, 'Mcr': alfaM * Mmax / 1e6, 'chiLT': chiLT, 'interakcja': max(ny + kyy * my + kyz * mz, nz + kzy * my + kzz * mz) + spaczenie}


def wylosuj():
    los, lista = np.random.default_rng(ZIARNO), list(profile())
    for nr in range(PRETOW):
        nazwa, wymiary = lista[los.integers(len(lista))]
        gatunek, p = str(los.choice(list(FY))), cechy(wymiary)
        fy, L = FY[gatunek], round(float(los.uniform(10, 30) * wymiary[0] / 1000), 2)
        udzial = lambda: float(los.choice([0, 1, -1]) * los.uniform(0.03, 0.3))
        ile = int(los.integers(0, 4))
        yield {
            'id': f'P{nr:03}', 'profil': nazwa, 'wymiary': wymiary, 'gatunek': gatunek, 'L': L, 'N': round(udzial() * p['A'] * fy / 1e3, 2), 'q': round(float(los.uniform(0.05, 0.35)) * 8 * p['WplY'] * fy / (1000 * L) ** 2, 3),
            'M1': round(udzial() * p['WplY'] * fy / 1e6, 3), 'M2': round(udzial() * p['WplY'] * fy / 1e6, 3), 'Mz1': round(udzial() * p['WplZ'] * fy / 1e6, 3), 'Mz2': round(udzial() * p['WplZ'] * fy / 1e6, 3),
            'T': round(udzial() * p['It'] / p['tf'] * fy / 1e6, 5), 'trzyma': 'plyta' if ile == 3 else sorted(round(float(s) * L, 3) for s in los.uniform(0.15, 0.85, ile)), 'naPasie': bool(los.integers(2)), 'metoda': str(los.choice(['walcowane', 'ogolna'])),
        }


def z_wynikiem(d):
    return {**{k: v for k, v in d.items() if k != 'wymiary'}, 'wynik': {k: v if v is None or isinstance(v, int) else round(float(v), 9) if v < 1e12 else None for k, v in pret(d).items()}}


if __name__ == '__main__':
    assert abs(cm(lambda x: 5 * x * (1000 - x), 200, 500) - cm_lt(10, 1000, 200, 500)) < 1e-9
    with ProcessPoolExecutor(4) as pula:
        prety = list(pula.map(z_wynikiem, wylosuj()))
    Path(TU / 'prety.json').write_text(json.dumps({'prety': prety}, ensure_ascii=False, indent=1) + '\n')
