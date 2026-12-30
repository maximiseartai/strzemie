"""Smukłość boczna (5.40a) i drugi rząd belki niestężonej z boku, 5.9. Najpierw moje liczby."""
import json
import subprocess
from math import pi, sqrt

from belki import *
from norma import *

Z = []
for i, (L, b, h, g, dol) in enumerate([(14.0, 150, 900, 3, (2, 25)), (12.0, 300, 900, 10, (6, 25)), (10.0, 200, 800, 8, (3, 25)), (6.0, 300, 500, 10, (4, 20)), (12.0, 200, 1000, 12, (3, 32)), (15.0, 250, 900, 8, (4, 28)),
                                       (9.0, 200, 500, 4, (3, 20)), (18.0, 300, 1200, 10, (6, 28))]):
    p = projekt(L, [podpora('A', 0, szer=300), podpora('B', L, szer=300)], {'ksztalt': 'prostokat', 'b': b, 'h': h}, [prety('d', 'dol', *dol, L), prety('g', 'gora', 2, 16, L)],
                [strzemie('s', 0, L, 8, 150)], [liniowe('g', g, L)])
    c = Beton(30)
    s = moj_przekroj(p)
    q = 1.35 * (g + b * h * 25e-6)
    M = q * L * L / 8
    lim = 50 / (h / b) ** (1 / 3)
    ok = L * 1000 / b <= lim and h / b <= 2.5
    MR, x, _ = zgiecie(s, c, 500 / 1.15)
    # research/11 p. 3.2: Ecm/1,2, Iz ze strefy ściskanej, GIt × 1/3
    E = c.Ecm / 1.2
    f2 = faza2(s, ES / c.Ecm)
    Iz = f2.x * b ** 3 / 12
    It = b ** 3 * h / 3 * (1 - 0.63 * b / h)
    EIz, GIt = E * Iz, E / 2.4 * It / 3
    l = L * 1000
    zet = 0.45 * (h / 2) * pi / l * sqrt(EIz / GIt)
    Mcr = 1.12 * pi / l * sqrt(EIz * GIt) * (sqrt(1 + zet ** 2) - zet) / 1e6
    eta = 1 / (1 - (M / Mcr) ** 2) if M < Mcr else float('inf')
    e0 = l / 300
    th = q * e0 * l * l / (pi ** 2 * GIt)
    TI = q * e0 * l / pi / 1e6
    Z.append({'id': f'{L:.0f} m {b}x{h}', 'projekt': p, 'slad': ['smukloscBoczna', 'statecznoscBoczna'], 'tablice': False,
              'moje': dict(M=round(M, 1), MRd=round(MR / 1e6, 1), hb=round(h / b, 2), lb=round(l / b, 1), lim=round(lim, 1), zwolniona=ok, Mcr=round(Mcr), eta=round(eta, 2), theta=round(th, 4), T=round(TI * eta, 1), Mz=round(M * th * eta, 1))})
F = '../../.tmp/od-zera/stat'
json.dump(Z, open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
for z, w in zip(Z, json.load(open(F + '.wy.json'))):
    e = {q['id']: q for q in w['sprawdzenia']}
    print(z['id'], z['moje'])
    for k in ('smukloscBoczna', 'statecznoscBoczna'):
        if k in e:
            print('    ', k, e[k]['status'], round(e[k]['wartosc'], 2), round(e[k]['granica'], 2), 'wyt', e[k]['wytezenie'], e[k]['opis'][:160])
    if 'statecznoscBoczna' in e:
        print('       ', [(q['symbol'], round(q['wynik'], 3)) for q in w['slady']['statecznoscBoczna']])
