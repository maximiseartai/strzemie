"""Pręty ucięte w przęśle: przyrost siły na długości lbd (9.2.1.3(3)), warunki przyczepności z rys. 8.2, przesunięcie al."""
import json
import random
import subprocess

import numpy as np

from belki import *
from norma import *
from porownaj_wspolne import Tabela
from statyka import Kombinacje

r = random.Random(11)
Z = []
for i in range(30):
    L, h = round(r.uniform(5, 8), 1), r.choice([400, 500, 700])
    a = round(L * r.uniform(.08, .25), 2)
    gora = i % 2
    fi = r.choice([16, 20])
    pod = [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'utwierdzenie')] if gora else [podpora('A', 0), podpora('B', L)]
    pr = [prety('d', 'dol', 2, 16, L), prety('g', 'gora', 2, 16, L)]
    pr.append(prety('u', 'gora' if gora else 'dol', 2, fi, L, 2, *((0, a + 1) if gora else (a, round(L - a, 2)))))
    Z.append({'id': f'c{i}', 'gora': gora, 'a': a, 'fi': fi, 'projekt': projekt(L, pod, {'ksztalt': 'prostokat', 'b': 300, 'h': h}, pr, [strzemie('s', 0, L, 8, 150)], [liniowe('g', 20, L), liniowe('q', 15, L, 'A')], r.choice(['C25/30', 'C30/37']))})
F = '../../.tmp/od-zera/uc'
json.dump(Z, open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
T = Tabela()
for z, w in zip(Z, json.load(open(F + '.wy.json'))):
    p, x = z['projekt'], np.array(w['x'])
    c = Beton(KLASY[p['materialy']['beton']])
    s = moj_przekroj(p)
    q = s.odwrocony() if z['gora'] else s
    h, fyd = s.h, 500 / 1.15
    u = p['zbrojenie']['prety'][2]
    y = next(yy for yy, _, _, f in sorted(q.prety, key=lambda t: -t[0]) if yy < h / 2 and f == u['srednica'])      # druga warstwa, od krawędzi rozciąganej
    dobre = not z['gora'] or h <= 250 or (h > 600 and y >= 300)
    lb = fi_ = u['srednica'] / 4 * fyd / fbd(c, u['srednica'], dobre)
    ld = max(lb * 1.0, 10 * u['srednica'], 100)                              # α2 = 1: najdłuższe, jakie dopuszcza (8.4)
    lk = max(lb * .7, 10 * u['srednica'], 100)
    for xx in (z['a'] + .1, z['a'] + .25, z['a'] + .4) if not z['gora'] else (z['a'] + .9, z['a'] + .75, z['a'] + .6):
        i = int(np.argmin(np.abs(x - xx)))
        dl = (x[i] - u['odX'] if not z['gora'] else u['doX'] - x[i]) * 1000
        gr = []
        for l in (ld, lk):
            k = min(1, max(0, dl / l))
            pr = [(yy, zz, A * k if yy == y and f == u['srednica'] else A, f) for yy, zz, A, f in q.prety]
            gr.append(zgiecie(Przekroj(q.pasy, pr, q.bw, q.h), c, fyd)[0] / 1e6)
        e = w['nosnosci']['MRdGora' if z['gora'] else 'MRdDol'][i]
        T.wpisz('MRd na końcu pręta ' + ('górą' if z['gora'] else 'dołem') + ', nad górną granicą', z['id'], max(e, gr[1]), gr[1], opis=f'x={x[i]:.2f} dł {dl:.0f} silnik {e:.1f} między {gr[0]:.1f} a {gr[1]:.1f}')
    K = Kombinacje(p, w['x'], osobno=True)
    cot = 2.0
    M = K.obwiednia('M', 1)
    d = d_uzyteczne(s)[1]
    al = .9 * d * cot / 2000
    Mp = np.array([M[(x >= a - al - 1e-9) & (x <= a + al + 1e-9)].max() for a in x])
    e = np.array(w['wytezenia']['zginanie']) * np.where(Mp > 0, np.array(w['nosnosci']['MRdDol']), 1)
    sr = (x > 1) & (x < p['belka']['dlugosc'] - 1) & (M > 0) & (Mp > -K.obwiednia('M', -1) + 1)
    if sr.any() and not z['gora']:
        j = int(np.argmin(np.where(sr, e / np.maximum(Mp, 1), 9)))
        T.wpisz('MEd przesunięty o al', z['id'], e[j], Mp[j], opis=f'x={x[j]:.2f} bez przesunięcia {M[j]:.1f}')
T.pisz(3)
