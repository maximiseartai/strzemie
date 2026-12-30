"""6.2.4: ścinanie między półką a środnikiem, docisk 6.5.4 i podwieszenie 6.2.1(9). Belka swobodna, obciążenie równomierne."""
import json
import random
import subprocess

from belki import *
from norma import *
from porownaj_wspolne import Tabela

r = random.Random(21)
Z = []
for i in range(24):
    L, bw, h, hf = round(r.uniform(5, 9), 1), r.choice([250, 300]), r.choice([450, 550, 650]), r.choice([80, 100, 140])
    bf = bw + r.choice([400, 800, 1200])
    od_dolu = i % 3 == 0
    g, q = round(r.uniform(10, 30), 1), round(r.uniform(10, 30), 1)
    p = projekt(L, [podpora('A', 0), podpora('B', L)], {'ksztalt': 'teowy', 'bw': bw, 'h': h, 'bf': bf, 'hf': hf, 'polka': 'gora'},
                [prety('d', 'dol', 5, 25, L), prety('g', 'gora', 2, 12, L)], [strzemie('s', 0, L, 10, 150)], [liniowe('g', g, L), liniowe('q', q, L, 'A', **({'poziom': 'dolna_polka'} if od_dolu else {}))], 'C25/30',
                zbrojenie={'polki': {'srednica': 8, 'rozstaw': 200, 'zamkniete': False}})
    c = Beton(25)
    s = moj_przekroj(p)
    gg = g + s.A * 25e-6
    qd = max(1.35 * gg + 1.05 * q, 1.1475 * gg + 1.5 * q)
    fyd = 500 / 1.15
    MR, x, _ = zgiecie(s, c, fyd)
    _, d = d_uzyteczne(s)
    M4 = qd * L * L / 8 * .75 * 1e6                                          # przyrost M od podpory do L/4: Δx = połowa odcinka M = 0 do Mmax, 6.2.4(3)
    lam_x = min(.8 * x, hf)
    udz = (bf - bw) / 2 / bf if .8 * x <= hf else (bf - bw) / 2 * hf / (bf * hf + bw * (.8 * x - hf))
    v = M4 / (.9 * d) * udz / (hf * L * 250)                                 # (6.20), z = 0,9d
    Asf = v * hf / (fyd * 2.0) * 1000                                        # (6.21), cot θf = 2 w półce ściskanej, mm²/m
    V = qd * L / 2 * 1e3
    pod = qd_z = max(1.05 * q, 1.5 * q) if od_dolu else 0
    Z.append({'id': f'pl{i}', 'projekt': p, 'slad': ['*'], 'tablice': False, 'moje': dict(v=v, Asf=Asf, s1=V / (250 * bw), sR=.85 * .9 * c.fcd, podw=pod * 1e3 / fyd / 100, stat=max(M4, 0) and MR / 1e6)})
F = '../../.tmp/od-zera/pol'
json.dump(Z, open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
T = Tabela()
W = json.load(open(F + '.wy.json'))
print([q['id'] for q in W[0]['sprawdzenia'] if 'pol' in q['id'].lower()], [(k['symbol'], round(k['wynik'], 3), k['podstawienie'][:110]) for q in W[0]['sprawdzenia'] if 'pol' in q['id'].lower() for k in W[0]['slady'][q['id']]])
for z, w in zip(Z, W):
    m = z['moje']
    kr = {k['symbol']: k['wynik'] for q in w['sprawdzenia'] if 'pol' in q['id'].lower() for k in w['slady'][q['id']]}
    if 'v_{Ed}' in kr:
        T.wpisz('vEd półki (6.20)', z['id'], kr['v_{Ed}'], m['v'])
    d = {k['symbol']: k['wynik'] for k in w['slady']['docisk']}
    T.wpisz('docisk σ1', z['id'], d['\\sigma_1'], m['s1'])
    T.wpisz('docisk σRd,max', z['id'], d['\\sigma_{Rd,max}'], m['sR'])
    e = next(q for q in w['sprawdzenia'] if q['id'] == 'podwieszenie')
    if m['podw']:
        T.wpisz('podwieszenie, sama siła wisząca', z['id'], e['wartosc'], m['podw'], opis=f"granica {e['granica']:.2f} {[(k['symbol'], round(k['wynik'], 2)) for k in w['slady']['podwieszenie']]}")
T.pisz(2)
