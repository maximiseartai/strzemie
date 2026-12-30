"""Temat 5: dziesięć belek krok po kroku, jak na kolokwium. Każdy mój krok obok kroku o tym samym symbolu ze śladu silnika."""
import json
import subprocess
from math import log, sqrt

from belki import *
from norma import *
from zwykle import stale

R = lambda b, h: {'ksztalt': 'prostokat', 'b': b, 'h': h}
TT = lambda bw, h, bf, hf: {'ksztalt': 'teowy', 'bw': bw, 'h': h, 'bf': bf, 'hf': hf, 'polka': 'gora'}
AB = lambda L: [podpora('A', 0), podpora('B', L)]


def b(i, L, ks, dol, gora, st, ob, beton='C30/37', pod=None, **k):
    s = [strzemie('s', 0, L, *st)] if st else []
    d = [prety('d', 'dol', *dol[:2], L)] + ([prety('d2', 'dol', *dol[2:], L, 2)] if len(dol) > 2 else [])
    return {'id': i, 'projekt': projekt(L, pod or AB(L), ks, [*d, prety('g', 'gora', *gora, L)], s, ob, beton, **k), 'slad': ['*'], 'tablice': False}


Z = [b('1 prostokąt', 6.0, R(300, 500), (4, 20), (2, 12), (8, 200), [liniowe('g', 12, 6), liniowe('q', 10, 6, 'A')]),
     b('2 teowa', 7.0, TT(250, 550, 1000, 100), (5, 25), (2, 12), (8, 150), [liniowe('g', 20, 7), liniowe('q', 15, 7, 'B')], 'C25/30'),
     b('3 dwustronnie', 5.0, R(250, 450), (5, 25), (3, 20), (8, 125), [liniowe('g', 40, 5), liniowe('q', 25, 5, 'C')]),
     b('4 przezbrojona', 5.0, R(250, 400), (6, 28), (2, 12), (10, 100), [liniowe('g', 30, 5), liniowe('q', 20, 5, 'A')], 'C20/25'),
     b('5 wspornik', 2.5, R(300, 500), (2, 16), (4, 20), (8, 200), [liniowe('g', 20, 2.5), sila('P', 30, 2.4, 'A')], pod=[podpora('A', 0, 'utwierdzenie')]),
     b('6 bez strzemion', 4.0, R(300, 300), (4, 16), (2, 12), None, [liniowe('g', 6, 4), liniowe('q', 4, 4, 'A')]),
     b('7 C60', 6.0, R(300, 600), (6, 25), (2, 16), (10, 150), [liniowe('g', 40, 6), liniowe('q', 40, 6, 'E')], 'C60/75'),
     b('8 stal 34GS', 6.0, R(300, 500), (4, 20), (2, 12), (8, 150), [liniowe('g', 10, 6), liniowe('q', 8, 6, 'A')], 'C20/25', stal='34GS'),
     b('9 dwie warstwy', 8.0, R(350, 700), (4, 25, 3, 25), (2, 16), (8, 150), [liniowe('g', 25, 8), liniowe('q', 20, 8, 'D')]),
     b('10 skręcana', 6.0, R(350, 500), (5, 20), (3, 20), (10, 100), [liniowe('g', 10, 6), liniowe('q', 10, 6, 'A', e=300)])]
FI = {'C20/25': 20, 'C25/30': 25, 'C30/37': 30, 'C60/75': 60}

F = '../../.tmp/od-zera/kol'
moje = {}
for z in Z:
    p = z['projekt']
    c, fyd, fywd = stale(p)
    fyk = fyd * 1.15
    s = moj_przekroj(p)
    wsp = z['id'].startswith('5')
    q = s.odwrocony() if wsp else s
    L = p['belka']['dlugosc']
    st = (p['zbrojenie']['strzemiona'] or [None])[0]
    As, d = d_uzyteczne(q)
    As2, dg = d_uzyteczne(q.odwrocony())
    ob = {o['id']: o for o in p['obciazenia']}
    g = ob['g']['q1'] + s.A * 25e-6
    if wsp:
        P = 30
        m = lambda a, b_: a * g * L * L / 2 + b_ * P * 2.4
        v = lambda a, b_: a * g * L + b_ * P
        psi = PSI = (.7, .5, .3)
    else:
        qk = ob['q']['q1']
        psi = {'A': (.7, .5, .3), 'B': (.7, .5, .3), 'C': (.7, .7, .6), 'D': (.7, .7, .6), 'E': (1, .9, .8)}[ob['q']['dzialanie']]
        m = lambda a, b_: (a * g + b_ * qk) * L * L / 8
        v = lambda a, b_: (a * g + b_ * qk) * L / 2
    kom = [(1.35, 1.5 * psi[0]), (1.1475, 1.5)]
    M, V = max(m(*k) for k in kom), max(v(*k) for k in kom)
    MR, x, e1 = zgiecie(q, c, fyd, sciskane=bool(st) and st['rozstaw'] <= 15 * min(f for y, _, _, f in q.prety if y > q.h / 2))
    o = {('zginanie', 'M_{Ed}'): M, ('zginanie', 'f_{cd}'): c.fcd, ('zginanie', 'f_{yd}'): fyd, ('zginanie', 'A_{s1}'): As, ('zginanie', 'd'): d, ('zginanie', 'x'): x,
         ('zginanie', '\\varepsilon_{s1}'): e1 * 1000, ('zginanie', 'M_{Rd}'): MR / 1e6}
    o[('scinanie', 'V_{Rd,c}')] = vrdc(c, s.bw, d, As) / 1e3
    if st and not z['id'].startswith('10'):
        asw = st['ramiona'] * pole(st['srednica']) / st['rozstaw']
        cot = cot_najlepszy(c, s.bw, asw, fywd)
        o |= {('scinanie', 'z'): .9 * d, ('scinanie', '\\cot\\theta'): cot, ('scinanie', 'V_{Rd,s}'): vrds(asw, .9 * d, fywd, cot) / 1e3,
              ('scinanie', 'V_{Rd,max}'): vrdmax(c, s.bw, .9 * d, cot) / 1e3, ('scinanie', 'a_l'): .9 * d * cot / 2}
        if not wsp:
            FE = V * cot / 2
            cs = p['zbrojenie']['otulina'] + st['srednica']
            fi = p['zbrojenie']['prety'][0]['srednica']
            o |= {('zakotwienieNaPodporze', 'F_{Ed}'): FE, ('zakotwienieNaPodporze', '\\sigma_{sd}'): FE * 1e3 / As, ('zakotwienieNaPodporze', 'f_{bd}'): fbd(c, fi),
                  ('zakotwienieNaPodporze', 'l_{b,rqd}'): fi / 4 * FE * 1e3 / As / fbd(c, fi)}
    if not wsp:
        o[('pretyNadPodpora', 'M_{podp}')] = 0.15 * M                        # 9.2.1.2(1)
        o[('docisk', '\\sigma_1')] = V * 1e3 / (250 * s.bw)                  # 6.7, 6.5.4(4): nacisk
        o[('docisk', '\\sigma_{Rd,max}')] = 0.85 * (1 - c.fck / 250) * c.fcd
    bt = s.bw
    o[('zbrojenieMinimalne', 'A_{s,min}')] = max(.26 * c.fctm / fyk, .0013) * bt * d / 100
    o[('zbrojenieMaksymalne', 'A_{s,max}')] = .04 * s.A / 100
    o[('sgu-ugiecie-1', '\\varphi(\\infty,t_0)')] = pelzanie(c, 2 * s.A / s.obwod, 50, 28)
    o[('sgu-ugiecie-1', '\\varepsilon_{cs}')] = skurcz(c, 2 * s.A / s.obwod, 50) * 1000
    Mq = m(1, psi[2])
    o[('sgu-ugiecie-1', 'M')] = -Mq if wsp else Mq
    ae = ES / c.Ecm
    f0 = faza1(q, ae)
    o[('sgu-ugiecie-1', 'M_{cr}')] = c.fctm * f0.I / (q.h - f0.x) / 1e6
    # 7.4.2 (7.16)
    rho, rho2, r0 = As / (s.pasy[-1][2] * d), 0.0, 1e-3 * sqrt(c.fck)
    K = 0.4 if wsp else 1.0
    zz = [('1 prostokąt',)]
    ld = 11 + 1.5 * sqrt(c.fck) * r0 / rho + 3.2 * sqrt(c.fck) * (r0 / rho - 1) ** 1.5 if rho <= r0 else 11 + 1.5 * sqrt(c.fck) * r0 / rho
    o[('sgu-smuklosc-1', 'l/d')] = L * 1000 / d
    o['ld'] = K * ld
    moje[z['id']] = o
json.dump(Z, open(F + '.json', 'w'))
subprocess.run(['npx', 'tsx', 'silnik.ts', F + '.json', F + '.wy.json'], check=True, stdout=subprocess.DEVNULL)
zg = 0
for w in json.load(open(F + '.wy.json')):
    o = moje[w['id']]
    for k, v in o.items():
        if k == 'ld':
            continue
        kr = [q for q in w['slady'][k[0]] if q['symbol'] == k[1]]
        if not kr:
            print(w['id'], k, 'moje', round(v, 4), 'BRAK KROKU', [q['symbol'] for q in w['slady'][k[0]]])
            continue
        s = kr[-1]['wynik']
        if abs(s - v) > .01 * abs(v):
            print(w['id'], k, 'moje', round(v, 4), 'silnik', round(s, 4), kr[-1]['wzor'][:120], '|', kr[-1]['podstawienie'][:140], '|', kr[-1]['punkt'])
        else:
            zg += 1
    e = [q for q in w['slady']['sgu-smuklosc-1'] if 'lim' in q['symbol']]
    if e:
        print(w['id'], 'l/d', round(o['ld'], 2), '|', e[0]['wzor'][:200], '|', e[0]['podstawienie'][:160], e[0]['wynik'])
print(zg, 'kroków zgodnych do 1%')
