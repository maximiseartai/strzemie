import json
import re
from concurrent.futures import ProcessPoolExecutor
from math import inf, pi, sqrt

import numpy as np

from prety import chi, cm, krytyczne, sily
from stal import DANE, E, FY, G, TU, klasa

PRETOW = 120
ZIARNO = 20270105


def profile():
    tekst = DANE.read_text()
    for seria in ('RK', 'RP', 'RO'):
        for wiersz in re.search(rf'\n  {seria}: `(.*?)`', tekst, re.S).group(1).strip().split('\n'):
            rozmiar, *w = wiersz.split()
            yield seria, f'{seria} {rozmiar}', tuple(map(float, w))


def prostokatna(h, b, t):
    ro, ri = 1.5 * t, t
    ago, agi = (1 - pi / 4) * ro**2, (1 - pi / 4) * ri**2
    srodek, wlasny = (10 - 3 * pi) / (12 - 3 * pi), 1 / 3 - pi / 16 - 1 / (3 * (12 - 3 * pi))

    def os(h, b):
        hgo, hgi = h / 2 - srodek * ro, (h - 2 * t) / 2 - srodek * ri
        inercja = (b * h**3 - (b - 2 * t) * (h - 2 * t) ** 3) / 12 - 4 * (wlasny * ro**4 + ago * hgo**2) + 4 * (wlasny * ri**4 + agi * hgi**2)
        return inercja, (b * h**2 - (b - 2 * t) * (h - 2 * t) ** 2) / 4 - 4 * ago * hgo + 4 * agi * hgi

    (Iy, WplY), (Iz, WplZ) = os(h, b), os(b, h)
    rc = (ro + ri) / 2
    obwod, pole = 2 * (b - t + h - t) - 2 * rc * (4 - pi), (b - t) * (h - t) - rc**2 * (4 - pi)
    K = 2 * pole * t / obwod
    It = t**3 * obwod / 3 + 2 * K * pole
    A = 2 * t * (b + h - 2 * t) - (4 - pi) * (ro**2 - ri**2)
    return {'h': h, 'b': b, 't': t, 'A': A, 'Iy': Iy, 'Iz': Iz, 'WelY': 2 * Iy / h, 'WelZ': 2 * Iz / b, 'WplY': WplY, 'WplZ': WplZ, 'It': It, 'Iw': 0.0, 'Wt': It / (t + K / t), 'AvZ': A * h / (b + h), 'AvY': A * b / (b + h), 'okragla': False}


def okragla(d, t):
    A, I, Wpl = pi * (d**2 - (d - 2 * t) ** 2) / 4, pi * (d**4 - (d - 2 * t) ** 4) / 64, (d**3 - (d - 2 * t) ** 3) / 6
    return {'h': d, 'b': d, 't': t, 'A': A, 'Iy': I, 'Iz': I, 'WelY': 2 * I / d, 'WelZ': 2 * I / d, 'WplY': Wpl, 'WplZ': Wpl, 'It': 2 * I, 'Iw': 0.0, 'Wt': 4 * I / d, 'AvZ': 2 * A / pi, 'AvY': 2 * A / pi, 'okragla': True}


def cechy(seria, w):
    return okragla(*w) if seria == 'RO' else prostokatna(*((w[0], *w) if seria == 'RK' else w))


def klasa_rury(p, fy, N, My, Mz):
    e, t = sqrt(235 / fy), p['t']
    if N <= 0 and not My and not Mz:
        return 1
    if p['okragla']:
        return klasa(p['h'] / t, (50, 70, 90), e**2)
    cw = p['h'] - 3 * t
    a = 1 if Mz or not My else min(1, max(0, 0.5 * (1 + N / (2 * cw * t * fy))))
    psi = 1 if Mz or not My else min(1, 2 * N / (p['A'] * fy) - 1)
    g3 = 42 / (0.67 + 0.33 * psi) if psi > -1 else 62 * (1 - psi) * sqrt(-psi)
    srodnik = klasa(cw / t, (396 / (13 * a - 1), 456 / (13 * a - 1), g3) if a > 0.5 else (36 / a if a else inf, 41.5 / a if a else inf, g3), e)
    return max(srodnik if N > 0 or My or Mz else 1, klasa((p['b'] - 3 * t) / t, (33, 38, 42), e))


def scianki(p, fy):
    e, t = sqrt(235 / fy), p['t']
    if p['okragla']:
        rho = min(1, sqrt(90 * e**2 / (p['h'] / t)))
        return p['A'] * rho, rho
    ro = [1 if (lam := c / t / (28.4 * e * 2)) <= 0.673 else (lam - 0.22) / lam**2 for c in (p['h'] - 3 * t, p['b'] - 3 * t)]
    return p['A'] - 2 * t * ((1 - ro[0]) * (p['h'] - 3 * t) + (1 - ro[1]) * (p['b'] - 3 * t)), min(ro)


def wskazniki(p, fy, kl):
    if kl < 3:
        return p['WplY'], p['WplZ']
    czesc = lambda My, Mz: scianki(p, fy)[1] if kl == 4 and klasa_rury(p, fy, 0, My, Mz) == 4 else 1
    return p['WelY'] * czesc(True, False), p['WelZ'] * czesc(False, True)


def przekroj(p, fy, N, Vz, Vy, My, Mz, T):
    tau = fy / sqrt(3)
    zostaje = 1 - abs(T) / p['Wt'] / tau
    rz, ry = ((2 * abs(V) / Vpl - 1) ** 2 if abs(V) > Vpl / 2 else 0 for V, Vpl in ((Vz, p['AvZ'] * tau * zostaje), (Vy, p['AvY'] * tau * zostaje)))
    kl = klasa_rury(p, fy, -N, bool(My), bool(Mz))
    A = scianki(p, fy)[0] if kl == 4 and N < 0 else p['A']
    n = abs(N) / ((A - rz * p['AvZ'] - ry * p['AvY']) * fy)
    MyRd, MzRd = (W * (1 - rz) * (1 - ry) * fy for W in wskazniki(p, fy, kl))
    if kl > 2:
        return n + abs(My) / MyRd + abs(Mz) / MzRd
    if p['okragla']:
        MN = MyRd * (1 - n**1.7)
        y, z, a = abs(My) / MN, abs(Mz) / MN, 2
    else:
        aw, af = (min(0.5, (p['A'] - 2 * s * p['t']) / p['A']) for s in (p['b'], p['h']))
        y, z = abs(My) / (MyRd * min(1, (1 - n) / (1 - 0.5 * aw))), abs(Mz) / (MzRd * min(1, (1 - n) / (1 - 0.5 * af)))
        a = min(6, 1.66 / (1 - 1.13 * n**2)) if 1.13 * n**2 < 1 else 6
    return max(n, y, z, y**a + z**a)


def pret(d):
    p, fy, L, s = cechy(d['seria'], d['wymiary']), FY[d['gatunek']], 1000 * d['L'], sily(d)
    x = np.linspace(0, L, 4001)
    My, Vz, N, T = s['My'](x), s['Vz'](x), s['N'], 1e6 * abs(d['T'])
    obrot = T / (G * p['It']) * np.where(x < L / 2, x, L - x)
    Mz = np.abs(s['Mz'](x)) + np.abs(obrot * My)
    stacje = sorted({int(round(i * 2000 / 12)) + od for i in range(13) for od in (0, 2000)})
    lacznie = max(przekroj(p, fy, N, Vz[i], s['Vy'], My[i], Mz[i], T) for i in stacje)
    P, Mmax, Mzmax = max(0, -N), float(np.max(np.abs(My[stacje]))), float(np.max(Mz[stacje]))
    kl = klasa_rury(p, fy, P, Mmax > 0, Mzmax > 0)
    (Wy, Wz), NRk = wskazniki(p, fy, kl), (scianki(p, fy)[0] if kl == 4 else p['A']) * fy
    trzyma = [1000 * t for t in d['trzyma']]
    granice = [0, *trzyma, L]
    odcinki = list(zip(granice, granice[1:]))
    najdluzszy = max(b - a for a, b in odcinki)
    Ncry = pi**2 * E * p['Iy'] / L**2
    Ncrz = krytyczne(p, L, lambda t: 0 * t, 0, P, 0, trzyma) * P if P else pi**2 * E * p['Iz'] / najdluzszy**2
    alfa = 0.13 if d['gatunek'] == 'S460' else 0.21
    ly, lz = sqrt(NRk / Ncry), sqrt(NRk / Ncrz)
    ny, nz = P / (chi(ly, alfa) * NRk), P / (chi(lz, alfa) * NRk)
    chiLT = chi(sqrt(Wy * fy / (krytyczne(p, L, s['My'], d['q'], 0, p['h'] / 2 if d['naPasie'] else 0, trzyma) * Mmax)), 0.76) if p['h'] > p['b'] else 1
    my, mz = Mmax / (chiLT * Wy * fy), Mzmax / (Wz * fy)
    szczyty = [float(np.max(np.abs(s['My'](np.linspace(*o, 2001))))) for o in odcinki]
    najwieksze = [o for o, m in zip(odcinki, szczyty) if m >= 0.99 * max(szczyty)]
    Cmy, Cmz = cm(s['My'], 0, L), max(cm(s['Mz'], *o) for o in najwieksze)
    if kl > 2:
        kyy, kzz = Cmy * (1 + 0.6 * min(1, ly) * ny), Cmz * (1 + 0.6 * min(1, lz) * nz)
        kyz, kzy = kzz, 0.8 * kyy
    else:
        kyy, kzz = (C * (1 + min(l - 0.2, 0.8) * u) for C, l, u in ((Cmy, ly, ny), (Cmz, lz, nz)))
        kyz, kzy = 0.6 * kzz, 0.6 * kyy
    return {'klasa': kl, 'przekroj': lacznie, 'NbRd': min(chi(ly, alfa), chi(lz, alfa)) * NRk / 1e3 if P else None, 'chiLT': chiLT, 'interakcja': max(ny + kyy * my + kyz * mz, nz + kzy * my + kzz * mz)}


def wylosuj():
    los, wszystkie = np.random.default_rng(ZIARNO), list(profile())
    for nr in range(PRETOW):
        seria = str(los.choice(['RK', 'RP', 'RO']))
        lista = [q for q in wszystkie if q[0] == seria]
        _, nazwa, wymiary = lista[los.integers(len(lista))]
        gatunek, p = str(los.choice(list(FY))), cechy(seria, wymiary)
        fy, L = FY[gatunek], round(float(los.uniform(10, 40) * wymiary[0] / 1000), 2)
        udzial = lambda: float(los.choice([0, 1, -1]) * los.uniform(0.03, 0.35))
        moment = lambda W: round(udzial() * p[W] * fy / 1e6, 4)
        yield {
            'id': f'R{nr:03}', 'seria': seria, 'profil': nazwa, 'wymiary': wymiary, 'gatunek': gatunek, 'L': L, 'N': round(udzial() * p['A'] * fy / 1e3, 2), 'q': round(float(los.uniform(0.05, 0.35)) * 8 * p['WplY'] * fy / (1000 * L) ** 2, 4),
            'M1': moment('WplY'), 'M2': moment('WplY'), 'Mz1': moment('WplZ'), 'Mz2': moment('WplZ'), 'T': round(udzial() * p['Wt'] * fy / sqrt(3) / 1e6, 5),
            'trzyma': sorted(round(float(s) * L, 3) for s in los.uniform(0.15, 0.85, int(los.integers(0, 3)))), 'naPasie': bool(los.integers(2)), 'metoda': 'ogolna',
        }


def z_wynikiem(d):
    return {**{k: v for k, v in d.items() if k not in ('wymiary', 'seria')}, 'wynik': {k: v if v is None or isinstance(v, int) else round(float(v), 9) for k, v in pret(d).items()}}


if __name__ == '__main__':
    with ProcessPoolExecutor(4) as pula:
        prety = list(pula.map(z_wynikiem, wylosuj()))
    (TU / 'rury.json').write_text(json.dumps({'prety': prety}, ensure_ascii=False, indent=1) + '\n')
    print(len(prety))
