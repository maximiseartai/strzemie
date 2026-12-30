import json, random, subprocess, sys
import numpy as np
from belki import *
from norma import *
from porownaj_wspolne import Tabela
from ukosnie import Wlokna

seed = int(sys.argv[1]); r = random.Random(100 + seed)
Z = []
for i in range(6):
    L = round(r.uniform(3, 6), 1); b = r.choice([250, 300, 400]); h = r.choice([350, 400, 500])
    g, w = round(r.uniform(5, 20), 1), round(r.uniform(2, 12), 1)
    N = r.choice([0, 0, 0, 50, 100, -100])                                   # kN, dodatnie ściska
    ob = [liniowe('g', g, L), liniowe('w', w, L, 'wiatr', kat=90)]
    if N:
        ob.append(sila('N', N, L, 'G', kat=0, pochylenie=-90))
    p = projekt(L, [podpora('A', 0), podpora('B', L)], {'ksztalt': 'prostokat', 'b': b, 'h': h},
                [prety('d', 'dol', r.randint(2, 4), r.choice([16, 20]), L), prety('g', 'gora', 2, r.choice([12, 16, 20]), L)], [strzemie('s', 0, L, 8, 150)], ob, r.choice(['C25/30', 'C30/37']))
    c = Beton(KLASY[p['materialy']['beton']])
    W = Wlokna(b, h, moj_przekroj(p).prety, 40)
    gg = g + b * h * 25e-6
    ut = 0
    for fg, fw, fn in ((1.35, .9, 1.35), (1.35, 0, 1.35), (1.1475, 1.5, 1.1475), (1.35, .9, 1.0), (1.1475, 1.5, 1.0), (1.0, 1.5, 1.35)):
        My, Mz = fg * gg * L * L / 8, fw * w * L * L / 8
        n = fn * N
        if n > 0:
            My = max(My, n * max(h / 30, 20) / 1000)
        ut = max(ut, 1 / (W.promien if N else W.nosnosc)(c, FYK['B500SP'] / 1.15, My * 1e6, -Mz * 1e6, n * 1e3))
    Z.append({'id': f'k{seed}-{i}', 'projekt': p, 'moje': ut, 'N': N, 'L': L, 'b': b, 'h': h, 'slad': ['zginanie'], 'tablice': False})
F = f'../../.tmp/od-zera/uk{seed}'
json.dump(Z, open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
T = Tabela()
for z, w in zip(Z, json.load(open(F + '.wy.json'))):
    e = {q['id']: q for q in w['sprawdzenia']}
    t = 'ukośne' + ('' if not z['N'] else ' + ściskanie' if z['N'] > 0 else ' + rozciąganie')
    T.wpisz(t, z['id'], e['zginanie']['wytezenie'], z['moje'], opis=f"N={z['N']} L={z['L']} {z['b']}x{z['h']} λz={z['L']*1000/z['b']*3.46:.0f} {[round(k['wynik'], 1) for k in w['slady']['zginanie'] if 'Ed' in k['symbol']][:3]}")
T.pisz(3)
