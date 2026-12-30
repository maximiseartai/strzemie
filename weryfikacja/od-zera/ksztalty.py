"""Pozostałe kształty: MRd i pole przekroju dla dwuteownika, skrzynki i trapezu na moich pasach."""
import json
import random
import subprocess

from belki import *
from norma import *
from porownaj_wspolne import Tabela

r = random.Random(3)
T, Z = Tabela(), []
for i in range(24):
    h, L = r.choice([600, 800, 1000]), 8.0
    k = ('dwuteowy', 'skrzynkowy', 'trapezowy')[i % 3]
    if k == 'dwuteowy':
        bw, bg, bd, hg, hd = 160, r.choice([300, 500]), r.choice([300, 400]), 120, 150
        g = {'ksztalt': k, 'h': h, 'bw': bw, 'bg': bg, 'hg': hg, 'bd': bd, 'hd': hd, 'skosG': 0, 'skosD': 0}
        pasy = [(0, hd, bd), (hd, h - hg, bw), (h - hg, h, bg)]
    elif k == 'skrzynkowy':
        bw = 300
        g = {'ksztalt': k, 'b': 700, 'h': h, 'tw': 150, 'tg': 150, 'td': 150, 'wspornik': r.choice([0, 200])}
        pasy = [(0, 150, 700), (150, h - 150, 300), (h - 150, h, 700 + 2 * g['wspornik'])]
    else:
        bg, bd = r.choice([(200, 400), (400, 250), (500, 300)])
        g = {'ksztalt': k, 'bg': bg, 'bd': bd, 'h': h}
        n = 200
        pasy = [(h * j / n, h * (j + 1) / n, bd + (bg - bd) * (j + .5) / n) for j in range(n)]
        bw = min(bg, bd)
    nd, fd, fg = r.choice([2, 4]), r.choice([20, 25]), 16
    p = projekt(L, [podpora('A', 0), podpora('B', L)], g, [prety('d', 'dol', nd, fd, L), prety('g', 'gora', 2, fg, L)], [strzemie('s', 0, L, 8, 150)], [liniowe('g', 10, L)], otulina=30)
    s = Przekroj(pasy, [(38 + fd / 2, 0, nd * pole(fd), fd), (h - 38 - fg / 2, 0, 2 * pole(fg), fg)], bw, h)
    c = Beton(30)
    Z.append({'id': f'f{i}-{k}', 'projekt': p, 'M': (zgiecie(s, c, 500 / 1.15)[0] / 1e6, zgiecie(s.odwrocony(), c, 500 / 1.15)[0] / 1e6), 'q': s.A * 25e-6})
F = '../../.tmp/od-zera/ks'
json.dump(Z, open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
for z, w in zip(Z, json.load(open(F + '.wy.json'))):
    i = len(w['x']) // 2
    k = z['id'].split('-')[1]
    T.wpisz(k + ' MRd dół', z['id'], w['nosnosci']['MRdDol'][i], z['M'][0], opis=str(z['projekt']['przekroj']))
    T.wpisz(k + ' MRd góra', z['id'], w['nosnosci']['MRdGora'][i], z['M'][1])
    T.wpisz(k + ' ciężar', z['id'], sum(q['R'] for q in w['reakcje']['teraz']), (z['q'] + 10) * 8)
T.pisz(2)
