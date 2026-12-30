"""Znaleziska jako test: każde ma projekt w bledy/ i warunek, który przed naprawą nie był spełniony. Kod wyjścia 1 = któreś wróciło.

`python bledy.py` liczy każdy projekt silnikiem, stawia obok moją liczbę i mówi, czy znalezisko jest naprawione.
"""
import json
import random
import subprocess
import sys

import numpy as np

from belki import *
from norma import *
from strona import wytezenie_wspolczesne
from ugiecie_ciagle import ugiecia

AB = lambda L: [podpora('A', 0), podpora('B', L)]
R = {'ksztalt': 'prostokat', 'b': 300, 'h': 500}
OB = lambda L: [liniowe('g', 15, L), liniowe('q', 10, L, 'A')]
PR = lambda L: [prety('d', 'dol', 4, 20, L), prety('g', 'gora', 2, 12, L)]


def z_losowych(seed, nr, razy=1.0):
    """Belka z3002 i podobne: ta sama, którą losuje `zwykle.py licz SEED`, z obciążeniem razy `razy`."""
    r = random.Random(seed)
    p = [losowa(r, seed * 1000 + i) for i in range(nr + 1)][nr]['projekt']
    for o in p['obciazenia']:
        for k in ('q1', 'q2', 'P'):
            if k in o and razy != 1:
                o[k] = round(o[k] * razy, 2)
    return p


B = {
    'przerwa-strzemion': projekt(6.0, AB(6), R, PR(6), [strzemie('a', 0, 1.49, 8, 250), strzemie('b', 1.49, 4.51, 8, 300), strzemie('c', 4.51, 6, 8, 250)], OB(6)),
    'polka-rozciagana': projekt(12.0, [podpora('A', 0), podpora('B', 6), podpora('C', 12)], {'ksztalt': 'teowy', 'bw': 250, 'h': 500, 'bf': 1300, 'hf': 120, 'polka': 'gora'},
                                [prety('d', 'dol', 4, 20, 12), prety('g', 'gora', 4, 20, 12)], [strzemie('a', 0, 12, 8, 150)], [liniowe('g', 20, 12), liniowe('q', 10, 12, 'A')]),
    'strona-scinania': z_losowych(3, 2, .585),
    'fck-ponad-90': projekt(6.0, AB(6), R, PR(6), [strzemie('a', 0, 6, 8, 200)], OB(6), materialy={'betonZBadan': {'charakterystyczna': 260}}),
    'beff-za-szeroka': projekt(4.0, AB(4), {'ksztalt': 'teowy', 'bw': 250, 'h': 400, 'bf': 3000, 'hf': 80, 'polka': 'gora'}, [prety('d', 'dol', 6, 25, 4), prety('g', 'gora', 2, 12, 4)],
                               [strzemie('a', 0, 4, 10, 100)], [liniowe('g', 50, 4), liniowe('q', 40, 4, 'A')]),
    'strzemiona-co-10-mm': projekt(6.0, AB(6), R, PR(6), [strzemie('a', 0, 6, 8, 10)], OB(6)),
    'ugiecie-ciagle': z_losowych(4, 38),
    'poza-norma': projekt(6.0, AB(6), R, [prety('d', 'dol', 3, 40, 6), prety('g', 'gora', 2, 12, 6)], [strzemie('a', 0, 6, 8, 200)], OB(6),
                          parametry={'cotThetaMin': 2.6, 'cotThetaMax': 2.5, 'gammaC': 1.0, 'gammaS': 1.0, 'gammaQ': 0}),
}


def przerwa(p, w, e):
    x = sorted(a for o in w['wykaz']['strzemiona'] for a in o['x'])
    naj, q = max(b - a for a, b in zip(x, x[1:])) * 1000, e['rozstawStrzemion']
    rozstaw = max(s['rozstaw'] for s in p['zbrojenie']['strzemiona'])
    granica = 0.75 * min(d_uzyteczne(moj_przekroj(p))[1], d_uzyteczne(moj_przekroj(p).odwrocony())[1])
    return naj <= min(rozstaw, granica) + 1e-6 and q['wartosc'] >= naj - 1e-6 and q['status'] == 'spelnione', \
        f'największa przerwa {naj:.0f} mm (było 405), rozstaw {rozstaw}, granica (9.6N) {granica:.0f}, silnik sprawdza {q["wartosc"]:.0f}'


def polka(p, w, e):
    kroki = w['slady']['sgu-rysa']
    k = {q['symbol']: q['wynik'] for q in kroki}
    s = moj_przekroj(p).odwrocony()
    x, eps = k['x_{II}'], k['\\sigma_s'] / ES
    dol, gora = 1.3 * (s.h - x) * .6 * eps, 1.3 * (s.h - x) * eps
    q = e['sgu-rysa']
    zrodla = [u['tresc'] for u in w['uwagi']] + [q['opis']]
    dobrze = dol - 1e-3 <= q['wartosc'] <= gora + 1e-3 and q['status'] == 'przekroczone' and any('9.2.1.2(2)' in t for t in zrodla) and any('7.3.4(3)' in r['punkt'] for r in kroki)
    return dobrze, f'silnik wk {q["wartosc"]:.3f} mm (było 0,238), półka bez prętów według (7.14): {dol:.3f} do {gora:.3f}'


def strona(p, w, e):
    ut, sil, x, M, V = wytezenie_wspolczesne(p, w)
    j = int(np.argmax(ut))
    zanizone = np.min(np.where(ut > .1, sil / np.maximum(ut, 1e-9), 9))
    return zanizone > .995 and e['scinanie']['status'] == 'przekroczone', \
        f'x = {x[j]:.2f}: moje {ut[j]:.3f}, silnik {sil[j]:.3f} (było 0,855); najmniejszy stosunek silnik/moje na belce {zanizone:.3f}'


def mocny(p, w, e):
    q, moje = e['docisk'], .85 * (1 - 90 / 250) * 90 / 1.4
    return abs(q['granica'] / moje - 1) < 1e-6 and any('C90/105' in u['tresc'] for u in w['uwagi']), f'σRd,max {q["granica"]:.2f} MPa (było −6,31), dla f_ck = 90: {moje:.2f}'


def szeroka(p, w, e):
    q = json.loads(json.dumps(p))
    g = p['przekroj']
    b, l0 = (g['bf'] - g['bw']) / 2, p['belka']['dlugosc'] * 1000
    q['przekroj']['bf'] = g['bw'] + 2 * min(.2 * b + .1 * l0, .2 * l0, b)
    moje = zgiecie(moj_przekroj(q), Beton(30), 500 / 1.15)[0] / 1e6
    return abs(e['zginanie']['granica'] / moje - 1) < .005 and any('5.7a' in u['tresc'] for u in w['uwagi']), \
        f'M_Rd {e["zginanie"]["granica"]:.1f} kNm (było 440,0), z b_eff = {q["przekroj"]["bf"]:.0f} mm: {moje:.1f}'


def geste(p, w, e):
    s, q = p['zbrojenie']['strzemiona'][0], e['rozstawStrzemion']
    moje, granica = s['rozstaw'] - s['srednica'], max(s['srednica'], p['materialy']['kruszywo'] + 5, 20)
    return q['status'] == 'przekroczone' and abs(q['wartosc'] - moje) < 1e-6 and q['granica'] == granica, f'w świetle {q["wartosc"]:.0f} mm, potrzeba {granica} (8.2(2)), {q["status"]}'


def ciagla(p, w, e):
    moje, reszta = ugiecia(p, w['x'])
    silnik = [e[f'sgu-ugiecie-{i + 1}']['wartosc'] for i in range(len(moje))]
    # Kształt w ostatniej chwili musi w swoim miejscu dać tę samą liczbę co przebieg w czasie, a po latach dojść do ugięcia ze sprawdzenia.
    ksztalt = all(len(c.get('ksztalt', [])) == len(c['w']) and all(abs(abs(np.interp(c['x'], w['x'], k)) - abs(v)) < 1e-6 for k, v in zip(c['ksztalt'], c['w'])) for c in w['wCzasie']['czesci'])
    return max(abs(a / b - 1) for a, b in zip(silnik, moje)) < .03 and reszta < 1e-6 and ksztalt, \
        'przęsła ' + ', '.join(f'{a:.2f}/{b:.2f}' for a, b in zip(silnik, moje)) + f' mm silnik/moje (trzecie było 2,08), kształt w czasie {"zgodny" if ksztalt else "NIEZGODNY"}'


def poza(p, w, e):
    pola = {u['pole'] for u in w['uwagi']}
    brak = {'parametry.cotThetaMin', 'parametry.cotThetaMax', 'parametry.gammaC', 'parametry.gammaS', 'parametry.gammaQ', 'zbrojenie.prety.0'} - pola
    return not brak, f'nazwane: {len(pola & {"parametry." + k for k in p["parametry"]} | (pola & {"zbrojenie.prety.0"}))} z 6' + (f', brakuje {sorted(brak)}' if brak else '')


WARUNKI = {'przerwa-strzemion': przerwa, 'polka-rozciagana': polka, 'strona-scinania': strona, 'fck-ponad-90': mocny, 'beff-za-szeroka': szeroka,
           'strzemiona-co-10-mm': geste, 'ugiecie-ciagle': ciagla, 'poza-norma': poza}

if __name__ == '__main__':
    for k, p in B.items():
        with open(f'bledy/{k}.json', 'w') as f:
            json.dump(p, f, indent=1, ensure_ascii=False)
    F = '../../.tmp/od-zera/bledy'
    json.dump([{'id': k, 'projekt': p, 'wykaz': True, 'wCzasie': k == 'ugiecie-ciagle', 'slad': ['sgu-rysa']} for k, p in B.items()], open(F + '.json', 'w'))
    subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
    zle = 0
    for w in json.load(open(F + '.wy.json')):
        if not w.get('ok'):
            dobrze, opis = False, w.get('wyjatek') or 'silnik odrzucił belkę'
        else:
            dobrze, opis = WARUNKI[w['id']](B[w['id']], w, {q['id']: q for q in w['sprawdzenia']})
        zle += not dobrze
        print(f"{'naprawione' if dobrze else 'BŁĄD      '}  {w['id']}: {opis}")
    print(f'\n{len(B) - zle} z {len(B)} znalezisk naprawionych')
    sys.exit(1 if zle else 0)
