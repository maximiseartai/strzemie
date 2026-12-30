"""Szuka belki ciągłej, w której silnik przepuszcza ścinanie, a kombinacja dająca V rozciąga stronę o słabszym zbrojeniu."""
import json
import random
import subprocess
import sys

import numpy as np

from belki import *
from strona import wytezenie_wspolczesne

seed = int(sys.argv[1])
r = random.Random(seed)
B = []
for i in range(60):
    L1, L2 = round(r.uniform(4, 7), 1), round(r.uniform(4, 7), 1)
    L = L1 + L2
    h = r.choice([400, 450, 500, 550, 600])
    b = r.choice([250, 300, 350])
    pr = [prety('d1', 'dol', r.randint(2, 4), r.choice([12, 14, 16]), L), prety('g1', 'gora', r.randint(3, 5), r.choice([20, 25]), L)]
    fs = r.choice([6, 8])
    st = [strzemie('s1', 0, L, fs, r.choice([200, 250, 300]))]
    ob = [liniowe('g', round(r.uniform(5, 15), 1), L), liniowe('q', round(r.uniform(5, 20), 1), L, r.choice(['A', 'C', 'E'])),
          sila('P', round(r.uniform(20, 90)), round(L1 * r.uniform(.45, .75), 2), 'C')]
    B.append({'id': f's{seed}-{i}', 'projekt': projekt(L, [podpora('A', 0), podpora('B', L1, szer=300), podpora('C', L)], {'ksztalt': 'prostokat', 'b': b, 'h': h}, pr, st, ob, r.choice(['C25/30', 'C30/37']))})
f = f'../../.tmp/od-zera/st{seed}'
json.dump(B, open(f + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', f + '.json', f + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
wyn = []
for z, w in zip(B, json.load(open(f + '.wy.json'))):
    ut, sil, x, M, V = wytezenie_wspolczesne(z['projekt'], w)
    i = int(np.argmax(ut))
    e = {q['id']: q for q in w['sprawdzenia']}
    wyn.append((ut[i], max(sil), z['id'], round(x[i], 2), round(M[i], 1), round(V[i], 1), e['zginanie']['wytezenie'], [q['id'] for q in w['sprawdzenia'] if q['status'] == 'przekroczone']))
wyn.sort(key=lambda q: -(q[0] / q[1]))
for q in wyn[:3]:
    print(f'moje {q[0]:.3f} silnik {q[1]:.3f}', *q[2:])
