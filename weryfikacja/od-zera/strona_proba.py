"""Jak bardzo wytężenie ścinania jest zaniżone, gdy moment tej samej kombinacji wyraźnie rozciąga drugą stronę (|M| > 0,1·MRd)."""
import json
import sys

import numpy as np

from strona import wytezenie_wspolczesne

f = f'../../.tmp/od-zera/z{sys.argv[1]}'
we = {b['id']: b for b in json.load(open(f + '.json'))}
for w in json.load(open(f + '.wy.json')):
    p = we[w['id']]['projekt']
    if any(o['mimosrod'] for o in p['obciazenia']) or any(o['rodzaj'] == 'sila' and any(abs(o['x'] - q['x']) < 2 for q in p['belka']['podpory']) for o in p['obciazenia']):
        continue
    ut, sil, x, M, V = wytezenie_wspolczesne(p, w, 0.1)
    r = np.where(ut > .1, sil / np.maximum(ut, 1e-9), 9)
    j = int(np.argmin(r))
    if r[j] < .97:
        print(w['id'], f'{r[j]-1:+.1%} x={x[j]:.2f} moje {ut[j]:.2f} silnik {sil[j]:.2f} M={M[j]:.0f} V={V[j]:.0f} | cała belka: moje {max(ut):.2f} silnik {max(sil):.2f}')
