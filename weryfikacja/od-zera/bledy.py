"""Projekty do powtórzenia znalezisk: zapisuje bledy/*.json, uruchamia silnik i pokazuje moją liczbę obok jego."""
import json
import random
import subprocess

import numpy as np

from belki import *
from norma import *
from strona import wytezenie_wspolczesne

AB = lambda L: [podpora('A', 0), podpora('B', L)]
R = {'ksztalt': 'prostokat', 'b': 300, 'h': 500}
OB = lambda L: [liniowe('g', 15, L), liniowe('q', 10, L, 'A')]
PR = lambda L: [prety('d', 'dol', 4, 20, L), prety('g', 'gora', 2, 12, L)]
r = random.Random(3)
from belki import losowa
f1 = [losowa(r, 3000 + i) for i in range(3)][2]['projekt']                   # ta sama belka co z3002, obciążenia × 0,585
for o in f1['obciazenia']:
    for k in ('q1', 'q2', 'P'):
        if k in o:
            o[k] = round(o[k] * .585, 2)
B = {
    'przerwa-strzemion': projekt(6.0, AB(6), R, PR(6), [strzemie('a', 0, 1.49, 8, 250), strzemie('b', 1.49, 4.51, 8, 300), strzemie('c', 4.51, 6, 8, 250)], OB(6)),
    'polka-rozciagana': projekt(12.0, [podpora('A', 0), podpora('B', 6), podpora('C', 12)], {'ksztalt': 'teowy', 'bw': 250, 'h': 500, 'bf': 1300, 'hf': 120, 'polka': 'gora'},
                                [prety('d', 'dol', 4, 20, 12), prety('g', 'gora', 4, 20, 12)], [strzemie('a', 0, 12, 8, 150)], [liniowe('g', 20, 12), liniowe('q', 10, 12, 'A')]),
    'strona-scinania': f1,
    'fck-ponad-90': projekt(6.0, AB(6), R, PR(6), [strzemie('a', 0, 6, 8, 200)], OB(6), materialy={'betonZBadan': {'charakterystyczna': 260}}),
    'beff-za-szeroka': projekt(4.0, AB(4), {'ksztalt': 'teowy', 'bw': 250, 'h': 400, 'bf': 3000, 'hf': 80, 'polka': 'gora'}, [prety('d', 'dol', 6, 25, 4), prety('g', 'gora', 2, 12, 4)],
                               [strzemie('a', 0, 4, 10, 100)], [liniowe('g', 50, 4), liniowe('q', 40, 4, 'A')]),
    'strzemiona-co-10-mm': projekt(6.0, AB(6), R, PR(6), [strzemie('a', 0, 6, 8, 10)], OB(6)),
}
for k, p in B.items():
    json.dump(p, open(f'bledy/{k}.json', 'w'), indent=1, ensure_ascii=False)
F = '../../.tmp/od-zera/bledy'
json.dump([{'id': k, 'projekt': p, 'wykaz': True, 'slad': ['sgu-rysa']} for k, p in B.items()], open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
for w in json.load(open(F + '.wy.json')):
    p, e, i = B[w['id']], {q['id']: q for q in w['sprawdzenia']}, w['id']
    zle = [q['id'] for q in w['sprawdzenia'] if q['status'] == 'przekroczone']
    print(f"\n{i}: przekroczone {zle}, uwagi {[u['tresc'][:60] for u in w['uwagi']]}")
    if i == 'przerwa-strzemion':
        x = sorted(a for o in w['wykaz']['strzemiona'] for a in o['x'])
        print('  największa przerwa', round(max(b - a for a, b in zip(x, x[1:])) * 1000), 'mm, granica (9.6N)', e['rozstawStrzemion']['granica'], e['rozstawStrzemion']['status'])
    if i == 'polka-rozciagana':
        k = {q['symbol']: q['wynik'] for q in w['slady']['sgu-rysa']}
        s = moj_przekroj(p).odwrocony()
        c, x = Beton(30), k['x_{II}']
        eps = k['\\sigma_s'] / ES
        print('  x =', e['sgu-rysa']['x'], 'silnik wk', round(k['w_k'], 3), '| półka bez prętów: 1,3(h − x)·0,6σs/Es =', round(1.3 * (s.h - x) * .6 * eps, 3), 'do 1,3(h − x)·σs/Es =', round(1.3 * (s.h - x) * eps, 3), 'σs', round(k['\\sigma_s'], 1))
    if i == 'strona-scinania':
        ut, sil, x, M, V = wytezenie_wspolczesne(p, w)
        j = int(np.argmax(ut))
        print(f'  moje {ut[j]:.3f} w x = {x[j]:.2f} (M = {M[j]:.1f}, V = {V[j]:.1f}), silnik tam {sil[j]:.3f}, silnik najwięcej {max(sil):.3f}, status {e["scinanie"]["status"]}')
    if i == 'fck-ponad-90':
        print('  docisk:', round(e['docisk']['wartosc'], 2), '≤', round(e['docisk']['granica'], 2), e['docisk']['status'])
    if i == 'beff-za-szeroka':
        q = json.loads(json.dumps(p))
        beff = 250 + 2 * min(.2 * 1375 + .1 * 4000, .2 * 4000, 1375)
        q['przekroj']['bf'] = beff
        g = [zgiecie(moj_przekroj(a), Beton(30), 500 / 1.15)[0] / 1e6 for a in (p, q)]
        print('  beff z (5.7a)', beff, 'MRd', [round(a, 1) for a in g], 'silnik', round(e['zginanie']['granica'], 1))
