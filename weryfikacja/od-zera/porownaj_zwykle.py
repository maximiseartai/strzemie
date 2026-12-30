"""Temat 1 i 2: moje siły i nośności obok wyniku silnika. Odchyłka = silnik/moje − 1, dla nośności dodatnia jest niebezpieczna."""
import glob
import json
import sys
from collections import defaultdict

import numpy as np

from statyka import Kombinacje

T = '../../.tmp/od-zera/'
odch = defaultdict(list)


def wpisz(temat, idb, silnik, moje, skala=None, opis=''):
    s = skala if skala is not None else abs(moje)
    odch[temat].append(((silnik - moje) / max(s, 1e-9), idb, silnik, moje, opis))


for plik in sorted(glob.glob(T + (sys.argv[1] if len(sys.argv) > 1 else 'z?') + '.json')):
    we = {b['id']: b for b in json.load(open(plik))}
    for w in json.load(open(plik.replace('.json', '.wy.json'))):
        b = we[w['id']]
        if not w.get('ok'):
            print('ODMOWA', w['id'], b['uklad'], str(w)[:300])
            continue
        p = b['projekt']
        for osobno in (False, True):
          K = Kombinacje(p, w['x'], osobno)
          for co in 'MVT':
            for znak, n in ((1, 'max'), (-1, 'min')):
                moje = K.obwiednia(co, znak)
                sil = np.array(w['sgn'][co + n], float)
                sk = max(np.max(np.abs(moje)), 1.0)
                i = int(np.argmax(np.abs(sil - moje)))
                if not osobno:                                               # czy silnik gdziekolwiek jest mniejszy od normy
                    brak = znak * (moje - sil)
                    i = int(np.argmax(brak))
                    wpisz(f'{co} za małe', w['id'], sil[i], moje[i], sk, f"{n} x={w['x'][i]:.3f}") if brak[i] > 1e-6 * sk else None
                    continue
                wpisz(f'obwiednia {co}', w['id'], sil[i], moje[i], sk, f"{n} x={w['x'][i]:.3f} {b['uklad']}")
        x = np.array(w['x'])
        L = p['belka']['dlugosc']
        for st in p['zbrojenie']['strzemiona'] or [None]:
            m = b['moje'][st['id'] if st else 'brak']
            xs = (st['odX'] + st['doX']) / 2 if st else L / 2
            i = int(np.argmin(np.abs(x - xs)))
            if min(xs, L - xs) < 1.3:
                continue                                                     # końce prętów osobno, w zakotwieniu
            N = w['nosnosci']
            for s in ('Dol', 'Gora'):
                wpisz('MRd ' + s, w['id'], N['MRd' + s][i], m['MRd' + s], opis=f"x/d={m['x'+s]/m['d'+s]:.2f} {st and st['id']} {p['przekroj']['ksztalt']}")
            M = w['sgn']['Mmax'][i], w['sgn']['Mmin'][i]
            s = 'Dol' if M[0] > -M[1] else 'Gora'
            if min(abs(M[0]), abs(M[1])) > 0.02 * max(abs(M[0]), abs(M[1])) and M[0] * M[1] < 0:
                continue                                                     # zmienny znak momentu: którą stronę bierze silnik, sprawdzam osobno
            ma_T = max(abs(w['sgn']['Tmax'][i]), abs(w['sgn']['Tmin'][i])) > 1e-6
            for k in ('VRdc', *(() if ma_T else ('VRds', 'VRdmax', 'VRd'))):
                if k + s in m:
                    wpisz(k + (' ze skręcaniem' if ma_T else ''), w['id'], N[k][i] or 0, m[k + s], opis=f"cot {N['cotTheta'][i]} / {m.get('cot'+s)} {s} {b['uklad']}")
print(f"{'temat':22} {'ile':>5} {'>1%':>5} {'min':>8} {'max':>8}")
for t, v in odch.items():
    e = np.array([q[0] for q in v])
    print(f'{t:22} {len(e):5} {np.sum(np.abs(e) > .01):5} {e.min():8.2%} {e.max():8.2%}')
    for q in sorted(v, key=lambda q: -abs(q[0]))[:int(sys.argv[2]) if len(sys.argv) > 2 else 4]:
        if abs(q[0]) > 0.01:
            print(f'      {q[0]:+.1%} {q[1]} silnik {q[2]:.3f} moje {q[3]:.3f}  {q[4]}')
