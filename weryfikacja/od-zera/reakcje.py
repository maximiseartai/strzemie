"""Temat 2: obwiednie reakcji i odrywanie. EQU: ciężar stały × 0,9 gdy trzyma, × 1,1 gdy odrywa (EN 1990, tabl. A1.2(A))."""
import glob
import json

import numpy as np

from porownaj_wspolne import Tabela
from statyka import Kombinacje

T = Tabela()
for f in sorted(glob.glob('../../.tmp/od-zera/z?.json')):
    we = {b['id']: b for b in json.load(open(f))}
    for w in json.load(open(f.replace('.json', '.wy.json'))):
        p = we[w['id']]['projekt']
        K = Kombinacje(p, w['x'], osobno=True)
        for rodz, n in (('sgn', 'sgn'), ('char', 'charakterystyczna'), ('quasi', 'quasiStala')):
            for zn, k in ((1, 'Rmax'), (-1, 'Rmin')):
                m = K.obwiednia('R', zn, rodzaj=rodz)
                for j, (a, e) in enumerate(zip(m, w['obwiednieReakcji'][n])):
                    T.wpisz(f'reakcja {n} {k}', w['id'], e[k], a, max(np.max(np.abs(m)), 1), we[w['id']]['uklad'])
        m = K.obwiednia('R', -1, gsup=1.1, ginf=0.9, regula='6.10')
        G = np.array([sum(v['R'][j] * (0.9 if v['R'][j] > 0 else 1.1) for v in K.G.values()) for j in range(len(m))])
        Q = np.array([min(1.5 * sum(min(v['R'][j], 0) for v in K.Q.values()), 0) for j in range(len(m))])
        for j, e in enumerate(w['obwiednieReakcji']['rownowaga']):
            T.wpisz('EQU, najmniejsza reakcja', w['id'], e['Rmin'], G[j] + Q[j], max(np.max(np.abs(m)), 1), we[w['id']]['uklad'])
        o = next(q for q in w['sprawdzenia'] if q['id'] == 'odrywanie')
        if (min(G + Q) < -1e-6) != (o['status'] == 'przekroczone'):
            print('odrywanie: inny werdykt', w['id'], min(G + Q), o['status'], o['opis'][:100])
T.pisz(2)
