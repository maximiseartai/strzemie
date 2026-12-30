"""Temat 3: sytuacja wyjątkowa, zapas, „ile jeszcze uniesie”, strop, smukłość boczna. Własne liczby najpierw, silnik potem."""
import copy
import json
import random
import subprocess
import sys

import numpy as np

from belki import *
from norma import *
from porownaj_wspolne import Tabela
from statyka import PSI, Statyka
from zwykle import przekroje

seed = int(sys.argv[1]) if len(sys.argv) > 1 else 1
r = random.Random(seed)
F = f'../../.tmp/od-zera/nowe{seed}'


def uruchom(zad, nazwa):
    json.dump(zad, open(f'{F}-{nazwa}.json', 'w'))
    subprocess.run(['npx', 'tsx', 'silnik.ts', f'{F}-{nazwa}.json', f'{F}-{nazwa}.wy.json'], check=True, stdout=subprocess.DEVNULL)
    return json.load(open(f'{F}-{nazwa}.wy.json'))


def prosta(i, ob, L=None, **k):
    """Belka swobodna, na której zginanie i ścinanie liczę ręcznie: q i siła w środku."""
    L = L or round(r.uniform(4, 8), 1)
    b, h = r.choice([250, 300, 400]), r.choice([400, 500, 600])
    return dict(id=i, L=L, b=b, h=h, projekt=projekt(L, [podpora('A', 0), podpora('B', L)], {'ksztalt': 'prostokat', 'b': b, 'h': h},
                [prety('d', 'dol', r.randint(3, 5), r.choice([16, 20, 25]), L), prety('g', 'gora', 2, 12, L)], [strzemie('s', 0, L, 8, r.choice([100, 150, 200]))],
                ob(L), r.choice(['C25/30', 'C30/37', 'C40/50']), **k))


def MRd(p, gc=1.4, gs=1.15):
    c = Beton(KLASY[p['materialy']['beton']], gc)
    return zgiecie(moj_przekroj(p), c, FYK[p['materialy']['stalPodluzna']] / gs, sciskane=p['zbrojenie']['strzemiona'][0]['rozstaw'] <= 180)[0] / 1e6


W = Tabela()

# --- sytuacja wyjątkowa, EN 1990 (6.11b): G + Ad + ψ1·Q1 + Σψ2·Qi, γC = 1,2, γS = 1,0 ---
Z = []
for i in range(20):
    g, q, A, kat = round(r.uniform(5, 15), 1), round(r.uniform(3, 15), 1), round(r.uniform(20, 250)), r.choice(['A', 'C', 'E', 'snieg'])
    z = prosta(f'w{i}', lambda L: [liniowe('g', g, L), liniowe('q', q, L, kat), sila('A', A, L / 2, 'wyjatkowe')])
    gg = g + z['b'] * z['h'] * 25e-6
    L8 = z['L'] ** 2 / 8
    zwykla = max(1.35 * gg + 1.5 * PSI[kat][0] * q, .85 * 1.35 * gg + 1.5 * q) * L8 / MRd(z['projekt'])
    wyj = {psi: ((gg + PSI[kat][k] * q) * L8 + A * z['L'] / 4) / MRd(z['projekt'], 1.2, 1.0) for k, psi in ((1, 'ψ1'), (2, 'ψ2'))}
    z['moje'] = {psi: max(zwykla, v) for psi, v in wyj.items()}
    Z.append(z)
for z, w in zip(Z, uruchom(Z, 'wyj')):
    e = {q['id']: q for q in w['sprawdzenia']}['zginanie']
    W.wpisz('wyjątkowa, zginanie, ψ1', z['id'], e['wytezenie'], z['moje']['ψ1'], opis=f"ψ2 dałoby {z['moje']['ψ2']:.3f} {e.get('sytuacja')} x={e['x']}")

# --- zapas: wszystkie obciążenia × mnożnik dają wytężenie 1 ---
Z = [dict(prosta(f'm{i}', lambda L: [liniowe('g', round(r.uniform(5, 25), 1), L), liniowe('q', round(r.uniform(3, 25), 1), L, 'A')]), zapas=True) for i in range(20)]
w1 = uruchom(Z, 'zapas')
Z2 = []
for z, w in zip(Z, w1):
    p = copy.deepcopy(z['projekt'])
    m = w['zapasDokladny']['mnoznik']
    for o in p['obciazenia']:
        o['q1'], o['q2'] = o['q1'] * m, o['q2'] * m
    p['obciazenia'].append(liniowe('cw', z['b'] * z['h'] * 25e-6 * m, z['L']))
    p['ciezarWlasny'] = False
    Z2.append({'id': z['id'], 'projekt': p})
    gg = z['projekt']['obciazenia'][0]['q1'] + z['b'] * z['h'] * 25e-6
    q = z['projekt']['obciazenia'][1]['q1']
    z['moje'] = MRd(z['projekt']) / (max(1.35 * gg + 1.05 * q, 1.1475 * gg + 1.5 * q) * z['L'] ** 2 / 8)
for z, w, v in zip(Z, w1, uruchom(Z2, 'zapas2')):
    naj = max((q['wytezenie'] for q in v['sprawdzenia'] if q['grupa'] == 'nosnosc' or q['id'] in ('zakotwienieNaPodporze',)), key=lambda t: t if not isinstance(t, str) else 9)
    if w['zapasDokladny']['przyczyna'] == 'zginanie':
        W.wpisz('zapas ze zginania', z['id'], w['zapasDokladny']['mnoznik'], z['moje'])
    else:
        W.wpisz('zapas z innej przyczyny ≤ zginanie', z['id'], min(w['zapasDokladny']['mnoznik'], z['moje']), w['zapasDokladny']['mnoznik'])
    W.wpisz('wytężenie po pomnożeniu = 1', z['id'], naj, 1.0, opis=w['zapasDokladny']['przyczyna'] + f" m={w['zapasDokladny']['mnoznik']:.3f}")

# --- ile jeszcze uniesie ---
pyt = [{'obciazenie': {'rodzaj': 'liniowe'}, 'pochodzenie': {'rodzaj': 'stale'}, 'warunki': 'nosnosc'},
       {'obciazenie': {'rodzaj': 'liniowe'}, 'pochodzenie': {'rodzaj': 'uzytkowe', 'kategoria': 'A'}, 'warunki': 'nosnosc'},
       {'obciazenie': {'rodzaj': 'powierzchniowe', 'szerokosc': 4}, 'pochodzenie': {'rodzaj': 'uzytkowe', 'kategoria': 'C'}, 'warunki': 'nosnosc'},
       {'obciazenie': {'rodzaj': 'liniowe'}, 'pochodzenie': {'rodzaj': 'sprzet'}, 'warunki': 'nosnosc'}]
Z = [dict(prosta(f'u{i}', lambda L: [liniowe('g', round(r.uniform(3, 10), 1), L), liniowe('q', round(r.uniform(2, 8), 1), L, 'A')]), uniesie=pyt) for i in range(12)]
for z, w in zip(Z, uruchom(Z, 'uniesie')):
    o = z['projekt']['obciazenia']
    gg, q = o[0]['q1'] + z['b'] * z['h'] * 25e-6, o[1]['q1']
    qr = MRd(z['projekt']) * 8 / z['L'] ** 2
    moje = [min((qr - 1.05 * q) / 1.35 - gg, (qr - 1.5 * q) / 1.1475 - gg),
            min((qr - 1.35 * gg) / 1.05 - q, (qr - 1.1475 * gg) / 1.5 - q),
            min((qr - 1.35 * gg - 1.05 * q) / 1.05, (qr - 1.1475 * gg - 1.5 * q) / 1.5) / 4,        # użytkowe A i C razem wiodące
            min((qr - 1.35 * gg - 1.05 * q) / 1.5, (qr - 1.1475 * gg - 1.5 * q) / 1.5)]
    for k, (u, m) in enumerate(zip(w['uniesie'], moje)):
        if u['rodzaj'] != 'uniesie':
            W.wpisz(f'uniesie {k} odmowa', z['id'], 0, max(m, 0), 1, u['rodzaj'])
            continue
        c = u['decyduje']['sprawdzenie']['id']
        W.wpisz(f'uniesie {k} ' + ('zginanie' if c == 'zginanie' else 'inne ≤ zginanie'), z['id'], u['wartosc'] if c == 'zginanie' else max(u['wartosc'], m), m, opis=f"{c} {u['wartosc']:.2f} {u['jednostka']} {u['kilogramy']:.0f} kg")
W.pisz(4)
