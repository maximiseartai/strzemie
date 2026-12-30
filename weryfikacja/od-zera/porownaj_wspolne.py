"""Tabela odchyłek: silnik/moje − 1."""
from collections import defaultdict

import numpy as np


class Tabela:
    def __init__(self):
        self.t = defaultdict(list)

    def wpisz(self, temat, idb, silnik, moje, skala=None, opis=''):
        s = skala if skala is not None else abs(moje)
        self.t[temat].append(((silnik - moje) / max(s, 1e-9), idb, silnik, moje, opis))

    def pisz(self, ile=4, prog=0.01):
        print(f"{'temat':32} {'ile':>5} {'>1%':>5} {'min':>9} {'max':>9}")
        for t, v in self.t.items():
            e = np.array([q[0] for q in v])
            print(f'{t:32} {len(e):5} {np.sum(np.abs(e) > .01):5} {e.min():9.2%} {e.max():9.2%}')
            po = sorted(v, key=lambda q: q[0])
            for q in po[:ile] + (po[-ile:] if len(po) > ile else []):
                if abs(q[0]) > prog:
                    print(f'      {q[0]:+.1%} {q[1]} silnik {q[2]:.4g} moje {q[3]:.4g}  {q[4]}')
