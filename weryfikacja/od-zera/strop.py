"""Obciążenie ze stropu: szerokość zbierania w dowolnym x liczona wprost z linii 45°, bez podziału na odcinki."""
import json
import random
import subprocess

import numpy as np

from belki import *
from krance import std

PSI0 = {'A': .7, 'B': .7, 'C': .7, 'D': .7}
r = random.Random(5)
Z, M = [], []
for i in range(60):
    prz = [round(r.uniform(2, 8), 1) for _ in range(r.randint(1, 3))]
    wsp = r.choice([0, 0, 1.5])
    gr = [0.0]
    for a in prz:
        gr.append(round(gr[-1] + a, 2))
    L = gr[-1] + wsp
    kat = r.choice(['A-stropy', 'B', 'C3', 'D1', 'E1'])
    war = [{'nazwa': 'płyta', 'grubosc': r.choice([120, 160, 200]), 'ciezar': 25}, {'nazwa': 'posadzka', 'g': round(r.uniform(.5, 2), 2)}]
    q, sc, red = r.choice([1.5, 2, 3, 5]), r.choice([0, .8, 1.2]), r.random() < .5
    krz = r.random() < .6
    szer = round(r.uniform(2, 8), 1)
    ob = krz and r.random() < .5
    st = {'id': 'S', 'nazwa': 'strop', 'warstwy': war, 'uzytkowanie': kat, 'q': q, 'scianki': sc, 'redukcja': red,
          'rozklad': {'rodzaj': 'krzyzowo', 'szerokosc': szer, 'obustronnie': ob} if krz else {'rodzaj': 'pasmo', 'szerokosc': szer}}
    x = np.linspace(0, L, 6001)

    def w(xx):
        if not krz:
            return szer
        for a, b in zip(gr, gr[1:]):
            if a <= xx <= b:                                                 # linie 45° z naroży płyty (b − a) × szer
                return min(xx - a, b - xx, szer / 2) * (2 if ob else 1)
        return szer / 2 * (2 if ob else 1)

    W = np.array([w(a) for a in x])
    A = min(np.sum((W[1:] + W[:-1]) / 2 * np.diff(x) * ((x[1:] > a) & (x[1:] <= b + 1e-9))) for a, b in zip(gr + [gr[-1]] * bool(wsp), gr[1:] + [L] * bool(wsp)) if b > a)
    al = 1.0
    if red and kat[0] in PSI0:
        al = min(5 / 7 * .7 + 10 / A, 1)                                     # PN-EN 1991-1-1 (6.1)
        al = max(al, .6) if kat[0] in 'CD' else al
    g = war[0]['grubosc'] / 1000 * 25 + war[1]['g']
    M.append((x, W * g, W * (q + sc) * al, al))
    Z.append({'id': f'st{i}', 'strop': st, 'projekt': std(L, podp=[podpora(chr(65 + k), a) for k, a in enumerate(gr)], ob=[])})
F = '../../.tmp/od-zera/strop'
json.dump(Z, open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
naj = 0
for z, (x, g, q, al), o in zip(Z, M, json.load(open(F + '.wy.json'))):
    s = {'G': 0 * x, 'Q': 0 * x}
    for l in o['obciazenia']:
        w_ = (x >= l['x1'] - 1e-9) & (x < l['x2'] - 1e-9) | ((x == x[-1]) & (abs(l['x2'] - x[-1]) < 1e-9))
        s['G' if l['dzialanie'] == 'G' else 'Q'] += np.where(w_, l['q1'] + (l['q2'] - l['q1']) * (x - l['x1']) / (l['x2'] - l['x1']), 0)
    for k, m in (('G', g), ('Q', q)):
        e = np.max(np.abs(s[k] - m)[1:-1]) / max(m.max(), 1e-9)
        naj = max(naj, e)
        if e > .01:
            j = int(np.argmax(np.abs(s[k] - m)[1:-1])) + 1
            print(z['id'], k, f'{e:.1%} x={x[j]:.3f} silnik {s[k][j]:.3f} moje {m[j]:.3f} αA {al:.3f}', z['strop']['rozklad'], z['strop']['uzytkowanie'], [p['x'] for p in z['projekt']['belka']['podpory']], z['projekt']['belka']['dlugosc'])
print('strop: 60 przypadków, największa różnica w dowolnym x', f'{naj:.2%}')
