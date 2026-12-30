"""Temat 1: moje liczby dla losowych zwykłych belek. `python zwykle.py licz SEED ILE plik` zapisuje projekty i moje wyniki przed uruchomieniem silnika."""
import json
import random
import sys

import numpy as np

from belki import KLASY, losowa, moj_przekroj
from norma import *
from statyka import Kombinacje


def stale(p):
    c = Beton(KLASY[p['materialy']['beton']], p['parametry']['gammaC'])
    fyd = FYK[p['materialy']['stalPodluzna']] / p['parametry']['gammaS']
    fywd = FYK[p['materialy']['stalStrzemion']] / p['parametry']['gammaS']
    return c, fyd, fywd


def przekroje(p):
    """Nośności w każdej strefie strzemion przy prętach na całej długości."""
    c, fyd, fywd = stale(p)
    s = moj_przekroj(p)
    o = s.odwrocony()
    wyn = {}
    strefy = p['zbrojenie']['strzemiona'] or [None]
    for st in strefy:
        w = {}
        for nazwa, q in (('Dol', s), ('Gora', o)):
            fi_min = min((f for y, _, _, f in q.prety if y > q.h / 2), default=0)
            trzyma = bool(st) and st['rozstaw'] <= 15 * fi_min                          # 9.2.1.2(3)
            M, x, _ = zgiecie(q, c, fyd, sciskane=trzyma)
            As, d = d_uzyteczne(q)
            z = 0.9 * d
            w['MRd' + nazwa] = M / 1e6
            w['d' + nazwa], w['x' + nazwa] = d, x
            w['VRdc' + nazwa] = vrdc(c, s.bw, d, As) / 1e3
            if st:
                asw = st['ramiona'] * pole(st['srednica']) / st['rozstaw']
                cot = cot_najlepszy(c, s.bw, asw, fywd)
                w['cot' + nazwa] = cot
                w['VRds' + nazwa] = vrds(asw, z, fywd, cot) / 1e3
                w['VRdmax' + nazwa] = vrdmax(c, s.bw, z, cot) / 1e3
                w['VRd' + nazwa] = max(w['VRdc' + nazwa], min(w['VRds' + nazwa], w['VRdmax' + nazwa]))
            else:
                w['VRd' + nazwa] = w['VRdc' + nazwa]
        wyn[st['id'] if st else 'brak'] = w
    return wyn


if __name__ == '__main__':
    seed, ile, plik = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
    r = random.Random(seed)
    b = [losowa(r, seed * 1000 + i) for i in range(ile)]
    for z in b:
        z['moje'] = przekroje(z['projekt'])
        z['slad'] = ['*']
    json.dump(b, open(plik, 'w'))
    print(len(b), 'belek policzonych')
