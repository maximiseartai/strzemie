"""Drugi rząd w pionie: metoda ogólna 5.8.6 (własna, krzywizna w środku × L²/π²), nominalna krzywizna 5.8.8, nominalna sztywność 5.8.7."""
import json
import subprocess
import sys
from math import pi, sqrt

import numpy as np

from belki import *
from norma import *

nr = int(sys.argv[1])
PRZ = [(6.0, 300, 500, 100, 20), (6.0, 300, 500, 300, 20), (6.0, 300, 500, 600, 15), (8.0, 300, 500, 300, 10), (8.0, 300, 400, 200, 6),
       (8.0, 300, 400, 400, 4), (10.0, 300, 500, 400, 5), (10.0, 400, 500, 600, 8)]
Z = []
for i, (L, b, h, N, g) in enumerate(PRZ[nr::4]):
    p = projekt(L, [podpora('A', 0), podpora('B', L)], {'ksztalt': 'prostokat', 'b': b, 'h': h}, [prety('d', 'dol', 4, 20, L), prety('g', 'gora', 4, 16, L)],
                [strzemie('s', 0, L, 8, 150)], [liniowe('g', g, L), sila('N', N, L, kat=0, pochylenie=-90)], belka={'stezonaZBoku': True})
    c = Beton(30)
    s = moj_przekroj(p)
    fyd = 500 / 1.15
    phi = pelzanie(c, 2 * s.A / s.obwod, 50, 28)
    gg = g + b * h * 25e-6
    fi_ef = phi / 1.35                                                       # (5.19): M0Eqp/M0Ed przy samym G
    NE, M1 = 1.35 * N * 1e3, 1.35 * gg * L * L / 8 * 1e6
    M0 = max(M1 + NE * L * 1000 / 400, NE * max(h / 30, 20))                 # 5.2(7), 6.1(4)
    l0 = L * 1000
    n = NE / (b * h * c.fcd)
    lam = l0 / (h / sqrt(12))
    As = sum(a for *_, a, _ in s.prety)
    # 5.8.8
    w = As * fyd / (b * h * c.fcd)
    Kr = min((1 + w - n) / (1 + w - 0.4), 1)
    isx = sqrt(sum(a * (y - h / 2) ** 2 for y, _, a, _ in s.prety) / As)
    dd = h / 2 + isx
    Kf = max(1 + (0.35 + 30 / 200 - lam / 150) * fi_ef, 1)
    M588 = M0 + NE * Kr * Kf * fyd / ES / (0.45 * dd) * l0 ** 2 / 10
    # 5.8.7
    k = sqrt(30 / 20) * min(n * lam / 170, .2) / (1 + fi_ef)
    EI = k * c.Ecm / 1.2 * b * h ** 3 / 12 + ES * As * isx ** 2
    M587 = M0 * (1 + pi ** 2 / 8 / (pi ** 2 * EI / l0 ** 2 / NE - 1))
    # 5.8.6: (3.14) z fcd i Ecd, odkształcenia betonu × (1 + φef)
    ec1, Ecd = 0.7 * c.fcm ** .31 / 1000, c.Ecm / 1.2
    ecu1, kk = 3.5e-3, 1.05 * Ecd * ec1 / c.fcd
    ys = np.array([y for y, _ in s.wlokna]); As_ = np.array([a for _, a in s.wlokna])

    def moment(e0, kap):
        e = (e0 + kap * (ys - h / 2)) / (1 + fi_ef)
        et = np.clip(e / ec1, 0, ecu1 / ec1)
        sc = np.where(e > 0, c.fcd * (kk * et - et ** 2) / (1 + (kk - 2) * et), 0)
        F, M = (sc * As_).sum(), (sc * As_ * (ys - h / 2)).sum()
        for y, _, a, _ in s.prety:
            q = max(-fyd, min(fyd, ES * (e0 + kap * (y - h / 2)))) * a
            F, M = F + q, M + q * (y - h / 2)
        return F, M

    def Mkap(kap):
        lo, hi = -0.02, 0.02
        for _ in range(45):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if moment(m, kap)[0] < NE else (lo, m)
        return moment(m, kap)[1]

    kap = np.linspace(1e-7, 4e-5, 160)
    Mk = np.array([Mkap(q) for q in kap])
    r = Mk - NE * kap * l0 ** 2 / pi ** 2                                    # tyle momentu I rzędu przenosi belka przy tej krzywiźnie
    j = np.argmax(r >= M0) if (r >= M0).any() else None
    M586 = Mk[j] if j is not None else float('inf')
    MR = zgiecie(s, c, fyd, NE)[0]
    Z.append({'id': f'd{nr}-{i}', 'projekt': p, 'slad': ['zginanie'], 'tablice': False,
              'moje': dict(L=L, bh=(b, h), N=N, n=round(n, 3), lam=round(lam), M_I=round(M1 / 1e6, 1), M0=round(M0 / 1e6, 1), ogolna=round(M586 / 1e6, 1), krzywizna=round(M588 / 1e6, 1),
                           sztywnosc=round(M587 / 1e6, 1), MRd=round(MR / 1e6, 1), rmax=round(r.max() / 1e6, 1))})
F = f'../../.tmp/od-zera/dr{nr}'
json.dump(Z, open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
for z, w in zip(Z, json.load(open(F + '.wy.json'))):
    e = next(q for q in w['sprawdzenia'] if q['id'] == 'zginanie')
    print(z['moje'], '\n   silnik MEd', round(e['wartosc'], 1), 'MRd', round(e['granica'], 1), 'wyt', round(e['wytezenie'], 3), [(k['symbol'], round(k['wynik'], 2)) for k in w['slady']['zginanie'] if 'M' in k['symbol'] or 'e' in k['symbol'][:3]][:8], [u['tresc'][:230] for u in w['uwagi'] if 'cisk' in u['tresc'] or 'rząd' in u['tresc']][:2])
